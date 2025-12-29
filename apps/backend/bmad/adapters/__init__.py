"""
BMAD Adapters Package

Provides the adapter infrastructure for framework integration.
"""

from bmad.adapters.base import FrameworkAdapter
from bmad.adapters.factory import get_adapter, register_adapter

__all__ = [
    "FrameworkAdapter",
    "get_adapter",
    "register_adapter",
]
