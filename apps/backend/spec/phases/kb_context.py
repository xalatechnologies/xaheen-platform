"""
Knowledge Base Context Loading
==============================

Loads relevant KB documents for spec creation.
Generates per-spec deltas when changes are needed.
"""

import json
from pathlib import Path
from typing import Any


def get_kb_path(project_dir: Path) -> Path:
    """Get the knowledge base directory path."""
    return project_dir / "docs" / "knowledge_base"


def kb_exists(project_dir: Path) -> bool:
    """Check if a knowledge base exists for the project."""
    kb_path = get_kb_path(project_dir)
    return kb_path.exists() and kb_path.is_dir()


def load_kb_summary(project_dir: Path) -> dict[str, Any]:
    """
    Load a summary of all KB documents.
    
    Returns:
        Dict with category counts and document lists
    """
    kb_path = get_kb_path(project_dir)
    if not kb_path.exists():
        return {"exists": False, "categories": {}}
    
    summary = {
        "exists": True,
        "path": str(kb_path),
        "categories": {},
        "total_documents": 0,
    }
    
    # Define KB categories and their paths
    categories = {
        "prd": ["prd", "product"],
        "requirements": ["requirements", "srsd"],
        "data": ["data", "erd", "schema"],
        "ui_ux": ["ui-ux", "ux", "ui"],
        "adrs": ["adrs", "decisions"],
        "tasks": ["tasks", "backlog"],
    }
    
    for category, possible_dirs in categories.items():
        for dir_name in possible_dirs:
            cat_path = kb_path / dir_name
            if cat_path.exists():
                docs = list(cat_path.glob("*.md")) + list(cat_path.glob("*.json"))
                if docs:
                    summary["categories"][category] = {
                        "path": str(cat_path),
                        "documents": [d.name for d in docs],
                        "count": len(docs),
                    }
                    summary["total_documents"] += len(docs)
                break
    
    return summary


def load_kb_context_for_spec(
    project_dir: Path,
    task_description: str | None = None,
) -> dict[str, Any]:
    """
    Load relevant KB context for spec creation.
    
    This loads summaries and key documents that the spec writer
    should reference instead of rewriting from scratch.
    
    Args:
        project_dir: Project root directory
        task_description: Optional task description for relevance filtering
        
    Returns:
        Dict with KB context for prompts
    """
    kb_path = get_kb_path(project_dir)
    if not kb_path.exists():
        return {"available": False}
    
    context = {
        "available": True,
        "kb_path": str(kb_path),
        "documents": {},
        "requirement_ids": [],
        "entity_ids": [],
        "flow_ids": [],
    }
    
    # Load PRD summary
    prd_path = kb_path / "prd"
    if prd_path.exists():
        prd_docs = list(prd_path.glob("*.md"))
        if prd_docs:
            context["documents"]["prd"] = {
                "path": str(prd_path),
                "files": [d.name for d in prd_docs],
            }
            # Extract user story IDs from first PRD doc
            try:
                content = prd_docs[0].read_text()
                import re
                story_ids = re.findall(r"US-\d+", content)
                context["requirement_ids"].extend(list(set(story_ids)))
            except Exception:
                pass
    
    # Load SRSD/requirements
    for req_dir in ["requirements", "srsd"]:
        req_path = kb_path / req_dir
        if req_path.exists():
            req_docs = list(req_path.glob("*.md"))
            if req_docs:
                context["documents"]["requirements"] = {
                    "path": str(req_path),
                    "files": [d.name for d in req_docs],
                }
                # Extract requirement IDs
                try:
                    for doc in req_docs[:3]:  # Limit to first 3
                        content = doc.read_text()
                        import re
                        fr_ids = re.findall(r"FR-\d+", content)
                        nfr_ids = re.findall(r"NFR-\d+", content)
                        context["requirement_ids"].extend(fr_ids + nfr_ids)
                    context["requirement_ids"] = list(set(context["requirement_ids"]))
                except Exception:
                    pass
            break
    
    # Load ERD/data
    for data_dir in ["data", "erd"]:
        data_path = kb_path / data_dir
        if data_path.exists():
            data_docs = list(data_path.glob("*.md")) + list(data_path.glob("*.json"))
            if data_docs:
                context["documents"]["data"] = {
                    "path": str(data_path),
                    "files": [d.name for d in data_docs],
                }
                # Extract entity IDs
                try:
                    for doc in data_docs[:2]:
                        content = doc.read_text()
                        import re
                        entity_ids = re.findall(r"ENTITY-\d+|E-\d+", content)
                        context["entity_ids"].extend(entity_ids)
                    context["entity_ids"] = list(set(context["entity_ids"]))
                except Exception:
                    pass
            break
    
    # Load UX flows
    for ux_dir in ["ui-ux", "ux", "ui"]:
        ux_path = kb_path / ux_dir
        if ux_path.exists():
            ux_docs = list(ux_path.glob("*.md"))
            if ux_docs:
                context["documents"]["ui_ux"] = {
                    "path": str(ux_path),
                    "files": [d.name for d in ux_docs],
                }
                # Extract flow IDs
                try:
                    for doc in ux_docs[:2]:
                        content = doc.read_text()
                        import re
                        flow_ids = re.findall(r"FLOW-\d+", content)
                        context["flow_ids"].extend(flow_ids)
                    context["flow_ids"] = list(set(context["flow_ids"]))
                except Exception:
                    pass
            break
    
    return context


