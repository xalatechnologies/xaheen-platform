"""
Regression Memory Package
==========================

Historical failure tracking using Supabase task_insights table.
"""

from .memory import FailureRecord, RegressionMemory

__all__ = [
    "RegressionMemory",
    "FailureRecord",
]
