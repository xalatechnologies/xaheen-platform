"""
Acceptance Criteria Section Generator
=====================================

Generates the acceptance criteria status section.
"""

from typing import Any

from ..collector import get_acceptance_criteria_from_scoreboard


def generate_acceptance_section(data: dict[str, Any]) -> list[dict[str, Any]]:
    """
    Extract acceptance criteria status from scoreboard.
    
    Args:
        data: Collected spec data
        
    Returns:
        List of acceptance criterion status dictionaries
    """
    scoreboard = data.get("acceptance_scoreboard", {})
    return get_acceptance_criteria_from_scoreboard(scoreboard)
