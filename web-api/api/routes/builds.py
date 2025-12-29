"""
Build control endpoints.

Provides endpoints to create specs, start builds, stop builds, and merge completed work.
Integrates with the existing Python backend.

NOTE: Auth temporarily disabled for web mode development.
"""

from fastapi import APIRouter, HTTPException, status, BackgroundTasks
from pydantic import BaseModel
from typing import Optional, Dict, Any
from pathlib import Path
import subprocess
import json
import os
import signal
import asyncio

from ..utils.file_reader import SPECS_DIR

router = APIRouter(prefix="/api/v1/builds", tags=["builds"])

# Store running build processes
running_builds: Dict[str, subprocess.Popen] = {}


class CreateSpecRequest(BaseModel):
    task_description: str
    complexity: Optional[str] = None  # simple, standard, complex


class StartBuildRequest(BaseModel):
    spec_id: str
    auto_qa: bool = True


@router.post("/create-spec")
async def create_spec(
    request: CreateSpecRequest,
    background_tasks: BackgroundTasks
) -> Dict[str, Any]:
    """
    Create a new spec using spec_runner.py.

    Args:
        request: Spec creation request with task description

    Returns:
        Created spec details
    """
    try:
        # Get backend directory
        backend_dir = Path(__file__).parent.parent.parent.parent / "apps" / "backend"

        if not backend_dir.exists():
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Backend directory not found"
            )

        # Build command
        cmd = ["python", "spec_runner.py", "--task", request.task_description]

        if request.complexity:
            cmd.extend(["--complexity", request.complexity])

        # Run spec creation
        result = subprocess.run(
            cmd,
            cwd=backend_dir,
            capture_output=True,
            text=True,
            timeout=300  # 5 minute timeout
        )

        if result.returncode != 0:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Spec creation failed: {result.stderr}"
            )

        # Parse output to find spec ID
        # Look for "Spec created: XXX-name" in output
        spec_id = None
        for line in result.stdout.split('\n'):
            if 'Spec created:' in line or 'spec/' in line:
                # Extract spec ID from path
                parts = line.split('/')
                for part in parts:
                    if part.startswith('0') and '-' in part:
                        spec_id = part
                        break

        if not spec_id:
            # Default: find latest spec directory
            specs = sorted(SPECS_DIR.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True)
            if specs:
                spec_id = specs[0].name

        return {
            "success": True,
            "spec_id": spec_id,
            "message": "Spec created successfully",
            "output": result.stdout
        }

    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=status.HTTP_408_REQUEST_TIMEOUT,
            detail="Spec creation timed out"
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Spec creation error: {str(e)}"
        )


@router.post("/start")
async def start_build(
    request: StartBuildRequest,
    background_tasks: BackgroundTasks
) -> Dict[str, Any]:
    """
    Start a build for the given spec.

    Runs the build in the background and returns immediately.

    Args:
        request: Build start request with spec ID

    Returns:
        Build start confirmation
    """
    spec_id = request.spec_id

    # Check if build already running
    if spec_id in running_builds:
        proc = running_builds[spec_id]
        if proc.poll() is None:  # Still running
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Build already running for spec {spec_id}"
            )

    # Verify spec exists
    spec_dir = SPECS_DIR / spec_id
    if not spec_dir.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Spec '{spec_id}' not found"
        )

    try:
        # Get backend directory
        backend_dir = Path(__file__).parent.parent.parent.parent / "apps" / "backend"

        # Build command
        cmd = ["python", "run.py", "--spec", spec_id]
        if request.auto_qa:
            cmd.append("--qa")

        # Start build process in background
        process = subprocess.Popen(
            cmd,
            cwd=backend_dir,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )

        running_builds[spec_id] = process

        # Schedule cleanup on completion
        background_tasks.add_task(monitor_build, spec_id, process)

        return {
            "success": True,
            "spec_id": spec_id,
            "message": "Build started successfully",
            "pid": process.pid
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to start build: {str(e)}"
        )


@router.post("/stop/{spec_id}")
async def stop_build(spec_id: str) -> Dict[str, Any]:
    """
    Stop a running build.

    Args:
        spec_id: Spec ID

    Returns:
        Stop confirmation
    """
    if spec_id not in running_builds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No running build found for spec {spec_id}"
        )

    process = running_builds[spec_id]

    if process.poll() is not None:
        # Already terminated
        del running_builds[spec_id]
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail=f"Build for spec {spec_id} already completed"
        )

    try:
        # Send SIGTERM for graceful shutdown
        process.terminate()

        # Wait up to 5 seconds for graceful shutdown
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            # Force kill if still running
            process.kill()
            process.wait()

        del running_builds[spec_id]

        return {
            "success": True,
            "spec_id": spec_id,
            "message": "Build stopped successfully"
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to stop build: {str(e)}"
        )


@router.post("/merge/{spec_id}")
async def merge_spec(spec_id: str) -> Dict[str, Any]:
    """
    Merge completed spec into main branch.

    Args:
        spec_id: Spec ID to merge

    Returns:
        Merge confirmation
    """
    spec_dir = SPECS_DIR / spec_id
    if not spec_dir.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Spec '{spec_id}' not found"
        )

    try:
        backend_dir = Path(__file__).parent.parent.parent.parent / "apps" / "backend"

        # Run merge command
        result = subprocess.run(
            ["python", "run.py", "--spec", spec_id, "--merge"],
            cwd=backend_dir,
            capture_output=True,
            text=True,
            timeout=60
        )

        if result.returncode != 0:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Merge failed: {result.stderr}"
            )

        return {
            "success": True,
            "spec_id": spec_id,
            "message": "Spec merged successfully",
            "output": result.stdout
        }

    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=status.HTTP_408_REQUEST_TIMEOUT,
            detail="Merge timed out"
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Merge error: {str(e)}"
        )


@router.get("/{spec_id}/status")
async def get_build_status(spec_id: str) -> Dict[str, Any]:
    """
    Get current build status.

    Args:
        spec_id: Spec ID

    Returns:
        Build status
    """
    is_running = spec_id in running_builds and running_builds[spec_id].poll() is None

    return {
        "spec_id": spec_id,
        "is_running": is_running,
        "pid": running_builds[spec_id].pid if is_running else None
    }


async def monitor_build(spec_id: str, process: subprocess.Popen):
    """
    Monitor build process and clean up when done.

    Args:
        spec_id: Spec ID
        process: Build process
    """
    try:
        # Wait for process to complete
        process.wait()
    finally:
        # Clean up
        if spec_id in running_builds:
            del running_builds[spec_id]
