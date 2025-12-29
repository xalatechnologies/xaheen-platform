"""
Retrospective Generator
=======================

Main orchestrator for generating task retrospectives.
Uses Claude to analyze spec artifacts and produce comprehensive retrospectives.
"""

import json
import os
from datetime import datetime
from pathlib import Path
from typing import Optional

from debug import debug, debug_error, debug_section, debug_success

from .collector import (
    CollectedData,
    collect_spec_data,
    get_task_name_from_spec,
    get_acceptance_criteria_from_scoreboard,
)
from .formatter import format_retrospective_markdown, format_retrospective_summary
from .schemas import (
    Retrospective,
    Decision,
    DecisionType,
    AcceptanceCriterion,
    ACStatus,
    Issue,
    IssueSeverity,
    Improvement,
    CodebaseInsight,
    InsightCategory,
    StandardViolation,
    VulnerabilityFixed,
    EffortEstimate,
    retrospective_to_dict,
)


# =============================================================================
# CONFIGURATION
# =============================================================================


def get_retrospective_model() -> str:
    """Get the model to use for retrospective generation."""
    return os.getenv("RETROSPECTIVE_MODEL", "claude-sonnet-4-5-20250929")


def get_retrospective_max_tokens() -> int:
    """Get max tokens for retrospective generation."""
    return int(os.getenv("RETROSPECTIVE_MAX_TOKENS", "8000"))


# =============================================================================
# PROMPT BUILDING
# =============================================================================


