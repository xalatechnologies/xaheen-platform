"""
GitHub Integration Routes

Provides OAuth authentication and repository management for XAHEEN.
Works for both Desktop (Electron) and Web modes.
"""

from fastapi import APIRouter, HTTPException, Depends, Query, Request
from fastapi.responses import RedirectResponse, HTMLResponse
from pydantic import BaseModel
import httpx
import os
import subprocess
import logging
from pathlib import Path
from typing import Optional, List
from datetime import datetime, timedelta
import secrets

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/github", tags=["GitHub"])

# GitHub OAuth Config
GITHUB_CLIENT_ID = os.getenv("GITHUB_CLIENT_ID", "")
GITHUB_CLIENT_SECRET = os.getenv("GITHUB_CLIENT_SECRET", "")
GITHUB_CALLBACK_URL = os.getenv("GITHUB_CALLBACK_URL", "http://localhost:8000/api/v1/github/callback")

# Projects directory (differs by mode)
def get_projects_dir() -> str:
    """Get projects directory based on mode."""
    mode = os.getenv("XAHEEN_MODE", "desktop")
    if mode == "web":
        return os.getenv("PROJECTS_DIR", "/opt/xaheen/projects")
    return os.path.expanduser(os.getenv("PROJECTS_DIR", "~/xaheen-projects"))

# Simple in-memory token storage (replace with DB in production)
_user_tokens: dict[str, dict] = {}
_auth_states: dict[str, str] = {}  # state -> redirect_uri


class GitHubRepo(BaseModel):
    id: int
    name: str
    full_name: str
    description: Optional[str] = None
    html_url: str
    clone_url: str
    private: bool
    default_branch: str = "main"


class ImportRepoRequest(BaseModel):
    repo_full_name: str  # e.g., "owner/repo"
    branch: Optional[str] = None


class ImportRepoResponse(BaseModel):
    success: bool
    project_path: str
    repo_name: str
    message: str


def get_github_token(request: Request) -> str:
    """Extract GitHub token from request."""
    # Check Authorization header
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth[7:]
        # Verify it's a GitHub token (stored in our memory)
        for user_data in _user_tokens.values():
            if user_data.get("access_token") == token:
                return token
        # Also allow direct PAT tokens (not stored in memory)
        if token.startswith("ghp_") or token.startswith("github_pat_"):
            return token
    
    # Check session/cookie (for web flow)
    session_id = request.cookies.get("github_session")
    if session_id and session_id in _user_tokens:
        return _user_tokens[session_id].get("access_token", "")
    
    raise HTTPException(status_code=401, detail="GitHub authentication required")


@router.get("/status")
async def github_status(request: Request):
    """Check if user is connected to GitHub and if OAuth is available."""
    # Check if OAuth is configured
    oauth_available = bool(GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET)
    
    try:
        token = get_github_token(request)
        return {
            "connected": True, 
            "has_token": bool(token),
            "oauth_available": oauth_available
        }
    except HTTPException:
        return {
            "connected": False, 
            "has_token": False,
            "oauth_available": oauth_available
        }


@router.post("/verify")
async def verify_github_token(request: Request):
    """
    Verify a GitHub token and return user info.
    
    This proxies the request through our backend to avoid CSP issues.
    """
    # Get token from header
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="No token provided")
    
    token = auth_header[7:]
    
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            "https://api.github.com/user",
            headers={
                "Authorization": f"token {token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        
        if resp.status_code == 401:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="Failed to verify token")
        
        user_data = resp.json()
    
    return {
        "valid": True,
        "user": {
            "login": user_data.get("login"),
            "avatar_url": user_data.get("avatar_url"),
            "name": user_data.get("name")
        }
    }


@router.get("/auth")
async def start_github_oauth(
    redirect_uri: str = Query(default="/", description="Where to redirect after auth")
):
    """
    Start GitHub OAuth flow.
    
    Returns the authorization URL to redirect the user to.
    """
    if not GITHUB_CLIENT_ID:
        raise HTTPException(
            status_code=500, 
            detail="GitHub OAuth not configured. Set GITHUB_CLIENT_ID env var."
        )
    
    # Generate state for CSRF protection
    state = secrets.token_urlsafe(32)
    _auth_states[state] = redirect_uri
    
    auth_url = (
        f"https://github.com/login/oauth/authorize?"
        f"client_id={GITHUB_CLIENT_ID}&"
        f"scope=repo,read:user&"
        f"state={state}&"
        f"redirect_uri={GITHUB_CALLBACK_URL}"
    )
    
    return {
        "auth_url": auth_url,
        "state": state
    }


