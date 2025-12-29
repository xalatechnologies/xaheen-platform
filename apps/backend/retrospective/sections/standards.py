"""
Standards Section Generator
===========================

Generates the standards followed/broken section.
"""

from typing import Any


def generate_standards_section(data: dict[str, Any]) -> dict[str, Any]:
    """
    Analyze what standards were followed or violated.
    
    This is a fallback generator when AI generation fails.
    The main generator uses Claude for full analysis.
    
    Args:
        data: Collected spec data
        
    Returns:
        Dictionary with standards_followed and rules_broken
    """
    context = data.get("codebase_context", {})
    
    # Extract from codebase context
    standards_followed = []
    
    if context.get("test_framework"):
        standards_followed.append(f"Testing with {context['test_framework']}")
    
    if context.get("linter"):
        standards_followed.append(f"Linting with {context['linter']}")
    
    return {
        "standards_followed": standards_followed,
        "rules_broken": [],
    }
