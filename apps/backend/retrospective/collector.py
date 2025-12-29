"""
Data Collector for Retrospective Generation
============================================

Collects structured data from spec directory artifacts:
- spec.md - Original specification
- implementation_plan.json - Subtask breakdown
- qa_report.md - QA validation results
- QA_FIX_REQUEST.md - Issues fixed
- context.json - Codebase context used
- acceptance_scoreboard.json - AC tracking
- qa_signoff.json - QA approval details
"""

import json
import subprocess
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Optional, Any

from debug import debug, debug_warning


# =============================================================================
# DATA STRUCTURES
# =============================================================================


@dataclass
class GitDiffSummary:
    """Summary of git changes for a spec."""
    files_changed: list[str] = field(default_factory=list)
    lines_added: int = 0
    lines_removed: int = 0
    commits: list[dict] = field(default_factory=list)


@dataclass
class CollectedData:
    """All data needed for retrospective generation."""
    
    # Spec content
    spec_content: str = ""
    spec_metadata: dict = field(default_factory=dict)
    
    # Implementation details
    implementation_plan: dict = field(default_factory=dict)
    subtasks_completed: list[dict] = field(default_factory=list)
    subtasks_total: int = 0
    
    # QA data
    qa_reports: list[str] = field(default_factory=list)
    qa_iterations: int = 0
    qa_signoff: Optional[dict] = None
    qa_fix_requests: list[str] = field(default_factory=list)
    
    # Acceptance criteria
    acceptance_scoreboard: dict = field(default_factory=dict)
    
    # Context
    codebase_context: dict = field(default_factory=dict)
    requirements: dict = field(default_factory=dict)
    
    # Git data
    git_diff: GitDiffSummary = field(default_factory=GitDiffSummary)
    
    # Timing
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    
    @property
    def duration_minutes(self) -> int:
        """Calculate duration in minutes."""
        if self.start_time and self.end_time:
            delta = self.end_time - self.start_time
            return int(delta.total_seconds() / 60)
        return 0


# =============================================================================
# FILE READERS
# =============================================================================


def _read_json_file(path: Path) -> dict:
    """Read and parse a JSON file."""
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        debug_warning("collector", f"Failed to parse JSON: {path}", error=str(e))
        return {}


def _read_text_file(path: Path) -> str:
    """Read a text file."""
    if not path.exists():
        return ""
    try:
        return path.read_text(encoding="utf-8")
    except Exception as e:
        debug_warning("collector", f"Failed to read file: {path}", error=str(e))
        return ""


def _find_qa_reports(spec_dir: Path) -> list[str]:
    """Find all QA report files (including versioned ones)."""
    reports = []
    
    # Main QA report
    main_report = spec_dir / "qa_report.md"
    if main_report.exists():
        reports.append(_read_text_file(main_report))
    
    # Versioned reports (qa_report_v1.md, qa_report_v2.md, etc.)
    for i in range(1, 100):
        versioned = spec_dir / f"qa_report_v{i}.md"
        if versioned.exists():
            reports.append(_read_text_file(versioned))
        else:
            break
    
    return reports


def _find_qa_fix_requests(spec_dir: Path) -> list[str]:
    """Find all QA fix request files."""
    requests = []
    
    # Main fix request
    main_request = spec_dir / "QA_FIX_REQUEST.md"
    if main_request.exists():
        requests.append(_read_text_file(main_request))
    
    # Versioned requests
    for i in range(1, 100):
        versioned = spec_dir / f"QA_FIX_REQUEST_v{i}.md"
        if versioned.exists():
            requests.append(_read_text_file(versioned))
        else:
            break
    
    return requests


# =============================================================================
# GIT DATA COLLECTION
# =============================================================================


