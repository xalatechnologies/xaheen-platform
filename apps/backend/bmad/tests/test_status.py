"""
Tests for UnifiedStatus enum.
"""

import pytest
from bmad.models.status import UnifiedStatus


class TestUnifiedStatus:
    """Tests for the UnifiedStatus enum."""
    
    def test_status_values(self) -> None:
        """Test that all expected status values exist."""
        assert UnifiedStatus.PENDING.value == "pending"
        assert UnifiedStatus.IN_PROGRESS.value == "in_progress"
        assert UnifiedStatus.REVIEW.value == "review"
        assert UnifiedStatus.BLOCKED.value == "blocked"
        assert UnifiedStatus.COMPLETED.value == "completed"
        assert UnifiedStatus.FAILED.value == "failed"
    
    def test_active_statuses(self) -> None:
        """Test active_statuses class method."""
        active = UnifiedStatus.active_statuses()
        assert UnifiedStatus.IN_PROGRESS in active
        assert UnifiedStatus.REVIEW in active
        assert UnifiedStatus.PENDING not in active
        assert UnifiedStatus.COMPLETED not in active
    
    def test_terminal_statuses(self) -> None:
        """Test terminal_statuses class method."""
        terminal = UnifiedStatus.terminal_statuses()
        assert UnifiedStatus.COMPLETED in terminal
        assert UnifiedStatus.FAILED in terminal
        assert UnifiedStatus.IN_PROGRESS not in terminal
    
    def test_actionable_statuses(self) -> None:
        """Test actionable_statuses class method."""
        actionable = UnifiedStatus.actionable_statuses()
        assert UnifiedStatus.PENDING in actionable
        assert UnifiedStatus.BLOCKED in actionable
        assert UnifiedStatus.FAILED in actionable
        assert UnifiedStatus.COMPLETED not in actionable
    
    def test_is_active(self) -> None:
        """Test is_active instance method."""
        assert UnifiedStatus.IN_PROGRESS.is_active()
        assert UnifiedStatus.REVIEW.is_active()
        assert not UnifiedStatus.PENDING.is_active()
        assert not UnifiedStatus.COMPLETED.is_active()
    
    def test_is_terminal(self) -> None:
        """Test is_terminal instance method."""
        assert UnifiedStatus.COMPLETED.is_terminal()
        assert UnifiedStatus.FAILED.is_terminal()
        assert not UnifiedStatus.IN_PROGRESS.is_terminal()
    
    def test_is_actionable(self) -> None:
        """Test is_actionable instance method."""
        assert UnifiedStatus.PENDING.is_actionable()
        assert UnifiedStatus.BLOCKED.is_actionable()
        assert not UnifiedStatus.IN_PROGRESS.is_actionable()
    
    def test_can_transition_from_pending(self) -> None:
        """Test valid transitions from PENDING."""
        assert UnifiedStatus.PENDING.can_transition_to(UnifiedStatus.IN_PROGRESS)
        assert UnifiedStatus.PENDING.can_transition_to(UnifiedStatus.BLOCKED)
        assert not UnifiedStatus.PENDING.can_transition_to(UnifiedStatus.COMPLETED)
        assert not UnifiedStatus.PENDING.can_transition_to(UnifiedStatus.REVIEW)
    
    def test_can_transition_from_in_progress(self) -> None:
        """Test valid transitions from IN_PROGRESS."""
        assert UnifiedStatus.IN_PROGRESS.can_transition_to(UnifiedStatus.REVIEW)
        assert UnifiedStatus.IN_PROGRESS.can_transition_to(UnifiedStatus.BLOCKED)
        assert UnifiedStatus.IN_PROGRESS.can_transition_to(UnifiedStatus.FAILED)
        assert not UnifiedStatus.IN_PROGRESS.can_transition_to(UnifiedStatus.COMPLETED)
    
    def test_can_transition_from_review(self) -> None:
        """Test valid transitions from REVIEW."""
        assert UnifiedStatus.REVIEW.can_transition_to(UnifiedStatus.COMPLETED)
        assert UnifiedStatus.REVIEW.can_transition_to(UnifiedStatus.FAILED)
        assert UnifiedStatus.REVIEW.can_transition_to(UnifiedStatus.IN_PROGRESS)
        assert not UnifiedStatus.REVIEW.can_transition_to(UnifiedStatus.PENDING)
    
    def test_can_transition_from_completed(self) -> None:
        """Test that COMPLETED is terminal (no transitions)."""
        assert not UnifiedStatus.COMPLETED.can_transition_to(UnifiedStatus.PENDING)
        assert not UnifiedStatus.COMPLETED.can_transition_to(UnifiedStatus.IN_PROGRESS)
        assert not UnifiedStatus.COMPLETED.can_transition_to(UnifiedStatus.FAILED)
    
    def test_can_transition_from_failed(self) -> None:
        """Test valid transitions from FAILED (retry)."""
        assert UnifiedStatus.FAILED.can_transition_to(UnifiedStatus.PENDING)
        assert UnifiedStatus.FAILED.can_transition_to(UnifiedStatus.IN_PROGRESS)
        assert not UnifiedStatus.FAILED.can_transition_to(UnifiedStatus.COMPLETED)
