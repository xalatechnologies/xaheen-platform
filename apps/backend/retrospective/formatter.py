"""
Retrospective Markdown Formatter
================================

Formats retrospective data into a human-readable markdown document.
Designed for both human consumption and knowledge base storage.
"""

from datetime import datetime
from typing import Optional

from .schemas import (
    Retrospective,
    Decision,
    AcceptanceCriterion,
    Issue,
    Improvement,
    CodebaseInsight,
    StandardViolation,
    VulnerabilityFixed,
    ACStatus,
    DecisionType,
    InsightCategory,
)


def _format_status_emoji(status: str) -> str:
    """Convert status to emoji."""
    status_lower = status.lower()
    if status_lower == "pass":
        return "✅"
    elif status_lower == "fail":
        return "❌"
    elif status_lower == "partial":
        return "⚠️"
    else:
        return "⏳"


def _format_severity_badge(severity: str) -> str:
    """Format severity as a badge."""
    severity_lower = severity.lower()
    if severity_lower == "critical":
        return "🔴 CRITICAL"
    elif severity_lower == "high":
        return "🟠 HIGH"
    elif severity_lower == "medium":
        return "🟡 MEDIUM"
    elif severity_lower == "low":
        return "🟢 LOW"
    else:
        return "ℹ️ INFO"


def _format_category_badge(category: str) -> str:
    """Format category as a badge."""
    category_lower = category.lower()
    badges = {
        "security": "🔒",
        "performance": "⚡",
        "architecture": "🏗️",
        "ux": "🎨",
        "infrastructure": "🔧",
        "standards": "📏",
        "dependencies": "📦",
        "testing": "🧪",
    }
    emoji = badges.get(category_lower, "📋")
    return f"{emoji} {category.title()}"