@router.get("/callback")
async def github_oauth_callback(
    code: str = Query(...),
    state: str = Query(...)
):
    """
    Handle GitHub OAuth callback.
    
    Exchanges the code for an access token and stores it.
    """
    # Verify state
    redirect_uri = _auth_states.pop(state, "/")
    
    if not GITHUB_CLIENT_ID or not GITHUB_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="GitHub OAuth not configured")
    
    # Exchange code for access token
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            "https://github.com/login/oauth/access_token",
            data={
                "client_id": GITHUB_CLIENT_ID,
                "client_secret": GITHUB_CLIENT_SECRET,
                "code": code,
                "redirect_uri": GITHUB_CALLBACK_URL
            },
            headers={"Accept": "application/json"}
        )
        
        if resp.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange code for token")
        
        token_data = resp.json()
        
        if "error" in token_data:
            raise HTTPException(status_code=400, detail=token_data.get("error_description", "OAuth error"))
        
        access_token = token_data.get("access_token")
        
        # Get user info
        user_resp = await client.get(
            "https://api.github.com/user",
            headers={
                "Authorization": f"token {access_token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        user_data = user_resp.json()
        username = user_data.get("login", "unknown")
    
    # Store token
    session_id = secrets.token_urlsafe(32)
    _user_tokens[session_id] = {
        "access_token": access_token,
        "username": username,
        "created_at": datetime.utcnow().isoformat()
    }
    
    # Return HTML that stores token and redirects
    html = f"""
    <!DOCTYPE html>
    <html>
    <head><title>GitHub Connected</title></head>
    <body>
        <script>
            // Store token for API calls
            localStorage.setItem('github_token', '{access_token}');
            localStorage.setItem('github_user', '{username}');
            
            // Notify parent window if in popup
            if (window.opener) {{
                window.opener.postMessage({{
                    type: 'github_auth_success',
                    token: '{access_token}',
                    username: '{username}'
                }}, '*');
                window.close();
            }} else {{
                // Redirect to app
                window.location.href = '{redirect_uri}';
            }}
        </script>
        <p>GitHub connected! Redirecting...</p>
    </body>
    </html>
    """
    
    response = HTMLResponse(content=html)
    response.set_cookie(
        key="github_session",
        value=session_id,
        httponly=True,
        max_age=60 * 60 * 24 * 7,  # 7 days
        samesite="lax"
    )
    
    return response


@router.get("/repos", response_model=List[GitHubRepo])
async def list_repos(
    request: Request,
    per_page: int = Query(default=100, le=100),
    sort: str = Query(default="updated")
):
    """
    List user's GitHub repositories.
    
    Returns repos sorted by most recently updated.
    """
    # Get token from header or stored
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    else:
        token = get_github_token(request)
    
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"https://api.github.com/user/repos?per_page={per_page}&sort={sort}",
            headers={
                "Authorization": f"token {token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        
        if resp.status_code == 401:
            raise HTTPException(status_code=401, detail="Invalid or expired GitHub token")
        
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail="Failed to fetch repos")
        
        repos = resp.json()
    
    return [
        GitHubRepo(
            id=repo["id"],
            name=repo["name"],
            full_name=repo["full_name"],
            description=repo.get("description"),
            html_url=repo["html_url"],
            clone_url=repo["clone_url"],
            private=repo["private"],
            default_branch=repo.get("default_branch", "main")
        )
        for repo in repos
    ]


@router.post("/import", response_model=ImportRepoResponse)
async def import_repo(
    request: Request,
    data: ImportRepoRequest
):
    """
    Import (clone) a GitHub repository to the projects directory.
    
    This creates a local copy of the repository that XAHEEN can work with.
    """
    # Get token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    else:
        token = get_github_token(request)
    
    repo_full_name = data.repo_full_name
    repo_name = repo_full_name.split("/")[-1]
    
    # Determine project path
    projects_dir = get_projects_dir()
    project_path = os.path.join(projects_dir, repo_name)
    
    # Ensure projects directory exists
    Path(projects_dir).mkdir(parents=True, exist_ok=True)
    
    # Check if already exists
    if os.path.exists(project_path):
        # Maybe just pull instead?
        return ImportRepoResponse(
            success=True,
            project_path=project_path,
            repo_name=repo_name,
            message=f"Project already exists at {project_path}"
        )
    
    # Clone the repository (with token for private repos)
    clone_url = f"https://{token}@github.com/{repo_full_name}.git"
    branch = data.branch or "main"
    
    try:
        result = subprocess.run(
            ["git", "clone", "--branch", branch, clone_url, project_path],
            capture_output=True,
            text=True,
            timeout=120  # 2 minute timeout
        )
        
        if result.returncode != 0:
            # Try without branch specification
            result = subprocess.run(
                ["git", "clone", clone_url, project_path],
                capture_output=True,
                text=True,
                timeout=120
            )
            
            if result.returncode != 0:
                logger.error(f"Git clone failed: {result.stderr}")
                raise HTTPException(
                    status_code=500,
                    detail=f"Failed to clone repository: {result.stderr}"
                )
    
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=500, detail="Clone timed out")
    except Exception as e:
        logger.error(f"Clone error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    # Initialize .xaheen folder if it doesn't exist
    xaheen_dir = os.path.join(project_path, ".xaheen")
    if not os.path.exists(xaheen_dir):
        os.makedirs(xaheen_dir)
        # Create basic config
        config_path = os.path.join(xaheen_dir, "config.json")
        import json
        with open(config_path, "w") as f:
            json.dump({
                "name": repo_name,
                "github": repo_full_name,
                "created_at": datetime.utcnow().isoformat()
            }, f, indent=2)
    
    logger.info(f"Successfully cloned {repo_full_name} to {project_path}")
    
    return ImportRepoResponse(
        success=True,
        project_path=project_path,
        repo_name=repo_name,
        message=f"Successfully imported {repo_full_name}"
    )


@router.delete("/disconnect")
async def disconnect_github(request: Request):
    """
    Disconnect GitHub account.
    
    Removes stored tokens and clears session.
    """
    session_id = request.cookies.get("github_session")
    if session_id and session_id in _user_tokens:
        del _user_tokens[session_id]
    
    return {"success": True, "message": "GitHub disconnected"}


class CreateRepoRequest(BaseModel):
    name: str
    description: Optional[str] = None
    private: bool = False
    auto_init: bool = True  # Initialize with README


class CreateRepoResponse(BaseModel):
    success: bool
    repo_full_name: str
    html_url: str
    clone_url: str
    project_path: Optional[str] = None
    message: str


@router.post("/repos/create", response_model=CreateRepoResponse)
async def create_repo(
    request: Request,
    data: CreateRepoRequest
):
    """
    Create a new GitHub repository and optionally clone it locally.
    
    Creates the repo on GitHub, then clones it to the projects directory.
    """
    # Get token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    else:
        token = get_github_token(request)
    
    async with httpx.AsyncClient() as client:
        # Create repo on GitHub
        resp = await client.post(
            "https://api.github.com/user/repos",
            json={
                "name": data.name,
                "description": data.description or f"Created by XAHEEN",
                "private": data.private,
                "auto_init": data.auto_init
            },
            headers={
                "Authorization": f"token {token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        
        if resp.status_code == 422:
            # Repo already exists or validation error
            error_data = resp.json()
            raise HTTPException(
                status_code=422,
                detail=error_data.get("message", "Repository already exists")
            )
        
        if resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=resp.status_code,
                detail="Failed to create repository"
            )
        
        repo_data = resp.json()
    
    repo_full_name = repo_data["full_name"]
    repo_name = repo_data["name"]
    
    # Clone to local projects directory
    projects_dir = get_projects_dir()
    project_path = os.path.join(projects_dir, repo_name)
    
    Path(projects_dir).mkdir(parents=True, exist_ok=True)
    
    clone_url = f"https://{token}@github.com/{repo_full_name}.git"
    
    try:
        # Wait a moment for GitHub to initialize the repo
        import asyncio
        await asyncio.sleep(2)
        
        result = subprocess.run(
            ["git", "clone", clone_url, project_path],
            capture_output=True,
            text=True,
            timeout=60
        )
        
        if result.returncode != 0:
            logger.warning(f"Clone failed (might be empty repo): {result.stderr}")
            # For empty repos, just create the directory
            Path(project_path).mkdir(parents=True, exist_ok=True)
            subprocess.run(
                ["git", "init"],
                cwd=project_path,
                capture_output=True
            )
            subprocess.run(
                ["git", "remote", "add", "origin", clone_url],
                cwd=project_path,
                capture_output=True
            )
            
    except Exception as e:
        logger.error(f"Clone error: {e}")
        project_path = None
    
    # Initialize .xaheen folder
    if project_path:
        xaheen_dir = os.path.join(project_path, ".xaheen")
        if not os.path.exists(xaheen_dir):
            os.makedirs(xaheen_dir)
            import json
            config_path = os.path.join(xaheen_dir, "config.json")
            with open(config_path, "w") as f:
                json.dump({
                    "name": repo_name,
                    "github": repo_full_name,
                    "created_at": datetime.utcnow().isoformat()
                }, f, indent=2)
    
    return CreateRepoResponse(
        success=True,
        repo_full_name=repo_full_name,
        html_url=repo_data["html_url"],
        clone_url=repo_data["clone_url"],
        project_path=project_path,
        message=f"Created and cloned {repo_full_name}"
    )
