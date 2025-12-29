"""
Decisions Section Generator
===========================

Generates the design/infrastructure/critical decisions section.
"""

from typing import Any


def generate_decisions_section(data: dict[str, Any]) -> list[dict[str, Any]]:
    """
    Extract decisions from spec content and implementation data.
    
    This is a fallback generator when AI generation fails.
    The main generator uses Claude for full analysis.
    
    Args:
        data: Collected spec data
        
    Returns:
        List of decision dictionaries
    """
    decisions = []
    
    # Extract from implementation plan notes
    plan = data.get("implementation_plan", {})
    if plan.get("architecture_notes"):
        decisions.append({
            "type": "architecture",
            "title": "Architecture Approach",
            "description": plan["architecture_notes"],
            "rationale": "Determined during planning phase",
        })
    
    return decisions
