"""
Improvements Section Generator
==============================

Generates the "what could be better" section.
"""

from typing import Any


def generate_improvements_section(data: dict[str, Any]) -> list[dict[str, Any]]:
    """
    Generate improvement suggestions from analysis.
    
    This is a fallback generator when AI generation fails.
    The main generator uses Claude for full analysis.
    
    Args:
        data: Collected spec data
        
    Returns:
        List of improvement suggestion dictionaries
    """
    improvements = []
    
    # Check for missing tests
    if not data.get("qa_reports"):
        improvements.append({
            "title": "Add QA Validation",
            "description": "No QA validation was recorded for this task",
            "category": "testing",
            "priority": "medium",
            "estimated_effort": "small",
        })
    
    return improvements