def _build_retrospective_prompt(data: CollectedData, task_name: str) -> str:
    """Build the prompt for retrospective generation."""
    
    # Format subtasks
    subtasks_text = ""
    if data.subtasks_completed:
        subtasks_text = "\n".join([
            f"- [{st.get('status', 'unknown')}] {st.get('description', st.get('title', 'Unknown'))}"
            for st in data.subtasks_completed
        ])
    
    # Format QA reports
    qa_reports_text = ""
    if data.qa_reports:
        qa_reports_text = "\n\n---\n\n".join([
            f"### QA Report {i+1}\n\n{report[:2000]}..."
            if len(report) > 2000 else f"### QA Report {i+1}\n\n{report}"
            for i, report in enumerate(data.qa_reports)
        ])
    
    # Format acceptance criteria
    ac_text = ""
    criteria = get_acceptance_criteria_from_scoreboard(data.acceptance_scoreboard)
    if criteria:
        ac_text = json.dumps(criteria, indent=2)
    
    # Format git changes
    git_text = ""
    if data.git_diff:
        git_text = f"""
Files Changed: {len(data.git_diff.files_changed)}
Lines: +{data.git_diff.lines_added} -{data.git_diff.lines_removed}
Files: {', '.join(data.git_diff.files_changed[:10])}
{'...' if len(data.git_diff.files_changed) > 10 else ''}

Commits:
{chr(10).join([f"- {c['hash'][:7]}: {c['message']}" for c in data.git_diff.commits[:10]])}
"""
    
    prompt = f"""# Task Retrospective Generation

You are generating a comprehensive retrospective for a completed development task.
Think of this as a sprint retrospective meeting where you, as the AI developer,
share insights with your human teammates.

## Task Information

**Task Name:** {task_name}
**Duration:** {data.duration_minutes} minutes
**QA Iterations:** {data.qa_iterations}

## Specification

```markdown
{data.spec_content[:5000]}{'...' if len(data.spec_content) > 5000 else ''}
```

## Implementation Plan

```json
{json.dumps(data.implementation_plan, indent=2)[:3000]}
```

## Completed Subtasks

{subtasks_text or "No subtasks recorded."}

## QA Reports

{qa_reports_text or "No QA reports available."}

## Acceptance Criteria Status

```json
{ac_text or "{}"}
```

## Git Changes

{git_text or "No git data available."}

## Codebase Context

```json
{json.dumps(data.codebase_context, indent=2)[:2000] if data.codebase_context else "{}"}
```

---

## Instructions

Generate a comprehensive retrospective document. Be specific and detailed.
Focus on actionable insights and learnings.

Provide your response as a JSON object with the following structure:

```json
{{
  "summary": "What was accomplished (1-2 paragraphs)",
  "key_accomplishments": ["accomplishment 1", "accomplishment 2"],
  "decisions": [
    {{
      "type": "design|infrastructure|architecture|security|performance|ux|technical",
      "title": "Decision title",
      "description": "What was decided",
      "rationale": "Why this choice was made",
      "alternatives_considered": ["alt1", "alt2"],
      "affected_files": ["file1.ts"],
      "trade_offs": "Optional trade-offs",
      "future_implications": "Optional future implications"
    }}
  ],
  "standards_followed": ["Standard 1", "Standard 2"],
  "rules_broken": [
    {{
      "standard": "What standard was violated",
      "violation": "How it was violated",
      "reason": "Why it was necessary",
      "remediation": "How to fix in future"
    }}
  ],
  "constraints": ["Constraint 1", "Constraint 2"],
  "issues": [
    {{
      "title": "Issue title",
      "description": "What happened",
      "category": "general|dependency|api|performance|testing",
      "severity": "critical|high|medium|low",
      "resolution": "How it was resolved",
      "related_files": ["file.ts"]
    }}
  ],
  "improvements": [
    {{
      "title": "Improvement title",
      "description": "What could be improved",
      "category": "security|performance|architecture|standards|ux|dependencies|testing",
      "priority": "high|medium|low",
      "estimated_effort": "trivial|small|medium|large|epic",
      "rationale": "Why this matters"
    }}
  ],
  "acceptance_criteria": [
    {{
      "criterion": "The criterion text",
      "status": "pass|fail|partial|not_tested",
      "evidence": "Evidence or test result",
      "notes": "Optional notes"
    }}
  ],
  "vulnerabilities_fixed": [
    {{
      "title": "Vulnerability title",
      "description": "What was the issue",
      "severity": "critical|high|medium|low",
      "fix_description": "How it was fixed",
      "cwe_id": "Optional CWE-XXX"
    }}
  ],
  "next_steps": ["Next step 1", "Next step 2"],
  "follow_up_tasks": ["Follow-up task 1"],
  "codebase_insights": [
    {{
      "category": "security|performance|architecture|standards|ux|dependencies|testing",
      "title": "Insight title",
      "description": "What was observed",
      "recommendation": "What should be done",
      "industry_standard": "Optional reference to industry standard",
      "severity": "critical|high|medium|low|info"
    }}
  ]
}}
```

Be thorough but concise. Focus on:
1. **What was actually done** - not just plans, but outcomes
2. **Why decisions were made** - rationale and trade-offs
3. **What was learned** - insights for future tasks
4. **What could be improved** - actionable suggestions

If certain sections don't apply, use empty arrays.
"""
    
    return prompt


