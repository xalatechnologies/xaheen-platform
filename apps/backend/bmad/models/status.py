"""
Unified Status Enum

Provides a unified status model that maps across different frameworks
(BMAD, native Xaheen, Spec-Kit, etc.).
"""

from enum import Enum
from typing import List


class UnifiedStatus(Enum):
    """
    Unified status enum representing the state of tasks, checkpoints, and work units.
    
    This enum provides a common language across different development frameworks:
    - BMAD-METHOD
    - Native Xaheen
    - GitHub Spec-Kit
    - Anthropic Agent Harness
    
    Status Flow:
        PENDING -> IN_PROGRESS -> REVIEW -> COMPLETED
                       |            |
                       v            v
                    BLOCKED      FAILED
    """
    
    PENDING = "pending"
    """Initial state - work has not started yet."""
    
    IN_PROGRESS = "in_progress"
    """Work is actively being performed."""
    
    REVIEW = "review"
    """Work is complete and awaiting review (human or AI)."""
    
    BLOCKED = "blocked"
    """Work is blocked by external dependencies or issues."""
    
    COMPLETED = "completed"
    """Work has been completed and approved."""
    
    FAILED = "failed"
    """Work has failed and needs attention."""
    
    @classmethod
    def active_statuses(cls) -> List["UnifiedStatus"]:
        """Return statuses that indicate active work."""
        return [cls.IN_PROGRESS, cls.REVIEW]
    
    @classmethod
    def terminal_statuses(cls) -> List["UnifiedStatus"]:
        """Return statuses that indicate work is finished (successfully or not)."""
        return [cls.COMPLETED, cls.FAILED]
    
    @classmethod
    def actionable_statuses(cls) -> List["UnifiedStatus"]:
        """Return statuses that require action."""
        return [cls.PENDING, cls.BLOCKED, cls.FAILED]
    
    def is_active(self) -> bool:
        """Check if this status indicates active work."""
        return self in self.active_statuses()
    
    def is_terminal(self) -> bool:
        """Check if this status indicates finished work."""
        return self in self.terminal_statuses()
    
    def is_actionable(self) -> bool:
        """Check if this status requires action."""
        return self in self.actionable_statuses()
    
    def can_transition_to(self, target: "UnifiedStatus") -> bool:
        """
        Check if a transition to the target status is valid.
        
        Valid transitions:
        - PENDING -> IN_PROGRESS, BLOCKED
        - IN_PROGRESS -> REVIEW, BLOCKED, FAILED
        - REVIEW -> COMPLETED, FAILED, IN_PROGRESS (rejection)
        - BLOCKED -> PENDING, IN_PROGRESS
        - COMPLETED -> (none, terminal)
        - FAILED -> PENDING, IN_PROGRESS (retry)
        """
        valid_transitions = {
            UnifiedStatus.PENDING: [UnifiedStatus.IN_PROGRESS, UnifiedStatus.BLOCKED],
            UnifiedStatus.IN_PROGRESS: [UnifiedStatus.REVIEW, UnifiedStatus.BLOCKED, UnifiedStatus.FAILED],
            UnifiedStatus.REVIEW: [UnifiedStatus.COMPLETED, UnifiedStatus.FAILED, UnifiedStatus.IN_PROGRESS],
            UnifiedStatus.BLOCKED: [UnifiedStatus.PENDING, UnifiedStatus.IN_PROGRESS],
            UnifiedStatus.COMPLETED: [],
            UnifiedStatus.FAILED: [UnifiedStatus.PENDING, UnifiedStatus.IN_PROGRESS],
        }
        return target in valid_transitions.get(self, [])
