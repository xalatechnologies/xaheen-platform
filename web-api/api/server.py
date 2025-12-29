"""
XAHEEN Web API Server

Standalone FastAPI application for monitoring XAHEEN specs and builds.
Provides read-only access to .xaheen/ directory.
"""

from fastapi import FastAPI, HTTPException, status, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import uvicorn
import os
import logging
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Import routes and auth
from .routes import specs, websocket, builds, terminal, github, events
from .auth import create_access_token


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager for startup and shutdown."""
    logger.info("Starting XAHEEN API server...")

    # Verify .xaheen directory is configured
    auto_claude_dir = os.getenv("AUTO_CLAUDE_DIR", ".xaheen/specs")
    logger.info(f"Monitoring directory: {auto_claude_dir}")

    # Initialize Supabase Realtime if configured
    supabase_url = os.getenv("SUPABASE_URL")
    if supabase_url:
        try:
            from .utils.supabase_client import get_realtime_manager
            realtime = await get_realtime_manager()
            if realtime.is_connected:
                logger.info("Supabase Realtime connected")
            else:
                logger.warning("Supabase Realtime not connected - events will be delayed")
        except Exception as e:
            logger.warning(f"Failed to initialize Supabase Realtime: {e}")
    else:
        logger.info("Supabase not configured - running without real-time events")

    yield

    # Cleanup on shutdown
    logger.info("Shutting down XAHEEN API server...")

    # Close Supabase Realtime connections
    try:
        from .utils.supabase_client import shutdown_realtime
        from .routes.events import manager as ws_manager
        await shutdown_realtime()
        await ws_manager.close_all()
        logger.info("Cleaned up Supabase and WebSocket connections")
    except Exception as e:
        logger.warning(f"Error during cleanup: {e}")


# Create FastAPI application
app = FastAPI(
    title="XAHEEN API",
    version="1.0.0",
    description="Standalone API for monitoring XAHEEN specs and builds",
    lifespan=lifespan,
    docs_url="/docs",  # Swagger UI at /docs
    redoc_url="/redoc"  # ReDoc at /redoc
)

# Configure CORS
cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173,http://xaheen.com").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(specs.router)
app.include_router(websocket.router)
app.include_router(builds.router)
app.include_router(terminal.router)
app.include_router(github.router)
app.include_router(events.router)


@app.get("/", tags=["root"])
async def root():
    """Root endpoint with API information."""
    return {
        "name": "XAHEEN API",
        "version": "1.0.0",
        "description": "Standalone read-only API for monitoring XAHEEN specs and builds",
        "docs": "/docs",
        "endpoints": {
            "auth": "POST /api/v1/auth/token",
            "specs": "GET /api/v1/specs",
            "spec_detail": "GET /api/v1/specs/{spec_id}",
            "spec_progress": "GET /api/v1/specs/{spec_id}/progress",
            "websocket_progress": "WS /ws/specs/{spec_id}/progress",
            "events_stream": "WS /events/ws/{spec_id}",
            "events_history": "GET /events/{spec_id}",
            "events_types": "GET /events/types",
            "events_summary": "GET /events/{spec_id}/summary",
        }
    }


@app.get("/health", tags=["health"])
async def health_check():
    """Health check endpoint for monitoring."""
    auto_claude_dir = os.getenv("AUTO_CLAUDE_DIR", ".xaheen/specs")

    from pathlib import Path
    specs_dir_exists = Path(auto_claude_dir).exists()

    return {
        "status": "healthy" if specs_dir_exists else "degraded",
        "specs_dir": auto_claude_dir,
        "specs_dir_exists": specs_dir_exists
    }


@app.post("/api/v1/auth/token", tags=["auth"])
async def login(username: str = Form(...), password: str = Form(...)):
    """
    Authenticate and get JWT access token.

    Simple username/password auth for MVP.
    Default credentials:
    - Username: admin
    - Password: Set in ADMIN_PASSWORD env var

    Args:
        username: Username
        password: Password

    Returns:
        JWT access token

    Example:
        POST /api/v1/auth/token
        Content-Type: application/x-www-form-urlencoded

        username=admin&password=yourpassword

        Response:
        {
          "access_token": "eyJ0eXAi...",
          "token_type": "bearer"
        }
    """
    admin_password = os.getenv("ADMIN_PASSWORD", "admin")

    if username == "admin" and password == admin_password:
        token = create_access_token({"sub": username})
        return {
            "access_token": token,
            "token_type": "bearer"
        }

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    """Global exception handler for unexpected errors."""
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"}
    )


if __name__ == "__main__":
    # Run server directly
    host = os.getenv("API_HOST", "0.0.0.0")
    port = int(os.getenv("API_PORT", "8000"))

    uvicorn.run(
        "api.server:app",
        host=host,
        port=port,
        reload=True,
        log_level="info"
    )
