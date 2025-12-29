"""
Audit report generation.

Provides functions to generate human-readable and structured reports
from audit trail data.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .models import (
    AuditQuery,
    DecisionRecord,
    DecisionType,
    OutcomeStatus,
    ToolUsageRecord,
)
from .rationale_capture import analyze_tool_pattern, summarize_tool_sequence
from .storage import AuditStore


# =============================================================================
# REPORT GENERATION
# =============================================================================


def generate_session_report(
    store: AuditStore,
    session_id: str | None = None,
    format: str = "markdown",
) -> str:
    """
    Generate a comprehensive report for a session.

    Args:
        store: AuditStore instance
        session_id: Session ID (uses store's default if not provided)
        format: Output format ("markdown", "json", "text")

    Returns:
        Formatted report string
    """
    decisions = store.query_decisions()
    tools = store.get_tool_usage()
    stats = store.get_session_stats()

    if format == "json":
        return _generate_json_report(decisions, tools, stats)
    elif format == "text":
        return _generate_text_report(decisions, tools, stats)
    else:
        return _generate_markdown_report(decisions, tools, stats)


def generate_task_report(
    store: AuditStore,
    task_id: str,
    format: str = "markdown",
) -> str:
    """
    Generate a report for all decisions related to a task.

    Args:
        store: AuditStore instance
        task_id: Task ID to report on
        format: Output format ("markdown", "json", "text")

    Returns:
        Formatted report string
    """
    query = AuditQuery(task_id=task_id)
    decisions = store.query_decisions(query)
    
    # Get tool usage for each decision
    all_tools: list[ToolUsageRecord] = []
    for d in decisions:
        all_tools.extend(store.get_tool_usage(d.id))

    stats = _calculate_task_stats(decisions, all_tools)

    if format == "json":
        return _generate_json_report(decisions, all_tools, stats, task_id=task_id)
    elif format == "text":
        return _generate_text_report(decisions, all_tools, stats, task_id=task_id)
    else:
        return _generate_markdown_report(decisions, all_tools, stats, task_id=task_id)


def generate_decision_chain_report(
    store: AuditStore,
    decision_id: str,
    format: str = "markdown",
) -> str:
    """
    Generate a report for a decision's causality chain.

    Args:
        store: AuditStore instance
        decision_id: Decision ID to trace
        format: Output format ("markdown", "json", "text")

    Returns:
        Formatted report string
    """
    chain = store.get_decision_chain(decision_id)
    
    if not chain:
        return f"No decision chain found for {decision_id}"

    if format == "json":
        return json.dumps([d.to_dict() for d in chain], indent=2, default=str)
    elif format == "text":
        return _generate_chain_text_report(chain)
    else:
        return _generate_chain_markdown_report(chain)


# =============================================================================
# MARKDOWN REPORT GENERATION
# =============================================================================


def _generate_markdown_report(
    decisions: list[DecisionRecord],
    tools: list[ToolUsageRecord],
    stats: dict[str, Any],
    task_id: str | None = None,
) -> str:
    """Generate a markdown formatted report."""
    lines = []

    # Header
    if task_id:
        lines.append(f"# Audit Report: Task {task_id}")
    else:
        lines.append(f"# Session Audit Report: {stats.get('session_id', 'Unknown')}")

    lines.append("")
    lines.append(f"Generated: {datetime.now(timezone.utc).isoformat()}")
    lines.append("")

    # Summary section
    lines.append("## Summary")
    lines.append("")
    lines.append(f"- **Total Decisions**: {stats.get('total_decisions', 0)}")
    lines.append(f"- **Total Tool Calls**: {stats.get('total_tool_calls', 0)}")
    lines.append(f"- **Total Duration**: {_format_duration(stats.get('total_duration_ms', 0))}")
    lines.append(f"- **Avg Decision Duration**: {_format_duration(stats.get('avg_duration_ms', 0))}")
    lines.append("")

    # Decision types breakdown
    decision_types = stats.get("decision_types", {})
    if decision_types:
        lines.append("### Decision Types")
        lines.append("")
        for dtype, count in sorted(decision_types.items(), key=lambda x: -x[1]):
            lines.append(f"- {dtype}: {count}")
        lines.append("")

    # Outcomes breakdown
    outcomes = stats.get("outcomes", {})
    if outcomes:
        lines.append("### Outcomes")
        lines.append("")
        for outcome, count in sorted(outcomes.items(), key=lambda x: -x[1]):
            emoji = _outcome_emoji(outcome)
            lines.append(f"- {emoji} {outcome}: {count}")
        lines.append("")

    # Tool usage breakdown
    tool_usage = stats.get("tool_usage", {})
    if tool_usage:
        lines.append("### Tool Usage")
        lines.append("")
        lines.append("| Tool | Calls | Success | Failures |")
        lines.append("|------|-------|---------|----------|")
        for tool, count in sorted(tool_usage.items(), key=lambda x: -x[1]):
            success = stats.get("tool_success", {}).get(tool, 0)
            failures = stats.get("tool_failures", {}).get(tool, 0)
            lines.append(f"| {tool} | {count} | {success} | {failures} |")
        lines.append("")

    # Tool pattern analysis
    if tools:
        tool_dicts = [t.to_dict() for t in tools]
        pattern = analyze_tool_pattern(tool_dicts)
        summary = summarize_tool_sequence(tool_dicts)

        lines.append("### Tool Pattern Analysis")
        lines.append("")
        lines.append(f"- **Pattern Type**: {pattern['pattern_type']}")
        lines.append(f"- **Dominant Tool**: {pattern['dominant_tool']}")
        lines.append(f"- **Success Rate**: {pattern['success_rate']:.1%}")
        lines.append(f"- **Avg Duration**: {_format_duration(pattern['avg_duration_ms'])}")
        lines.append("")
        lines.append(f"**Tool Sequence**: {summary}")
        lines.append("")

    # Decisions timeline
    if decisions:
        lines.append("## Decision Timeline")
        lines.append("")

        for i, d in enumerate(decisions, 1):
            outcome_emoji = _outcome_emoji(d.outcome)
            confidence_bar = _confidence_bar(d.confidence)

            lines.append(f"### {i}. [{d.decision_type.upper()}] {d.decision[:100]}")
            lines.append("")
            lines.append(f"- **ID**: `{d.id[:8]}...`")
            lines.append(f"- **Timestamp**: {d.timestamp}")
            lines.append(f"- **Outcome**: {outcome_emoji} {d.outcome}")
            lines.append(f"- **Confidence**: {confidence_bar} ({d.confidence:.1%})")
            lines.append(f"- **Duration**: {_format_duration(d.duration_ms)}")

            if d.rationale:
                lines.append("")
                lines.append(f"> {d.rationale[:300]}{'...' if len(d.rationale) > 300 else ''}")

            if d.tool_calls:
                lines.append("")
                lines.append(f"**Tool Calls**: {len(d.tool_calls)}")
                tool_names = [tc.get("name", "Unknown") for tc in d.tool_calls[:5]]
                lines.append(f"  - {', '.join(tool_names)}")

            lines.append("")

    # Footer
    lines.append("---")
    lines.append("*Report generated by XAHEEN Audit Module*")

    return "\n".join(lines)


def _generate_chain_markdown_report(chain: list[DecisionRecord]) -> str:
    """Generate markdown report for a decision chain."""
    lines = []

    lines.append("# Decision Causality Chain")
    lines.append("")
    lines.append(f"Chain length: {len(chain)} decisions")
    lines.append("")

    for i, d in enumerate(chain):
        indent = "  " * i
        arrow = "" if i == 0 else ""

        lines.append(f"{indent}{arrow} **{d.decision_type.upper()}**: {d.decision[:80]}")
        lines.append(f"{indent}  - ID: `{d.id[:8]}`")
        lines.append(f"{indent}  - Confidence: {d.confidence:.1%}")
        lines.append(f"{indent}  - Outcome: {d.outcome}")

        if i < len(chain) - 1:
            lines.append(f"{indent}  |")

    return "\n".join(lines)


# =============================================================================
# JSON REPORT GENERATION
# =============================================================================


def _generate_json_report(
    decisions: list[DecisionRecord],
    tools: list[ToolUsageRecord],
    stats: dict[str, Any],
    task_id: str | None = None,
) -> str:
    """Generate a JSON formatted report."""
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "task_id": task_id,
        "summary": stats,
        "decisions": [d.to_dict() for d in decisions],
        "tool_usage": [t.to_dict() for t in tools],
    }

    if tools:
        tool_dicts = [t.to_dict() for t in tools]
        report["tool_pattern"] = analyze_tool_pattern(tool_dicts)
        report["tool_sequence"] = summarize_tool_sequence(tool_dicts)

    return json.dumps(report, indent=2, default=str)


# =============================================================================
# TEXT REPORT GENERATION
# =============================================================================


def _generate_text_report(
    decisions: list[DecisionRecord],
    tools: list[ToolUsageRecord],
    stats: dict[str, Any],
    task_id: str | None = None,
) -> str:
    """Generate a plain text formatted report."""
    lines = []

    # Header
    if task_id:
        lines.append(f"AUDIT REPORT: Task {task_id}")
    else:
        lines.append(f"SESSION AUDIT REPORT: {stats.get('session_id', 'Unknown')}")

    lines.append("=" * 60)
    lines.append(f"Generated: {datetime.now(timezone.utc).isoformat()}")
    lines.append("")

    # Summary
    lines.append("SUMMARY")
    lines.append("-" * 40)
    lines.append(f"Total Decisions:      {stats.get('total_decisions', 0)}")
    lines.append(f"Total Tool Calls:     {stats.get('total_tool_calls', 0)}")
    lines.append(f"Total Duration:       {_format_duration(stats.get('total_duration_ms', 0))}")
    lines.append(f"Avg Decision Duration: {_format_duration(stats.get('avg_duration_ms', 0))}")
    lines.append("")

    # Decision types
    decision_types = stats.get("decision_types", {})
    if decision_types:
        lines.append("DECISION TYPES")
        lines.append("-" * 40)
        for dtype, count in sorted(decision_types.items(), key=lambda x: -x[1]):
            lines.append(f"  {dtype:<20} {count:>5}")
        lines.append("")

    # Outcomes
    outcomes = stats.get("outcomes", {})
    if outcomes:
        lines.append("OUTCOMES")
        lines.append("-" * 40)
        for outcome, count in sorted(outcomes.items(), key=lambda x: -x[1]):
            lines.append(f"  {outcome:<20} {count:>5}")
        lines.append("")

    # Tool usage
    tool_usage = stats.get("tool_usage", {})
    if tool_usage:
        lines.append("TOOL USAGE")
        lines.append("-" * 40)
        lines.append(f"  {'Tool':<20} {'Calls':>8} {'Success':>8} {'Fail':>8}")
        lines.append("  " + "-" * 44)
        for tool, count in sorted(tool_usage.items(), key=lambda x: -x[1]):
            success = stats.get("tool_success", {}).get(tool, 0)
            failures = stats.get("tool_failures", {}).get(tool, 0)
            lines.append(f"  {tool:<20} {count:>8} {success:>8} {failures:>8}")
        lines.append("")

    # Decisions
    if decisions:
        lines.append("DECISIONS")
        lines.append("-" * 40)
        for i, d in enumerate(decisions, 1):
            lines.append(f"{i}. [{d.decision_type.upper()}] {d.decision[:60]}")
            lines.append(f"   Outcome: {d.outcome} | Confidence: {d.confidence:.1%}")
            if d.rationale:
                lines.append(f"   Rationale: {d.rationale[:80]}...")
            lines.append("")

    return "\n".join(lines)


def _generate_chain_text_report(chain: list[DecisionRecord]) -> str:
    """Generate text report for a decision chain."""
    lines = []

    lines.append("DECISION CAUSALITY CHAIN")
    lines.append("=" * 60)
    lines.append(f"Chain length: {len(chain)} decisions")
    lines.append("")

    for i, d in enumerate(chain):
        prefix = "ROOT" if i == 0 else f"  {'-' * (i * 2)}>"
        lines.append(f"{prefix} [{d.decision_type.upper()}] {d.decision[:60]}")
        lines.append(f"   ID: {d.id[:12]}... | Outcome: {d.outcome}")
        lines.append("")

    return "\n".join(lines)


# =============================================================================
# UTILITY FUNCTIONS
# =============================================================================


def _format_duration(ms: int) -> str:
    """Format duration in milliseconds to human readable string."""
    if ms < 1000:
        return f"{ms}ms"
    elif ms < 60000:
        return f"{ms / 1000:.1f}s"
    elif ms < 3600000:
        minutes = ms // 60000
        seconds = (ms % 60000) // 1000
        return f"{minutes}m {seconds}s"
    else:
        hours = ms // 3600000
        minutes = (ms % 3600000) // 60000
        return f"{hours}h {minutes}m"


def _outcome_emoji(outcome: str) -> str:
    """Get emoji for outcome status."""
    emojis = {
        "success": "[OK]",
        "failure": "[FAIL]",
        "partial": "[PARTIAL]",
        "pending": "[...]",
        "skipped": "[SKIP]",
        "timeout": "[TIMEOUT]",
    }
    return emojis.get(outcome.lower(), "[?]")


def _confidence_bar(confidence: float) -> str:
    """Generate a text-based confidence bar."""
    filled = int(confidence * 10)
    empty = 10 - filled
    return "[" + "#" * filled + "-" * empty + "]"


def _calculate_task_stats(
    decisions: list[DecisionRecord],
    tools: list[ToolUsageRecord],
) -> dict[str, Any]:
    """Calculate statistics for a task."""
    decision_types: dict[str, int] = {}
    outcomes: dict[str, int] = {}
    total_duration = 0

    for d in decisions:
        decision_types[d.decision_type] = decision_types.get(d.decision_type, 0) + 1
        outcomes[d.outcome] = outcomes.get(d.outcome, 0) + 1
        total_duration += d.duration_ms

    tool_usage: dict[str, int] = {}
    tool_success: dict[str, int] = {}
    tool_failures: dict[str, int] = {}

    for t in tools:
        tool_usage[t.tool_name] = tool_usage.get(t.tool_name, 0) + 1
        if t.success:
            tool_success[t.tool_name] = tool_success.get(t.tool_name, 0) + 1
        else:
            tool_failures[t.tool_name] = tool_failures.get(t.tool_name, 0) + 1

    return {
        "total_decisions": len(decisions),
        "decision_types": decision_types,
        "outcomes": outcomes,
        "total_duration_ms": total_duration,
        "avg_duration_ms": total_duration // len(decisions) if decisions else 0,
        "total_tool_calls": len(tools),
        "tool_usage": tool_usage,
        "tool_success": tool_success,
        "tool_failures": tool_failures,
    }


# =============================================================================
# FILE EXPORT
# =============================================================================


def export_session_report(
    store: AuditStore,
    output_path: Path,
    format: str = "markdown",
) -> Path:
    """
    Export a session report to a file.

    Args:
        store: AuditStore instance
        output_path: Path to write the report
        format: Output format ("markdown", "json", "text")

    Returns:
        Path to the created file
    """
    report = generate_session_report(store, format=format)

    # Determine file extension
    extensions = {
        "markdown": ".md",
        "json": ".json",
        "text": ".txt",
    }
    ext = extensions.get(format, ".txt")

    # Ensure correct extension
    output_path = Path(output_path)
    if output_path.suffix != ext:
        output_path = output_path.with_suffix(ext)

    # Write file
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(report, encoding="utf-8")

    return output_path


def export_task_report(
    store: AuditStore,
    task_id: str,
    output_path: Path,
    format: str = "markdown",
) -> Path:
    """
    Export a task report to a file.

    Args:
        store: AuditStore instance
        task_id: Task ID to report on
        output_path: Path to write the report
        format: Output format ("markdown", "json", "text")

    Returns:
        Path to the created file
    """
    report = generate_task_report(store, task_id, format=format)

    extensions = {
        "markdown": ".md",
        "json": ".json",
        "text": ".txt",
    }
    ext = extensions.get(format, ".txt")

    output_path = Path(output_path)
    if output_path.suffix != ext:
        output_path = output_path.with_suffix(ext)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(report, encoding="utf-8")

    return output_path
