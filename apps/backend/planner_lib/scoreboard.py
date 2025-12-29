"""
Acceptance Scoreboard Generator

Generates a durable, test-like acceptance scoreboard from implementation plans.
The scoreboard starts with all criteria failing and can only be flipped to passing
with evidence during QA verification.

Based on: docs/harness/anthropic-effective-harnesses.md
"""

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from .models import PlannerContext


def generate_acceptance_scoreboard(
    context: PlannerContext,
    plan_dict: dict[str, Any],
    spec_dir: Path,
) -> dict[str, Any]:
    """Generate acceptance scoreboard from plan and context.
    
    Args:
        context: Planner context with spec content and metadata
        plan_dict: The generated implementation plan as a dict
        spec_dir: Directory where the spec lives
        
    Returns:
        Complete acceptance scoreboard dictionary
    """
    spec_id = spec_dir.name
    spec_name = plan_dict.get("feature", "Unnamed Feature")
    
    criteria = []
    criterion_id = 0
    
    # Extract criteria from final_acceptance in the plan
    final_acceptance = plan_dict.get("final_acceptance", [])
    for acceptance in final_acceptance:
        criterion_id += 1
        criteria.append(_create_criterion(
            id=f"AC-{criterion_id:03d}",
            category="functional",
            title=_extract_title(acceptance),
            description=acceptance,
            priority="high",
        ))
    
    # Extract criteria from spec content sections
    spec_criteria = _extract_criteria_from_spec(context.spec_content)
    for spec_criterion in spec_criteria:
        criterion_id += 1
        criteria.append(_create_criterion(
            id=f"AC-{criterion_id:03d}",
            category=spec_criterion.get("category", "functional"),
            title=spec_criterion.get("title", ""),
            description=spec_criterion.get("description", ""),
            requirement_ref=spec_criterion.get("requirement_ref"),
            priority=spec_criterion.get("priority", "medium"),
        ))
    
    # Extract criteria from phases/subtasks verification
    phases = plan_dict.get("phases", [])
    for phase in phases:
        subtasks = phase.get("subtasks", [])
        for subtask in subtasks:
            verification = subtask.get("verification")
            if verification and verification.get("scenario"):
                criterion_id += 1
                criteria.append(_create_criterion(
                    id=f"AC-{criterion_id:03d}",
                    category="integration" if phase.get("type") == "integration" else "functional",
                    title=f"Verify: {subtask.get('id', 'subtask')}",
                    description=verification.get("scenario", ""),
                    priority="medium",
                    tags=[phase.get("name", ""), subtask.get("id", "")],
                ))
    
    # Ensure we have at least basic criteria
    if not criteria:
        criteria = [
            _create_criterion(
                id="AC-001",
                category="functional",
                title="Feature works as specified",
                description="The implemented feature meets the requirements in the spec",
                priority="critical",
            ),
            _create_criterion(
                id="AC-002",
                category="functional",
                title="No console errors",
                description="The feature runs without console errors or warnings",
                priority="high",
            ),
            _create_criterion(
                id="AC-003",
                category="integration",
                title="No regressions",
                description="Existing functionality continues to work correctly",
                priority="critical",
            ),
        ]
    
    # Calculate summary
    total = len(criteria)
    passing = sum(1 for c in criteria if c.get("passes", False))
    failing = total - passing
    critical_failing = sum(
        1 for c in criteria 
        if c.get("priority") == "critical" and not c.get("passes", False)
    )
    
    scoreboard = {
        "version": "1.0.0",
        "specId": spec_id,
        "specName": spec_name,
        "createdAt": datetime.now().isoformat(),
        "updatedAt": datetime.now().isoformat(),
        "criteria": criteria,
        "summary": {
            "total": total,
            "passing": passing,
            "failing": failing,
            "criticalFailing": critical_failing,
        },
    }
    
    return scoreboard


def _create_criterion(
    id: str,
    category: str,
    title: str,
    description: str,
    priority: str = "medium",
    requirement_ref: str | None = None,
    feature_ref: str | None = None,
    tags: list[str] | None = None,
) -> dict[str, Any]:
    """Create a single acceptance criterion."""
    criterion = {
        "id": id,
        "category": category,
        "title": title,
        "description": description,
        "steps": [
            {
                "id": f"{id}-step-1",
                "description": f"Verify: {title}",
                "expected": description,
            }
        ],
        "passes": False,  # Always starts failing
        "priority": priority,
    }
    
    if requirement_ref:
        criterion["requirementRef"] = requirement_ref
    if feature_ref:
        criterion["featureRef"] = feature_ref
    if tags:
        criterion["tags"] = tags
        
    return criterion