def _parse_retrospective_response(
    response_text: str,
    task_id: str,
    task_name: str,
    spec_dir: Path,
    data: CollectedData,
    model: str,
) -> Retrospective:
    """Parse Claude's response into a Retrospective object."""
    
    # Try to extract JSON from response
    json_str = response_text
    
    # Handle markdown code blocks
    if "```json" in json_str:
        start = json_str.index("```json") + 7
        end = json_str.index("```", start)
        json_str = json_str[start:end].strip()
    elif "```" in json_str:
        start = json_str.index("```") + 3
        end = json_str.index("```", start)
        json_str = json_str[start:end].strip()
    
    try:
        parsed = json.loads(json_str)
    except json.JSONDecodeError as e:
        debug_error("generator", f"Failed to parse response JSON: {e}")
        # Return minimal retrospective
        return Retrospective(
            task_id=task_id,
            task_name=task_name,
            spec_directory=str(spec_dir),
            generated_at=datetime.now(),
            summary="Failed to generate detailed retrospective.",
            model_used=model,
        )
    
    # Build Retrospective from parsed data
    retro = Retrospective(
        task_id=task_id,
        task_name=task_name,
        spec_directory=str(spec_dir),
        generated_at=datetime.now(),
        duration_minutes=data.duration_minutes,
        qa_iterations=data.qa_iterations,
        files_modified=len(data.git_diff.files_changed),
        lines_added=data.git_diff.lines_added,
        lines_removed=data.git_diff.lines_removed,
        subtasks_completed=len(data.subtasks_completed),
        subtasks_total=data.subtasks_total,
        summary=parsed.get("summary", ""),
        key_accomplishments=parsed.get("key_accomplishments", []),
        standards_followed=parsed.get("standards_followed", []),
        constraints=parsed.get("constraints", []),
        next_steps=parsed.get("next_steps", []),
        follow_up_tasks=parsed.get("follow_up_tasks", []),
        model_used=model,
    )
    
    # Parse decisions
    for d in parsed.get("decisions", []):
        try:
            dtype = DecisionType(d.get("type", "technical"))
        except ValueError:
            dtype = DecisionType.TECHNICAL
        
        retro.decisions.append(Decision(
            type=dtype,
            title=d.get("title", ""),
            description=d.get("description", ""),
            rationale=d.get("rationale", ""),
            alternatives_considered=d.get("alternatives_considered", []),
            affected_files=d.get("affected_files", []),
            trade_offs=d.get("trade_offs"),
            future_implications=d.get("future_implications"),
        ))
    
    # Parse rules broken
    for r in parsed.get("rules_broken", []):
        retro.rules_broken.append(StandardViolation(
            standard=r.get("standard", ""),
            violation=r.get("violation", ""),
            reason=r.get("reason", ""),
            remediation=r.get("remediation"),
            files_affected=r.get("files_affected", []),
        ))
    
    # Parse issues
    for i in parsed.get("issues", []):
        try:
            severity = IssueSeverity(i.get("severity", "medium"))
        except ValueError:
            severity = IssueSeverity.MEDIUM
        
        retro.issues.append(Issue(
            title=i.get("title", ""),
            description=i.get("description", ""),
            category=i.get("category", "general"),
            severity=severity,
            resolution=i.get("resolution"),
            workaround=i.get("workaround"),
            related_files=i.get("related_files", []),
        ))
    
    # Parse improvements
    for imp in parsed.get("improvements", []):
        try:
            category = InsightCategory(imp.get("category", "standards"))
        except ValueError:
            category = InsightCategory.STANDARDS
        
        try:
            effort = EffortEstimate(imp.get("estimated_effort", "medium"))
        except ValueError:
            effort = EffortEstimate.MEDIUM
        
        retro.improvements.append(Improvement(
            title=imp.get("title", ""),
            description=imp.get("description", ""),
            category=category,
            priority=imp.get("priority", "medium"),
            estimated_effort=effort,
            rationale=imp.get("rationale"),
            affected_files=imp.get("affected_files", []),
        ))
    
    # Parse acceptance criteria
    for ac in parsed.get("acceptance_criteria", []):
        try:
            status = ACStatus(ac.get("status", "not_tested"))
        except ValueError:
            status = ACStatus.NOT_TESTED
        
        retro.acceptance_criteria.append(AcceptanceCriterion(
            criterion=ac.get("criterion", ""),
            status=status,
            evidence=ac.get("evidence", ""),
            notes=ac.get("notes"),
            test_method=ac.get("test_method"),
        ))
    
    # Parse vulnerabilities fixed
    for v in parsed.get("vulnerabilities_fixed", []):
        retro.vulnerabilities_fixed.append(VulnerabilityFixed(
            title=v.get("title", ""),
            description=v.get("description", ""),
            severity=v.get("severity", "medium"),
            fix_description=v.get("fix_description", ""),
            cwe_id=v.get("cwe_id"),
            files_fixed=v.get("files_fixed", []),
        ))
    
    # Parse codebase insights
    for ci in parsed.get("codebase_insights", []):
        try:
            category = InsightCategory(ci.get("category", "standards"))
        except ValueError:
            category = InsightCategory.STANDARDS
        
        retro.codebase_insights.append(CodebaseInsight(
            category=category,
            title=ci.get("title", ""),
            description=ci.get("description", ""),
            recommendation=ci.get("recommendation", ""),
            industry_standard=ci.get("industry_standard"),
            reference_url=ci.get("reference_url"),
            affected_files=ci.get("affected_files", []),
            severity=ci.get("severity", "info"),
        ))
    
    return retro


