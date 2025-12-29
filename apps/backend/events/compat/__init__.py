"""
Compatibility Package
=====================

Provides backward compatibility adapters for the event system.
"""

from .file_adapter import (
    FileEventAdapter,
    PlanFileHandler,
    create_file_adapter,
)

__all__ = [
    "FileEventAdapter",
    "PlanFileHandler",
    "create_file_adapter",
]
