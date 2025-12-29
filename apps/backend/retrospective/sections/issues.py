"""
Issues Section Generator
========================

Generates the constraints and issues encountered section.
"""

from typing import Any


def generate_issues_section(data: dict[str, Any]) -> dict[str, Any]:
    """
    Extract issues from QA reports and fix requests.
    
    This is a fallback generator when AI generation fails.
    The main generator uses Claude for full analysis.
    
    Args:
        data: Collected spec data
        
    Returns:
        Dictionary with constraints and issues
    """
    issues = []
    
    # Extract from QA fix requests
    fix_requests = data.get("qa_fix_requests", [])
    for i, request in enumerate(fix_requests):
        if request:
            issues.append({
                "title": f"QA Issue #{i+1}",
                "description": request[:500] if len(request) > 500 else request,
                "category": "qa",
                "severity": "medium",
                "resolution": "Fixed in subsequent iteration",
            })
    
    return {
        "constraints": [],
        "issues": issues,
    }
