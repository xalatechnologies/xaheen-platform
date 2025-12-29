"""
Specs API endpoints.

Provides read-only access to spec files and implementation progress.
All endpoints require authentication.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any, Optional
from pathlib import Path
import json

from ..auth import get_current_user
from ..utils.file_reader import get_all_specs, get_spec_status, SPECS_DIR

router = APIRouter(prefix="/api/v1/specs", tags=["specs"])


@router.get("/")
async def list_specs(user_id: str = Depends(get_current_user)) -> Dict[str, List[Dict[str, Any]]]:
    """
    List all specs with status and metadata.

    Returns:
        Dictionary with 'specs' key containing list of spec objects

    Example response:
        {
          "specs": [
            {
              "id": "001-feature-name",
              "name": "001-feature-name",
              "status": "approved",
              "created_at": 1234567890.0,
              "updated_at": 1234567899.0
            }
          ]
        }
    """
    specs = get_all_specs()
    return {"specs": specs}


@router.get("/{spec_id}")
async def get_spec(
    spec_id: str,
    user_id: str = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Get detailed spec information including content, plan, and QA report.

    Args:
        spec_id: Spec directory name (e.g., "001-feature-name")

    Returns:
        Dictionary with spec details

    Raises:
        HTTPException: 404 if spec not found

    Example response:
        {
          "id": "001-feature-name",
          "spec": "# Feature Specification\n...",
          "plan": {...implementation plan json...},
          "qa_report": "## QA Report\n...",
          "status": "approved"
        }
    """
    spec_dir = SPECS_DIR / spec_id

    if not spec_dir.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Spec '{spec_id}' not found"
        )

    # Read spec.md
    spec_file = spec_dir / "spec.md"
    spec_md = spec_file.read_text() if spec_file.exists() else None

    # Read implementation plan
    plan_file = spec_dir / "implementation_plan.json"
    plan = None
    if plan_file.exists():
        try:
            plan = json.loads(plan_file.read_text())
        except json.JSONDecodeError:
            plan = None

    # Read QA report
    qa_file = spec_dir / "qa_report.md"
    qa_report = qa_file.read_text() if qa_file.exists() else None

    # Read requirements (if exists)
    req_file = spec_dir / "requirements.json"
    requirements = None
    if req_file.exists():
        try:
            requirements = json.loads(req_file.read_text())
        except json.JSONDecodeError:
            requirements = None

    return {
        "id": spec_id,
        "spec": spec_md,
        "plan": plan,
        "qa_report": qa_report,
        "requirements": requirements,
        "status": get_spec_status(spec_dir)
    }


@router.get("/{spec_id}/progress")
async def get_spec_progress(
    spec_id: str,
    user_id: str = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Get implementation progress for a spec.

    Calculates progress based on subtask completion in implementation plan.

    Args:
        spec_id: Spec directory name

    Returns:
        Progress statistics and subtask list

    Raises:
        HTTPException: 404 if plan not found

    Example response:
        {
          "total_tasks": 10,
          "completed": 7,
          "in_progress": 1,
          "pending": 2,
          "progress_percent": 70.0,
          "subtasks": [...]
        }
    """
    plan_file = SPECS_DIR / spec_id / "implementation_plan.json"

    if not plan_file.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Implementation plan not found for spec '{spec_id}'"
        )

    try:
        plan = json.loads(plan_file.read_text())
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to parse implementation plan"
        )

    subtasks = plan.get("subtasks", [])
    total = len(subtasks)
    completed = sum(1 for st in subtasks if st.get("status") == "completed")
    in_progress = sum(1 for st in subtasks if st.get("status") == "in_progress")
    pending = total - completed - in_progress

    return {
        "total_tasks": total,
        "completed": completed,
        "in_progress": in_progress,
        "pending": pending,
        "progress_percent": (completed / total * 100) if total > 0 else 0,
        "subtasks": subtasks
    }
