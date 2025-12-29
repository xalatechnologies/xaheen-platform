"""
Retrospective Generation Module
===============================

Generates comprehensive task retrospectives after QA approval.
These retrospectives serve as:
1. Human-readable summaries of what was accomplished
2. Learning material for future tasks
3. Knowledge base entries for agent memory

Key exports:
- generate_retrospective: Main entry point for generating retrospectives
- Retrospective: Data model for retrospective content
- sync_to_supabase: Sync retrospective to cloud knowledge base
"""

from .generator import generate_retrospective
from .schemas import (
    Retrospective,
    Decision,
    DecisionType,
    AcceptanceCriterion,
    ACStatus,
    Issue,
    Improvement,
    CodebaseInsight,
    InsightCategory,
)
from .collector import collect_spec_data, CollectedData
from .formatter import format_retrospective_markdown

__all__ = [
    # Main function
    "generate_retrospective",
    # Data models
    "Retrospective",
    "Decision",
    "DecisionType",
    "AcceptanceCriterion",
    "ACStatus",
    "Issue",
    "Improvement",
    "CodebaseInsight",
    "InsightCategory",
    # Utilities
    "collect_spec_data",
    "CollectedData",
    "format_retrospective_markdown",
]
