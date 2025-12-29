"""
Status Mapping Utilities

Provides utilities for mapping statuses between BMAD and native Xaheen.
"""

from typing import Dict

from bmad.models.status import UnifiedStatus


BMAD_STATUS_MAP: Dict[str, UnifiedStatus] = {
    "not_started": UnifiedStatus.PENDING,
    "todo": UnifiedStatus.PENDING,
    "backlog": UnifiedStatus.PENDING,
    "ready": UnifiedStatus.PENDING,
    "in_progress": UnifiedStatus.IN_PROGRESS,
    "active": UnifiedStatus.IN_PROGRESS,
    "working": UnifiedStatus.IN_PROGRESS,
    "coding": UnifiedStatus.IN_PROGRESS,
    "implementing": UnifiedStatus.IN_PROGRESS,
    "review": UnifiedStatus.REVIEW,
    "in_review": UnifiedStatus.REVIEW,
    "qa": UnifiedStatus.REVIEW,
    "testing": UnifiedStatus.REVIEW,
    "verification": UnifiedStatus.REVIEW,
    "blocked": UnifiedStatus.BLOCKED,
    "on_hold": UnifiedStatus.BLOCKED,
    "waiting": UnifiedStatus.BLOCKED,
    "dependency": UnifiedStatus.BLOCKED,
    "done": UnifiedStatus.COMPLETED,
    "completed": UnifiedStatus.COMPLETED,
    "finished": UnifiedStatus.COMPLETED,
    "merged": UnifiedStatus.COMPLETED,
    "deployed": UnifiedStatus.COMPLETED,
    "failed": UnifiedStatus.FAILED,
    "error": UnifiedStatus.FAILED,
    "rejected": UnifiedStatus.FAILED,
    "cancelled": UnifiedStatus.FAILED,
}


NATIVE_STATUS_MAP: Dict[str, UnifiedStatus] = {
    "backlog": UnifiedStatus.PENDING,
    "pending": UnifiedStatus.PENDING,
    "planning": UnifiedStatus.IN_PROGRESS,
    "in_progress": UnifiedStatus.IN_PROGRESS,
    "coding": UnifiedStatus.IN_PROGRESS,
    "ai_review": UnifiedStatus.REVIEW,
    "human_review": UnifiedStatus.REVIEW,
    "review": UnifiedStatus.REVIEW,
    "blocked": UnifiedStatus.BLOCKED,
    "done": UnifiedStatus.COMPLETED,
    "completed": UnifiedStatus.COMPLETED,
    "failed": UnifiedStatus.FAILED,
}


UNIFIED_TO_BMAD: Dict[UnifiedStatus, str] = {
    UnifiedStatus.PENDING: "todo",
    UnifiedStatus.IN_PROGRESS: "in_progress",
    UnifiedStatus.REVIEW: "review",
    UnifiedStatus.BLOCKED: "blocked",
    UnifiedStatus.COMPLETED: "done",
    UnifiedStatus.FAILED: "failed",
}


UNIFIED_TO_NATIVE: Dict[UnifiedStatus, str] = {
    UnifiedStatus.PENDING: "backlog",
    UnifiedStatus.IN_PROGRESS: "in_progress",
    UnifiedStatus.REVIEW: "human_review",
    UnifiedStatus.BLOCKED: "blocked",
    UnifiedStatus.COMPLETED: "done",
    UnifiedStatus.FAILED: "failed",
}


def map_bmad_status(status: str) -> UnifiedStatus:
    """
    Map a BMAD status string to UnifiedStatus.
    
    Args:
        status: The BMAD status string (case-insensitive)
        
    Returns:
        The corresponding UnifiedStatus
        
    Raises:
        ValueError: If the status cannot be mapped
    """
    normalized = status.lower().strip().replace(" ", "_").replace("-", "_")
    
    if normalized in BMAD_STATUS_MAP:
        return BMAD_STATUS_MAP[normalized]
    
    for key, value in BMAD_STATUS_MAP.items():
        if key in normalized or normalized in key:
            return value
    
    raise ValueError(f"Cannot map BMAD status '{status}' to UnifiedStatus")


def map_native_status(status: str) -> UnifiedStatus:
    """
    Map a native Xaheen status string to UnifiedStatus.
    
    Args:
        status: The native status string (case-insensitive)
        
    Returns:
        The corresponding UnifiedStatus
        
    Raises:
        ValueError: If the status cannot be mapped
    """
    normalized = status.lower().strip().replace(" ", "_").replace("-", "_")
    
    if normalized in NATIVE_STATUS_MAP:
        return NATIVE_STATUS_MAP[normalized]
    
    for key, value in NATIVE_STATUS_MAP.items():
        if key in normalized or normalized in key:
            return value
    
    raise ValueError(f"Cannot map native status '{status}' to UnifiedStatus")


def unified_to_bmad(status: UnifiedStatus) -> str:
    """
    Convert UnifiedStatus to BMAD status string.
    
    Args:
        status: The UnifiedStatus enum value
        
    Returns:
        The BMAD status string
    """
    return UNIFIED_TO_BMAD[status]


def unified_to_native(status: UnifiedStatus) -> str:
    """
    Convert UnifiedStatus to native Xaheen status string.
    
    Args:
        status: The UnifiedStatus enum value
        
    Returns:
        The native status string
    """
    return UNIFIED_TO_NATIVE[status]


def is_status_equivalent(status1: str, status2: str) -> bool:
    """
    Check if two status strings are equivalent.
    
    Args:
        status1: First status string (from any framework)
        status2: Second status string (from any framework)
        
    Returns:
        True if both statuses map to the same UnifiedStatus
    """
    try:
        unified1 = map_bmad_status(status1)
    except ValueError:
        try:
            unified1 = map_native_status(status1)
        except ValueError:
            return False
    
    try:
        unified2 = map_bmad_status(status2)
    except ValueError:
        try:
            unified2 = map_native_status(status2)
        except ValueError:
            return False
    
    return unified1 == unified2