def generate_kb_context_prompt(context: dict[str, Any]) -> str:
    """
    Generate prompt text for KB context.
    
    Args:
        context: KB context dict from load_kb_context_for_spec
        
    Returns:
        Prompt text to inject into spec writer/planner prompts
    """
    if not context.get("available"):
        return ""
    
    lines = [
        "## KNOWLEDGE BASE CONTEXT",
        "",
        "This project has an existing Knowledge Base. Reference these documents instead of rewriting:",
        "",
    ]
    
    docs = context.get("documents", {})
    
    if "prd" in docs:
        lines.append(f"### PRD (Product Requirements)")
        lines.append(f"Path: `{docs['prd']['path']}`")
        lines.append(f"Files: {', '.join(docs['prd']['files'][:5])}")
        lines.append("")
    
    if "requirements" in docs:
        lines.append(f"### SRSD (Software Requirements)")
        lines.append(f"Path: `{docs['requirements']['path']}`")
        lines.append(f"Files: {', '.join(docs['requirements']['files'][:5])}")
        if context.get("requirement_ids"):
            lines.append(f"Requirement IDs found: {', '.join(context['requirement_ids'][:10])}")
        lines.append("")
    
    if "data" in docs:
        lines.append(f"### Data/ERD")
        lines.append(f"Path: `{docs['data']['path']}`")
        lines.append(f"Files: {', '.join(docs['data']['files'][:5])}")
        if context.get("entity_ids"):
            lines.append(f"Entity IDs found: {', '.join(context['entity_ids'][:10])}")
        lines.append("")
    
    if "ui_ux" in docs:
        lines.append(f"### UI/UX Flows")
        lines.append(f"Path: `{docs['ui_ux']['path']}`")
        lines.append(f"Files: {', '.join(docs['ui_ux']['files'][:5])}")
        if context.get("flow_ids"):
            lines.append(f"Flow IDs found: {', '.join(context['flow_ids'][:10])}")
        lines.append("")
    
    lines.extend([
        "### Instructions",
        "",
        "1. **Reference, don't rewrite**: Link to existing KB documents using their IDs",
        "2. **Generate deltas**: If changes are needed, create a delta document in the spec folder",
        "3. **Use IDs**: Reference FR-XXX, NFR-XXX, ENTITY-XXX, FLOW-XXX in your specs",
        "4. **Read relevant docs**: Use `cat` to read specific KB files for detail",
        "",
    ])
    
    return "\n".join(lines)


def save_kb_context_to_spec(spec_dir: Path, context: dict[str, Any]) -> Path:
    """
    Save KB context summary to spec directory.
    
    Args:
        spec_dir: Spec directory
        context: KB context dict
        
    Returns:
        Path to saved file
    """
    output_path = spec_dir / "kb_context.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(context, f, indent=2, ensure_ascii=False)
    return output_path
