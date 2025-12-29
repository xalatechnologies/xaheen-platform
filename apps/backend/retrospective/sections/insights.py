"""
Codebase Insights Section Generator
===================================

Generates industry-standard based improvement insights.
"""

from typing import Any


def generate_insights_section(data: dict[str, Any]) -> list[dict[str, Any]]:
    """
    Generate codebase improvement insights.
    
    This is a fallback generator when AI generation fails.
    The main generator uses Claude for full analysis.
    
    Args:
        data: Collected spec data
        
    Returns:
        List of codebase insight dictionaries
    """
    insights = []
    
    # Analyze based on context
    context = data.get("codebase_context", {})
    
    # Check for security considerations
    spec_content = data.get("spec_content", "").lower()
    if any(word in spec_content for word in ["auth", "login", "password", "token"]):
        insights.append({
            "category": "security",
            "title": "Security Review Recommended",
            "description": "This task involves authentication/authorization components",
            "recommendation": "Consider a security review before deployment",
            "industry_standard": "OWASP Authentication Guidelines",
            "severity": "info",
        })
    
    return insights
