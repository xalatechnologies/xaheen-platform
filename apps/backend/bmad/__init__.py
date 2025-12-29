"""
BMAD Integration Module

Provides adapter infrastructure and unified data models for integrating
the BMAD-METHOD (Scale-adaptive agile AI-driven development) with the
existing Xaheen workflow.

Components:
- adapters: Framework adapter ABC and factory pattern
- models: Unified status enum and dataclasses
- glossary: BMAD and Native terminology mapping
- mapping: Status mapping utilities
"""

from bmad.models.status import UnifiedStatus
from bmad.models.task import Task
from bmad.models.checkpoint import Checkpoint
from bmad.models.work_unit import WorkUnit
from bmad.models.project import ProjectStatus
from bmad.adapters.base import FrameworkAdapter
from bmad.adapters.factory import get_adapter, register_adapter
from bmad.glossary import BMAD_GLOSSARY, NATIVE_GLOSSARY
from bmad.mapping import map_bmad_status, map_native_status

__all__ = [
    "UnifiedStatus",
    "Task",
    "Checkpoint",
    "WorkUnit",
    "ProjectStatus",
    "FrameworkAdapter",
    "get_adapter",
    "register_adapter",
    "BMAD_GLOSSARY",
    "NATIVE_GLOSSARY",
    "map_bmad_status",
    "map_native_status",
]

__version__ = "0.1.0"