# =============================================================================
# MAIN GENERATOR
# =============================================================================


async def generate_retrospective(
    spec_dir: Path,
    project_dir: Path,
    model: Optional[str] = None,
) -> Retrospective:
    """
    Generate a comprehensive task retrospective.
    
    This is the main entry point called after QA approval.
    
    Args:
        spec_dir: Path to spec directory (.xaheen/specs/XXX-name/)
        project_dir: Path to project root
        model: Optional model override
        
    Returns:
        Retrospective object with all sections populated
    """
    debug_section("retrospective", "Generating Task Retrospective")
    
    model = model or get_retrospective_model()
    task_id = spec_dir.name
    task_name = get_task_name_from_spec(spec_dir)
    
    debug("retrospective", "Starting generation", task_id=task_id, task_name=task_name)
    
    # Collect all spec data
    data = collect_spec_data(spec_dir, project_dir)
    
    # Build prompt
    prompt = _build_retrospective_prompt(data, task_name)
    
    # Call Claude for generation
    try:
        from core.client import create_client
        
        client = create_client(
            project_dir=project_dir,
            spec_dir=spec_dir,
            model=model,
            agent_type="retrospective",
            max_thinking_tokens=None,
        )
        
        debug("retrospective", "Calling Claude for retrospective generation")
        
        response = client.messages.create(
            model=model,
            max_tokens=get_retrospective_max_tokens(),
            messages=[
                {"role": "user", "content": prompt}
            ],
        )
        
        response_text = response.content[0].text
        
    except Exception as e:
        debug_error("retrospective", f"Claude API call failed: {e}")
        # Return minimal retrospective on error
        retro = Retrospective(
            task_id=task_id,
            task_name=task_name,
            spec_directory=str(spec_dir),
            generated_at=datetime.now(),
            duration_minutes=data.duration_minutes,
            qa_iterations=data.qa_iterations,
            files_modified=len(data.git_diff.files_changed),
            lines_added=data.git_diff.lines_added,
            lines_removed=data.git_diff.lines_removed,
            summary=f"Retrospective generation failed: {e}",
            model_used=model,
        )
        retro.markdown_content = format_retrospective_markdown(retro)
        return retro
    
    # Parse response
    retro = _parse_retrospective_response(
        response_text,
        task_id,
        task_name,
        spec_dir,
        data,
        model,
    )
    
    # Generate markdown content
    retro.markdown_content = format_retrospective_markdown(retro)
    
    debug_success(
        "retrospective",
        "Retrospective generated",
        decisions=len(retro.decisions),
        issues=len(retro.issues),
        insights=len(retro.codebase_insights),
    )
    
    return retro


def save_retrospective(retro: Retrospective, spec_dir: Path) -> Path:
    """
    Save retrospective to spec directory.
    
    Args:
        retro: The Retrospective to save
        spec_dir: Spec directory path
        
    Returns:
        Path to saved file
    """
    # Save markdown
    md_path = spec_dir / "TASK_RETROSPECTIVE.md"
    md_path.write_text(retro.markdown_content, encoding="utf-8")
    
    # Save JSON for structured access
    json_path = spec_dir / "retrospective.json"
    json_data = retrospective_to_dict(retro)
    json_path.write_text(json.dumps(json_data, indent=2), encoding="utf-8")
    
    debug("retrospective", "Retrospective saved", path=str(md_path))
    
    return md_path