def format_retrospective_markdown(retro: Retrospective) -> str:
    """
    Format a Retrospective into a complete markdown document.
    
    Args:
        retro: The Retrospective data to format
        
    Returns:
        Complete markdown string
    """
    lines = []
    
    # =================================
    # Header
    # =================================
    lines.append(f"# Task Retrospective: {retro.task_name}")
    lines.append("")
    lines.append(f"**Task ID:** `{retro.task_id}`")
    lines.append(f"**Generated:** {retro.generated_at.strftime('%Y-%m-%d %H:%M:%S')}")
    lines.append(f"**Duration:** {retro.duration_minutes} minutes")
    lines.append(f"**QA Iterations:** {retro.qa_iterations}")
    lines.append("")
    
    # Metrics summary
    lines.append("## Summary Metrics")
    lines.append("")
    lines.append("| Metric | Value |")
    lines.append("|--------|-------|")
    lines.append(f"| Subtasks Completed | {retro.subtasks_completed}/{retro.subtasks_total} |")
    lines.append(f"| Files Modified | {retro.files_modified} |")
    lines.append(f"| Lines Added | +{retro.lines_added} |")
    lines.append(f"| Lines Removed | -{retro.lines_removed} |")
    lines.append(f"| QA Iterations | {retro.qa_iterations} |")
    lines.append("")
    
    # =================================
    # 1. What Was Done
    # =================================
    lines.append("---")
    lines.append("")
    lines.append("## 1. What Was Done")
    lines.append("")
    
    if retro.summary:
        lines.append(retro.summary)
        lines.append("")
    
    if retro.key_accomplishments:
        lines.append("### Key Accomplishments")
        lines.append("")
        for acc in retro.key_accomplishments:
            lines.append(f"- {acc}")
        lines.append("")
    
    # =================================
    # 2. Decisions
    # =================================
    if retro.decisions:
        lines.append("---")
        lines.append("")
        lines.append("## 2. Key Decisions")
        lines.append("")
        
        # Group by type
        by_type: dict[str, list[Decision]] = {}
        for decision in retro.decisions:
            dtype = decision.type.value if isinstance(decision.type, DecisionType) else decision.type
            if dtype not in by_type:
                by_type[dtype] = []
            by_type[dtype].append(decision)
        
        for dtype, decisions in by_type.items():
            lines.append(f"### {dtype.title()} Decisions")
            lines.append("")
            
            for d in decisions:
                lines.append(f"#### {d.title}")
                lines.append("")
                lines.append(f"**Description:** {d.description}")
                lines.append("")
                lines.append(f"**Rationale:** {d.rationale}")
                lines.append("")
                
                if d.alternatives_considered:
                    lines.append("**Alternatives Considered:**")
                    for alt in d.alternatives_considered:
                        lines.append(f"- {alt}")
                    lines.append("")
                
                if d.trade_offs:
                    lines.append(f"**Trade-offs:** {d.trade_offs}")
                    lines.append("")
                
                if d.affected_files:
                    lines.append(f"**Affected Files:** `{', '.join(d.affected_files[:5])}`")
                    if len(d.affected_files) > 5:
                        lines.append(f"  *(and {len(d.affected_files) - 5} more)*")
                    lines.append("")
    
    # =================================
    # 3. Standards
    # =================================
    lines.append("---")
    lines.append("")
    lines.append("## 3. Standards & Patterns")
    lines.append("")
    
    if retro.standards_followed:
        lines.append("### Standards Followed")
        lines.append("")
        for standard in retro.standards_followed:
            lines.append(f"- {standard}")
        lines.append("")
    
    if retro.rules_broken:
        lines.append("### ⚠️ Rules/Standards Deviated From")
        lines.append("")
        for violation in retro.rules_broken:
            std = violation.standard if isinstance(violation, StandardViolation) else violation.get("standard", "")
            viol = violation.violation if isinstance(violation, StandardViolation) else violation.get("violation", "")
            reason = violation.reason if isinstance(violation, StandardViolation) else violation.get("reason", "")
            
            lines.append(f"#### {std}")
            lines.append("")
            lines.append(f"**Violation:** {viol}")
            lines.append("")
            lines.append(f"**Reason:** {reason}")
            lines.append("")
            
            remediation = violation.remediation if isinstance(violation, StandardViolation) else violation.get("remediation")
            if remediation:
                lines.append(f"**Suggested Remediation:** {remediation}")
                lines.append("")
    
    # =================================
    # 4. Constraints & Issues
    # =================================
    if retro.constraints or retro.issues:
        lines.append("---")
        lines.append("")
        lines.append("## 4. Constraints & Issues Encountered")
        lines.append("")
        
        if retro.constraints:
            lines.append("### Constraints")
            lines.append("")
            for constraint in retro.constraints:
                lines.append(f"- {constraint}")
            lines.append("")
        
        if retro.issues:
            lines.append("### Issues Encountered")
            lines.append("")
            for issue in retro.issues:
                severity = issue.severity.value if hasattr(issue.severity, 'value') else issue.severity
                lines.append(f"#### {_format_severity_badge(severity)}: {issue.title}")
                lines.append("")
                lines.append(f"**Description:** {issue.description}")
                lines.append("")
                
                if issue.resolution:
                    lines.append(f"**Resolution:** {issue.resolution}")
                    lines.append("")
                elif issue.workaround:
                    lines.append(f"**Workaround:** {issue.workaround}")
                    lines.append("")
                
                if issue.related_files:
                    lines.append(f"**Related Files:** `{', '.join(issue.related_files)}`")
                    lines.append("")
    
    # =================================
    # 5. What Could Be Better
    # =================================
    if retro.improvements:
        lines.append("---")
        lines.append("")
        lines.append("## 5. What Could Be Better")
        lines.append("")
        lines.append("*Retrospective learnings and improvement opportunities:*")
        lines.append("")
        
        for imp in retro.improvements:
            category = imp.category.value if isinstance(imp.category, InsightCategory) else imp.category
            lines.append(f"### {_format_category_badge(category)}: {imp.title}")
            lines.append("")
            lines.append(f"**Description:** {imp.description}")
            lines.append("")
            lines.append(f"**Priority:** {imp.priority.upper()} | **Effort:** {imp.estimated_effort}")
            lines.append("")
            
            if imp.rationale:
                lines.append(f"**Rationale:** {imp.rationale}")
                lines.append("")
    
    # =================================
    # 6. Acceptance Criteria Status
    # =================================
    lines.append("---")
    lines.append("")
    lines.append("## 6. Acceptance Criteria Status")
    lines.append("")
    
    if retro.acceptance_criteria:
        lines.append("| Criterion | Status | Evidence |")
        lines.append("|-----------|--------|----------|")
        
        for ac in retro.acceptance_criteria:
            status = ac.status.value if isinstance(ac.status, ACStatus) else ac.status
            emoji = _format_status_emoji(status)
            criterion = ac.criterion[:60] + "..." if len(ac.criterion) > 60 else ac.criterion
            evidence = ac.evidence[:50] + "..." if len(ac.evidence) > 50 else ac.evidence
            lines.append(f"| {criterion} | {emoji} {status.upper()} | {evidence} |")
        
        lines.append("")
        
        # Summary
        passed = sum(1 for ac in retro.acceptance_criteria 
                    if (ac.status.value if isinstance(ac.status, ACStatus) else ac.status).lower() == "pass")
        total = len(retro.acceptance_criteria)
        lines.append(f"**Summary:** {passed}/{total} criteria passed")
        lines.append("")
    else:
        lines.append("*No acceptance criteria defined or evaluated.*")
        lines.append("")
    
    # =================================
    # 7. Security
    # =================================
    if retro.vulnerabilities_fixed:
        lines.append("---")
        lines.append("")
        lines.append("## 7. Vulnerabilities Fixed")
        lines.append("")
        
        for vuln in retro.vulnerabilities_fixed:
            lines.append(f"### {_format_severity_badge(vuln.severity)}: {vuln.title}")
            lines.append("")
            lines.append(f"**Description:** {vuln.description}")
            lines.append("")
            lines.append(f"**Fix:** {vuln.fix_description}")
            lines.append("")
            
            if vuln.cwe_id:
                lines.append(f"**CWE:** [{vuln.cwe_id}](https://cwe.mitre.org/data/definitions/{vuln.cwe_id.replace('CWE-', '')}.html)")
                lines.append("")
            
            if vuln.files_fixed:
                lines.append(f"**Files Fixed:** `{', '.join(vuln.files_fixed)}`")
                lines.append("")
    
    # =================================
    # 8. Next Steps
    # =================================
    lines.append("---")
    lines.append("")
    lines.append("## 8. Next Steps & Recommendations")
    lines.append("")
    
    if retro.next_steps:
        lines.append("### Immediate Next Steps")
        lines.append("")
        for step in retro.next_steps:
            lines.append(f"- [ ] {step}")
        lines.append("")
    
    if retro.follow_up_tasks:
        lines.append("### Follow-up Tasks")
        lines.append("")
        for task in retro.follow_up_tasks:
            lines.append(f"- [ ] {task}")
        lines.append("")
    
    # =================================
    # 9. Codebase Insights
    # =================================
    if retro.codebase_insights:
        lines.append("---")
        lines.append("")
        lines.append("## 9. Codebase Improvement Insights")
        lines.append("")
        lines.append("*Based on industry standards and best practices:*")
        lines.append("")
        
        # Group by category
        by_category: dict[str, list[CodebaseInsight]] = {}
        for insight in retro.codebase_insights:
            cat = insight.category.value if isinstance(insight.category, InsightCategory) else insight.category
            if cat not in by_category:
                by_category[cat] = []
            by_category[cat].append(insight)
        
        for category, insights in by_category.items():
            lines.append(f"### {_format_category_badge(category)}")
            lines.append("")
            
            for insight in insights:
                lines.append(f"#### {insight.title}")
                lines.append("")
                lines.append(f"**Description:** {insight.description}")
                lines.append("")
                lines.append(f"**Recommendation:** {insight.recommendation}")
                lines.append("")
                
                if insight.industry_standard:
                    lines.append(f"**Industry Standard:** {insight.industry_standard}")
                    lines.append("")
                
                if insight.reference_url:
                    lines.append(f"**Reference:** [{insight.reference_url}]({insight.reference_url})")
                    lines.append("")
    
    # =================================
    # Footer
    # =================================
    lines.append("---")
    lines.append("")
    lines.append(f"*Generated by XAHEEN using {retro.model_used}*")
    lines.append(f"*Spec Directory: `{retro.spec_directory}`*")
    
    return "\n".join(lines)


def format_retrospective_summary(retro: Retrospective) -> str:
    """
    Format a short summary of the retrospective for notifications/logs.
    
    Args:
        retro: The Retrospective data
        
    Returns:
        Short summary string
    """
    passed = sum(1 for ac in retro.acceptance_criteria 
                if (ac.status.value if isinstance(ac.status, ACStatus) else ac.status).lower() == "pass")
    total = len(retro.acceptance_criteria)
    
    return (
        f"Task '{retro.task_name}' completed in {retro.duration_minutes}min. "
        f"AC: {passed}/{total} passed. "
        f"QA iterations: {retro.qa_iterations}. "
        f"Files changed: {retro.files_modified}. "
        f"Insights: {len(retro.codebase_insights)}."
    )
