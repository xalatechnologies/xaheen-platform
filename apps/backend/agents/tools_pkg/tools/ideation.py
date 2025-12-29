"""
Ideation Tools
==============

Tools for querying and marking ideation items as fixed during task execution.
Enables agents to proactively address codebase improvements while working on tasks.

Ideation items are stored in `.xaheen/ideation/items.json` and represent:
- Security improvements
- Performance optimizations
- Tech stack updates
- Standards compliance issues
- UX enhancements
- Dependency updates
"""

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

try:
    from claude_agent_sdk import tool

    SDK_TOOLS_AVAILABLE = True
except ImportError:
    SDK_TOOLS_AVAILABLE = False
    tool = None


# =============================================================================
# IDEATION FILE MANAGEMENT
# =============================================================================


def _get_ideation_file(project_dir: Path) -> Path:
    """Get path to ideation items file."""
    ideation_dir = project_dir / ".xaheen" / "ideation"
    ideation_dir.mkdir(parents=True, exist_ok=True)
    return ideation_dir / "items.json"


def _load_ideation_items(project_dir: Path) -> list[dict]:
    """Load ideation items from file."""
    items_file = _get_ideation_file(project_dir)
    if not items_file.exists():
        return []
    try:
        with open(items_file) as f:
            data = json.load(f)
            return data.get("items", [])
    except (json.JSONDecodeError, IOError):
        return []


def _save_ideation_items(project_dir: Path, items: list[dict]) -> None:
    """Save ideation items to file."""
    items_file = _get_ideation_file(project_dir)
    data = {
        "version": "1.0",
        "last_updated": datetime.now(timezone.utc).isoformat(),
        "items": items,
    }
    with open(items_file, "w") as f:
        json.dump(data, f, indent=2)


def _match_files(item_files: list[str], task_files: list[str]) -> bool:
    """Check if any ideation affected files match task files."""
    if not item_files or not task_files:
        return False
    for item_file in item_files:
        for task_file in task_files:
            # Handle wildcards (*.tsx, src/**/*.ts)
            if "*" in item_file:
                import fnmatch
                if fnmatch.fnmatch(task_file, item_file):
                    return True
            elif item_file in task_file or task_file in item_file:
                return True
    return False


# =============================================================================
# TOOL FACTORY
# =============================================================================