def _get_git_diff_summary(project_dir: Path, spec_name: str) -> GitDiffSummary:
    """Get git diff summary for the spec branch."""
    summary = GitDiffSummary()
    
    # Get the spec branch name
    branch_name = f"xaheen/{spec_name}"
    
    try:
        # Check if branch exists
        result = subprocess.run(
            ["git", "rev-parse", "--verify", branch_name],
            cwd=project_dir,
            capture_output=True,
            text=True,
        )
        
        if result.returncode != 0:
            debug("collector", f"Branch {branch_name} not found")
            return summary
        
        # Get base branch (usually main or master)
        base_branch = "main"
        result = subprocess.run(
            ["git", "rev-parse", "--verify", "main"],
            cwd=project_dir,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            base_branch = "master"
        
        # Get diff stats
        result = subprocess.run(
            ["git", "diff", "--stat", f"{base_branch}...{branch_name}"],
            cwd=project_dir,
            capture_output=True,
            text=True,
        )
        
        if result.returncode == 0:
            lines = result.stdout.strip().split("\n")
            for line in lines:
                if "|" in line:
                    # Parse file name
                    parts = line.split("|")
                    if len(parts) >= 1:
                        filename = parts[0].strip()
                        if filename and not filename.startswith(" "):
                            summary.files_changed.append(filename)
                elif "insertion" in line or "deletion" in line:
                    # Parse summary line
                    # e.g., "10 files changed, 500 insertions(+), 100 deletions(-)"
                    if "insertion" in line:
                        try:
                            idx = line.index("insertion")
                            num_str = line[:idx].split(",")[-1].strip().split()[0]
                            summary.lines_added = int(num_str)
                        except (ValueError, IndexError):
                            pass
                    if "deletion" in line:
                        try:
                            idx = line.index("deletion")
                            num_str = line[:idx].split(",")[-1].strip().split()[0]
                            summary.lines_removed = int(num_str)
                        except (ValueError, IndexError):
                            pass
        
        # Get commits
        result = subprocess.run(
            ["git", "log", "--oneline", f"{base_branch}...{branch_name}"],
            cwd=project_dir,
            capture_output=True,
            text=True,
        )
        
        if result.returncode == 0:
            for line in result.stdout.strip().split("\n"):
                if line:
                    parts = line.split(" ", 1)
                    if len(parts) == 2:
                        summary.commits.append({
                            "hash": parts[0],
                            "message": parts[1],
                        })
    
    except Exception as e:
        debug_warning("collector", "Failed to get git diff summary", error=str(e))
    
    return summary


# =============================================================================
# MAIN COLLECTOR
# =============================================================================


def collect_spec_data(spec_dir: Path, project_dir: Path) -> CollectedData:
    """
    Collect all data from spec directory for retrospective generation.
    
    Args:
        spec_dir: Path to spec directory (.xaheen/specs/XXX-name/)
        project_dir: Path to project root
        
    Returns:
        CollectedData with all relevant artifacts
    """
    debug("collector", "Collecting spec data", spec_dir=str(spec_dir))
    
    data = CollectedData()
    
    # Extract spec name from directory
    spec_name = spec_dir.name
    
    # =================================
    # Read spec content
    # =================================
    spec_path = spec_dir / "spec.md"
    data.spec_content = _read_text_file(spec_path)
    
    # Try to extract metadata from spec
    if data.spec_content:
        # Look for YAML frontmatter
        if data.spec_content.startswith("---"):
            try:
                end_idx = data.spec_content.index("---", 3)
                frontmatter = data.spec_content[3:end_idx].strip()
                # Simple parsing (not full YAML)
                for line in frontmatter.split("\n"):
                    if ":" in line:
                        key, value = line.split(":", 1)
                        data.spec_metadata[key.strip()] = value.strip()
            except ValueError:
                pass
    
    # =================================
    # Read implementation plan
    # =================================
    plan_path = spec_dir / "implementation_plan.json"
    data.implementation_plan = _read_json_file(plan_path)
    
    if data.implementation_plan:
        subtasks = data.implementation_plan.get("subtasks", [])
        data.subtasks_total = len(subtasks)
        data.subtasks_completed = [
            st for st in subtasks
            if st.get("status") == "completed"
        ]
    
    # =================================
    # Read QA data
    # =================================
    data.qa_reports = _find_qa_reports(spec_dir)
    data.qa_iterations = len(data.qa_reports)
    data.qa_fix_requests = _find_qa_fix_requests(spec_dir)
    
    # QA signoff
    signoff_path = spec_dir / "qa_signoff.json"
    data.qa_signoff = _read_json_file(signoff_path) or None
    
    # =================================
    # Read acceptance criteria
    # =================================
    scoreboard_path = spec_dir / "acceptance_scoreboard.json"
    data.acceptance_scoreboard = _read_json_file(scoreboard_path)
    
    # =================================
    # Read context
    # =================================
    context_path = spec_dir / "context.json"
    data.codebase_context = _read_json_file(context_path)
    
    requirements_path = spec_dir / "requirements.json"
    data.requirements = _read_json_file(requirements_path)
    
    # =================================
    # Collect git data
    # =================================
    data.git_diff = _get_git_diff_summary(project_dir, spec_name)
    
    # =================================
    # Timing (from implementation plan)
    # =================================
    if data.implementation_plan:
        start_str = data.implementation_plan.get("started_at")
        if start_str:
            try:
                data.start_time = datetime.fromisoformat(start_str.replace("Z", "+00:00"))
            except ValueError:
                pass
        
        end_str = data.implementation_plan.get("completed_at")
        if end_str:
            try:
                data.end_time = datetime.fromisoformat(end_str.replace("Z", "+00:00"))
            except ValueError:
                pass
    
    debug(
        "collector",
        "Data collection complete",
        spec_content_len=len(data.spec_content),
        subtasks=data.subtasks_total,
        qa_iterations=data.qa_iterations,
        files_changed=len(data.git_diff.files_changed),
    )
    
    return data


def get_task_name_from_spec(spec_dir: Path) -> str:
    """Extract task name from spec directory or content."""
    # Try spec.md title
    spec_path = spec_dir / "spec.md"
    if spec_path.exists():
        content = spec_path.read_text(encoding="utf-8")
        lines = content.split("\n")
        for line in lines:
            if line.startswith("# "):
                return line[2:].strip()
    
    # Fall back to directory name
    return spec_dir.name


def get_acceptance_criteria_from_scoreboard(scoreboard: dict) -> list[dict]:
    """Extract acceptance criteria from scoreboard data."""
    criteria = []
    
    if not scoreboard:
        return criteria
    
    items = scoreboard.get("criteria", [])
    if not items:
        # Try alternative structures
        items = scoreboard.get("acceptance_criteria", [])
    
    for item in items:
        criteria.append({
            "criterion": item.get("criterion", item.get("description", "")),
            "status": item.get("status", "not_tested"),
            "evidence": item.get("evidence", ""),
            "notes": item.get("notes", ""),
        })
    
    return criteria
