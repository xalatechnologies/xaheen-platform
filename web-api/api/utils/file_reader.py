"""
File reader utility for reading .xaheen/ directory contents.

This module provides read-only access to spec files without modifying
the existing backend or frontend code.
"""

from pathlib import Path
import json
from typing import List, Dict, Optional
import os

# Path to .xaheen directory (configured via env)
SPECS_DIR = Path(os.getenv("AUTO_CLAUDE_DIR", ".xaheen/specs"))


def get_all_specs() -> List[Dict]:
    """
    Read all spec directories and return basic metadata.

    Returns:
        List of spec dictionaries with id, name, status, timestamps
    """
    if not SPECS_DIR.exists():
        return []

    specs = []
    for spec_dir in SPECS_DIR.iterdir():
        if not spec_dir.is_dir():
            continue

        spec_id = spec_dir.name
        spec_file = spec_dir / "spec.md"

        specs.append({
            "id": spec_id,
            "name": spec_id,
            "status": get_spec_status(spec_dir),
            "created_at": spec_file.stat().st_ctime if spec_file.exists() else None,
            "updated_at": spec_file.stat().st_mtime if spec_file.exists() else None
        })

    return sorted(specs, key=lambda x: x.get("updated_at") or 0, reverse=True)


def get_spec_status(spec_dir: Path) -> str:
    """
    Determine spec status by examining files in the spec directory.

    Status hierarchy:
    1. QA approved/rejected (final states)
    2. Implementation completed
    3. In progress (has implementation plan)
    4. Spec created (has spec.md)
    5. Unknown

    Args:
        spec_dir: Path to spec directory

    Returns:
        Status string (approved, rejected, implementation_completed, in_progress, spec_created, unknown)
    """
    # Check QA status first (final states)
    qa_file = spec_dir / "qa_report.md"
    if qa_file.exists():
        qa_content = qa_file.read_text()
        if "APPROVED" in qa_content:
            return "approved"
        elif "REJECTED" in qa_content:
            return "rejected"
        return "qa_completed"

    # Check implementation progress
    plan_file = spec_dir / "implementation_plan.json"
    if plan_file.exists():
        try:
            plan = json.loads(plan_file.read_text())
            subtasks = plan.get("subtasks", [])
            if subtasks and all(st.get("status") == "completed" for st in subtasks):
                return "implementation_completed"
            return "in_progress"
        except (json.JSONDecodeError, KeyError):
            return "in_progress"

    # Check if spec exists
    if (spec_dir / "spec.md").exists():
        return "spec_created"

    return "unknown"