def create_ideation_tools(spec_dir: Path, project_dir: Path) -> list:
    """
    Create ideation tools for agents.

    Args:
        spec_dir: Path to the spec directory
        project_dir: Path to the project root

    Returns:
        List of ideation tool functions
    """
    if not SDK_TOOLS_AVAILABLE:
        return []

    tools = []

    # -------------------------------------------------------------------------
    # Tool: query_ideation
    # -------------------------------------------------------------------------
    @tool(
        "query_ideation",
        """Query the ideation backlog for improvement items relevant to current work.

Use this BEFORE starting implementation to check if there are security,
performance, or UX improvements that should be addressed while working on
this task. This enables opportunistic fixes.

Categories: security, performance, architecture, standards, ux, dependencies, testing
Severities: critical, high, medium, low, info
Statuses: draft, selected, in_progress, fixed_in_task, dismissed

Returns matching ideation items with their details and recommendations.""",
        {
            "categories": Optional[list[str]],
            "severity": Optional[str],
            "affected_files": Optional[list[str]],
            "status": Optional[str],
            "limit": Optional[int],
        },
    )
    async def query_ideation(args: dict[str, Any]) -> dict[str, Any]:
        """Query ideation items based on filters."""
        categories = args.get("categories", [])
        min_severity = args.get("severity")
        affected_files = args.get("affected_files", [])
        status_filter = args.get("status", "draft,selected")
        limit = args.get("limit", 10)

        items = _load_ideation_items(project_dir)

        if not items:
            return {
                "content": [
                    {
                        "type": "text",
                        "text": "No ideation items found. The ideation backlog is empty.",
                    }
                ]
            }

        # Filter by status
        allowed_statuses = [s.strip() for s in status_filter.split(",")]
        filtered = [i for i in items if i.get("status", "draft") in allowed_statuses]

        # Filter by categories
        if categories:
            filtered = [
                i for i in filtered
                if i.get("category", "").lower() in [c.lower() for c in categories]
            ]

        # Filter by severity
        if min_severity:
            severity_order = ["critical", "high", "medium", "low", "info"]
            min_idx = severity_order.index(min_severity.lower()) if min_severity.lower() in severity_order else 4
            filtered = [
                i for i in filtered
                if severity_order.index(i.get("severity", "info").lower()) <= min_idx
            ]

        # Filter by affected files
        if affected_files:
            filtered = [
                i for i in filtered
                if _match_files(i.get("affected_files", []), affected_files)
            ]

        # Sort by severity (critical first)
        severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
        filtered.sort(key=lambda x: severity_order.get(x.get("severity", "info").lower(), 4))

        # Limit results
        filtered = filtered[:limit]

        if not filtered:
            return {
                "content": [
                    {
                        "type": "text",
                        "text": "No matching ideation items found with the given filters.",
                    }
                ]
            }

        # Format output
        lines = [f"Found {len(filtered)} relevant ideation items:\n"]
        for item in filtered:
            lines.append(f"### [{item.get('severity', 'info').upper()}] {item.get('title', 'Untitled')}")
            lines.append(f"**ID:** `{item.get('id', 'unknown')}`")
            lines.append(f"**Category:** {item.get('category', 'general')}")
            lines.append(f"**Status:** {item.get('status', 'draft')}")
            if item.get("description"):
                lines.append(f"**Description:** {item['description']}")
            if item.get("recommendation"):
                lines.append(f"**Recommendation:** {item['recommendation']}")
            if item.get("affected_files"):
                lines.append(f"**Affected Files:** {', '.join(item['affected_files'][:5])}")
            lines.append("")

        return {"content": [{"type": "text", "text": "\n".join(lines)}]}

    tools.append(query_ideation)

    # -------------------------------------------------------------------------
    # Tool: mark_ideation_fixed
    # -------------------------------------------------------------------------
    @tool(
        "mark_ideation_fixed",
        """Mark an ideation item as fixed during the current task.

Call this AFTER you've addressed an ideation item during implementation.
This tracks what improvements were made and links them to the task.

The item will be marked with:
- Status: fixed_in_task
- The task ID that fixed it
- Notes about what was done
- Optional commit reference""",
        {
            "ideation_id": str,
            "notes": str,
            "commit_ref": Optional[str],
        },
    )
    async def mark_ideation_fixed(args: dict[str, Any]) -> dict[str, Any]:
        """Mark an ideation item as fixed."""
        ideation_id = args["ideation_id"]
        notes = args["notes"]
        commit_ref = args.get("commit_ref")

        items = _load_ideation_items(project_dir)

        # Find the item
        item_idx = None
        for idx, item in enumerate(items):
            if item.get("id") == ideation_id:
                item_idx = idx
                break

        if item_idx is None:
            return {
                "content": [
                    {
                        "type": "text",
                        "text": f"Ideation item with ID '{ideation_id}' not found.",
                    }
                ]
            }

        # Get task info from spec
        task_id = spec_dir.name
        task_name = "Unknown"
        spec_file = spec_dir / "spec.md"
        if spec_file.exists():
            content = spec_file.read_text()
            for line in content.split("\n"):
                if line.startswith("# "):
                    task_name = line[2:].strip()
                    break

        # Update item
        items[item_idx]["status"] = "fixed_in_task"
        items[item_idx]["fixed_by"] = {
            "task_id": task_id,
            "task_name": task_name,
            "agent_type": "coder",
            "commit": commit_ref,
            "fixed_at": datetime.now(timezone.utc).isoformat(),
            "notes": notes,
        }

        _save_ideation_items(project_dir, items)

        return {
            "content": [
                {
                    "type": "text",
                    "text": f"Marked ideation item '{ideation_id}' as fixed.\n\n"
                           f"**Task:** {task_name}\n"
                           f"**Notes:** {notes}"
                           + (f"\n**Commit:** {commit_ref}" if commit_ref else ""),
                }
            ]
        }

    tools.append(mark_ideation_fixed)

    # -------------------------------------------------------------------------
    # Tool: add_ideation_item
    # -------------------------------------------------------------------------
    @tool(
        "add_ideation_item",
        """Add a new ideation item discovered during task execution.

Use this when you discover an improvement opportunity while working:
- Security vulnerabilities that should be addressed
- Performance bottlenecks
- Outdated dependencies
- Code quality issues
- Missing tests
- UX improvements

Categories: security, performance, architecture, standards, ux, dependencies, testing""",
        {
            "title": str,
            "description": str,
            "category": str,
            "severity": str,
            "recommendation": str,
            "affected_files": Optional[list[str]],
        },
    )
    async def add_ideation_item(args: dict[str, Any]) -> dict[str, Any]:
        """Add a new ideation item."""
        title = args["title"]
        description = args["description"]
        category = args.get("category", "standards")
        severity = args.get("severity", "medium")
        recommendation = args.get("recommendation", "")
        affected_files = args.get("affected_files", [])

        items = _load_ideation_items(project_dir)

        # Generate ID
        task_id = spec_dir.name
        item_count = len([i for i in items if i.get("source", {}).get("task_id") == task_id])
        new_id = f"idea-task-{task_id}-{item_count + 1:03d}"

        # Create new item
        new_item = {
            "id": new_id,
            "type": "task_discovery",
            "source": {
                "type": "task_discovery",
                "task_id": task_id,
                "detected_at": datetime.now(timezone.utc).isoformat(),
            },
            "title": title,
            "description": description,
            "category": category,
            "severity": severity,
            "recommendation": recommendation,
            "affected_files": affected_files,
            "status": "draft",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        items.append(new_item)
        _save_ideation_items(project_dir, items)

        return {
            "content": [
                {
                    "type": "text",
                    "text": f"Added new ideation item: **{title}**\n\n"
                           f"**ID:** `{new_id}`\n"
                           f"**Category:** {category}\n"
                           f"**Severity:** {severity}\n"
                           f"**Recommendation:** {recommendation}",
                }
            ]
        }

    tools.append(add_ideation_item)

    # -------------------------------------------------------------------------
    # Tool: get_ideation_summary
    # -------------------------------------------------------------------------
    @tool(
        "get_ideation_summary",
        """Get a summary of the ideation backlog status.

Shows counts by category, severity, and status. Useful for understanding
the overall state of pending improvements before starting work.""",
        {},
    )
    async def get_ideation_summary(args: dict[str, Any]) -> dict[str, Any]:
        """Get ideation backlog summary."""
        items = _load_ideation_items(project_dir)

        if not items:
            return {
                "content": [
                    {"type": "text", "text": "Ideation backlog is empty."}
                ]
            }

        # Count by status
        status_counts: dict[str, int] = {}
        category_counts: dict[str, int] = {}
        severity_counts: dict[str, int] = {}

        for item in items:
            status = item.get("status", "draft")
            category = item.get("category", "other")
            severity = item.get("severity", "info")

            status_counts[status] = status_counts.get(status, 0) + 1
            category_counts[category] = category_counts.get(category, 0) + 1
            severity_counts[severity] = severity_counts.get(severity, 0) + 1

        lines = [f"# Ideation Backlog Summary\n"]
        lines.append(f"**Total Items:** {len(items)}\n")

        lines.append("## By Status")
        for status, count in sorted(status_counts.items()):
            lines.append(f"- {status}: {count}")

        lines.append("\n## By Category")
        for category, count in sorted(category_counts.items()):
            lines.append(f"- {category}: {count}")

        lines.append("\n## By Severity")
        severity_order = ["critical", "high", "medium", "low", "info"]
        for severity in severity_order:
            if severity in severity_counts:
                lines.append(f"- {severity}: {severity_counts[severity]}")

        # Highlight critical/high items
        critical_items = [i for i in items if i.get("severity") in ["critical", "high"] and i.get("status") in ["draft", "selected"]]
        if critical_items:
            lines.append(f"\n## High Priority Items ({len(critical_items)})")
            for item in critical_items[:5]:
                lines.append(f"- [{item.get('severity', 'high').upper()}] {item.get('title', 'Untitled')}")

        return {"content": [{"type": "text", "text": "\n".join(lines)}]}

    tools.append(get_ideation_summary)

    return tools
