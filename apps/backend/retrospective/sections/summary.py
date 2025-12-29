"""
Summary Section Generator
=========================

Generates the "What Was Done" section of the retrospective.
"""

from typing import Any


def generate_summary_section(data: dict[str, Any]) -> dict[str, Any]:
    """
    Generate the summary section from collected data.
    
    This is a fallback generator when AI generation fails.
    The main generator uses Claude for full analysis.
    
    Args:
        data: Collected spec data
        
    Returns:
        Dictionary with summary and key_accomplishments
    """
    subtasks = data.get("implementation_plan", {}).get("subtasks", [])
    completed = [s for s in subtasks if s.get("status") == "completed"]
    
    summary = f"Completed {len(completed)} of {len(subtasks)} subtasks."
    
    accomplishments = [
        s.get("description", s.get("title", "Unknown task"))
        for s in completed
    ]
    
    return {
        "summary": summary,
        "key_accomplishments": accomplishments[:10],  # Limit to 10
    }
