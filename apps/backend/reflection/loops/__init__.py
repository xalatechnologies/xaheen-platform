"""
Reflection Loops Package
========================

Pre/Mid/Post implementation validation loops for agent self-assessment.
"""

from .base import (
    ReflectionContext,
    ReflectionLoop,
    ReflectionResult,
    ValidationIssue,
    Verdict,
)
from .mid_execution import MidExecutionReflection
from .post_execution import PostExecutionReflection
from .pre_implementation import PreImplementationReflection

__all__ = [
    # Base types
    "ReflectionLoop",
    "ReflectionContext",
    "ReflectionResult",
    "ValidationIssue",
    "Verdict",
    # Implementations
    "PreImplementationReflection",
    "MidExecutionReflection",
    "PostExecutionReflection",
]