def _extract_title(text: str) -> str:
    """Extract a short title from a longer description."""
    # Take first 50 chars or up to first period/newline
    text = text.strip()
    for sep in [".", "\n", " - ", ":"]:
        if sep in text:
            text = text.split(sep)[0]
            break
    return text[:50].strip()


def _extract_criteria_from_spec(spec_content: str) -> list[dict[str, Any]]:
    """Extract acceptance criteria from spec content."""
    criteria = []
    
    # Look for requirement IDs (REQ-XXX patterns)
    req_pattern = r"(REQ-\d+)[:\s]+(.+?)(?=REQ-\d+|$|\n\n)"
    req_matches = re.findall(req_pattern, spec_content, re.DOTALL)
    
    for req_id, req_desc in req_matches:
        criteria.append({
            "category": "functional",
            "title": f"Requirement {req_id}",
            "description": req_desc.strip()[:200],
            "requirement_ref": req_id,
            "priority": "high",
        })
    
    # Look for user story patterns
    story_pattern = r"As a (.+?), I want (.+?) so that (.+?)(?:\.|$)"
    story_matches = re.findall(story_pattern, spec_content, re.IGNORECASE)
    
    for persona, want, benefit in story_matches:
        criteria.append({
            "category": "functional",
            "title": f"User can {want.strip()[:30]}",
            "description": f"As a {persona.strip()}, I want {want.strip()} so that {benefit.strip()}",
            "priority": "high",
        })
    
    # Look for security requirements
    if "security" in spec_content.lower() or "auth" in spec_content.lower():
        security_lines = [
            line.strip() for line in spec_content.split("\n")
            if any(kw in line.lower() for kw in ["security", "auth", "permission", "access"])
            and line.strip().startswith(("-", "*", "•"))
        ]
        for line in security_lines[:3]:  # Max 3 security criteria
            criteria.append({
                "category": "security",
                "title": "Security requirement",
                "description": line.lstrip("-*• "),
                "priority": "critical",
            })
    
    # Look for performance requirements
    perf_pattern = r"(performance|speed|latency|response time)[:\s]+(.+?)(?:\.|$)"
    perf_matches = re.findall(perf_pattern, spec_content, re.IGNORECASE)
    
    for _, perf_desc in perf_matches[:2]:  # Max 2 performance criteria
        criteria.append({
            "category": "performance",
            "title": "Performance requirement",
            "description": perf_desc.strip(),
            "priority": "medium",
        })
    
    return criteria


def save_scoreboard(scoreboard: dict[str, Any], spec_dir: Path) -> Path:
    """Save acceptance scoreboard to spec directory."""
    output_path = spec_dir / "acceptance_scoreboard.json"
    
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(scoreboard, f, indent=2, ensure_ascii=False)
    
    print(f"Acceptance scoreboard saved to: {output_path}")
    return output_path


def generate_progress_log(
    context: PlannerContext,
    plan_dict: dict[str, Any],
    spec_dir: Path,
) -> str:
    """Generate initial claude-progress.txt content."""
    spec_name = plan_dict.get("feature", "Unnamed Feature")
    phases = plan_dict.get("phases", [])
    
    content = f"""# Claude Progress Log
## Spec: {spec_name}

### Session Log

---

**Session 1** | {datetime.now().strftime("%Y-%m-%d %H:%M")}

**Status:** Planning complete, ready to start implementation

**What changed:**
- Generated implementation plan with {len(phases)} phase(s)
- Created acceptance scoreboard
- Initialized progress log

**Current phase:** Phase 1 - {phases[0].get("name", "Implementation") if phases else "Not started"}

**Next recommended action:**
- Review implementation plan
- Start with first subtask in Phase 1

**Blockers:** None

---

### Quick Reference

**Phases:**
"""
    
    for i, phase in enumerate(phases, 1):
        subtask_count = len(phase.get("subtasks", []))
        content += f"- Phase {i}: {phase.get('name', 'Unnamed')} ({subtask_count} subtask{'s' if subtask_count != 1 else ''})\n"
    
    content += f"""
**Final Acceptance Criteria:**
"""
    
    for criteria in plan_dict.get("final_acceptance", []):
        content += f"- [ ] {criteria}\n"
    
    return content


def save_progress_log(content: str, spec_dir: Path) -> Path:
    """Save progress log to spec directory."""
    output_path = spec_dir / "claude-progress.txt"
    
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(content)
    
    print(f"Progress log saved to: {output_path}")
    return output_path
