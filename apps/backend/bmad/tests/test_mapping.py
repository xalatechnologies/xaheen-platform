"""
Tests for status mapping utilities.
"""

import pytest
from bmad.models.status import UnifiedStatus
from bmad.mapping import (
    map_bmad_status,
    map_native_status,
    unified_to_bmad,
    unified_to_native,
    is_status_equivalent,
)


class TestBMADStatusMapping:
    """Tests for BMAD status mapping."""
    
    def test_map_todo(self) -> None:
        """Test mapping 'todo' status."""
        assert map_bmad_status("todo") == UnifiedStatus.PENDING
        assert map_bmad_status("TODO") == UnifiedStatus.PENDING
    
    def test_map_in_progress(self) -> None:
        """Test mapping 'in_progress' status."""
        assert map_bmad_status("in_progress") == UnifiedStatus.IN_PROGRESS
        assert map_bmad_status("active") == UnifiedStatus.IN_PROGRESS
        assert map_bmad_status("coding") == UnifiedStatus.IN_PROGRESS
    
    def test_map_review(self) -> None:
        """Test mapping review statuses."""
        assert map_bmad_status("review") == UnifiedStatus.REVIEW
        assert map_bmad_status("in_review") == UnifiedStatus.REVIEW
        assert map_bmad_status("qa") == UnifiedStatus.REVIEW
    
    def test_map_blocked(self) -> None:
        """Test mapping blocked statuses."""
        assert map_bmad_status("blocked") == UnifiedStatus.BLOCKED
        assert map_bmad_status("on_hold") == UnifiedStatus.BLOCKED
    
    def test_map_done(self) -> None:
        """Test mapping done statuses."""
        assert map_bmad_status("done") == UnifiedStatus.COMPLETED
        assert map_bmad_status("completed") == UnifiedStatus.COMPLETED
        assert map_bmad_status("merged") == UnifiedStatus.COMPLETED
    
    def test_map_failed(self) -> None:
        """Test mapping failed statuses."""
        assert map_bmad_status("failed") == UnifiedStatus.FAILED
        assert map_bmad_status("rejected") == UnifiedStatus.FAILED
    
    def test_map_invalid_raises(self) -> None:
        """Test that invalid status raises ValueError."""
        with pytest.raises(ValueError):
            map_bmad_status("invalid_status_xyz")


class TestNativeStatusMapping:
    """Tests for native Auto-Claude status mapping."""
    
    def test_map_backlog(self) -> None:
        """Test mapping 'backlog' status."""
        assert map_native_status("backlog") == UnifiedStatus.PENDING
        assert map_native_status("pending") == UnifiedStatus.PENDING
    
    def test_map_in_progress(self) -> None:
        """Test mapping 'in_progress' status."""
        assert map_native_status("in_progress") == UnifiedStatus.IN_PROGRESS
        assert map_native_status("planning") == UnifiedStatus.IN_PROGRESS
        assert map_native_status("coding") == UnifiedStatus.IN_PROGRESS
    
    def test_map_review(self) -> None:
        """Test mapping review statuses."""
        assert map_native_status("ai_review") == UnifiedStatus.REVIEW
        assert map_native_status("human_review") == UnifiedStatus.REVIEW
    
    def test_map_done(self) -> None:
        """Test mapping done statuses."""
        assert map_native_status("done") == UnifiedStatus.COMPLETED
        assert map_native_status("completed") == UnifiedStatus.COMPLETED


class TestUnifiedToFramework:
    """Tests for converting UnifiedStatus to framework statuses."""
    
    def test_unified_to_bmad(self) -> None:
        """Test converting UnifiedStatus to BMAD."""
        assert unified_to_bmad(UnifiedStatus.PENDING) == "todo"
        assert unified_to_bmad(UnifiedStatus.IN_PROGRESS) == "in_progress"
        assert unified_to_bmad(UnifiedStatus.REVIEW) == "review"
        assert unified_to_bmad(UnifiedStatus.COMPLETED) == "done"
        assert unified_to_bmad(UnifiedStatus.FAILED) == "failed"
    
    def test_unified_to_native(self) -> None:
        """Test converting UnifiedStatus to native."""
        assert unified_to_native(UnifiedStatus.PENDING) == "backlog"
        assert unified_to_native(UnifiedStatus.IN_PROGRESS) == "in_progress"
        assert unified_to_native(UnifiedStatus.REVIEW) == "human_review"
        assert unified_to_native(UnifiedStatus.COMPLETED) == "done"


class TestStatusEquivalence:
    """Tests for status equivalence checking."""
    
    def test_same_framework_equivalent(self) -> None:
        """Test equivalence within same framework."""
        assert is_status_equivalent("todo", "backlog")
        assert is_status_equivalent("done", "completed")
    
    def test_cross_framework_equivalent(self) -> None:
        """Test equivalence across frameworks."""
        assert is_status_equivalent("todo", "pending")
        assert is_status_equivalent("in_progress", "coding")
        assert is_status_equivalent("review", "human_review")
    
    def test_not_equivalent(self) -> None:
        """Test non-equivalent statuses."""
        assert not is_status_equivalent("todo", "done")
        assert not is_status_equivalent("in_progress", "completed")
    
    def test_invalid_status_not_equivalent(self) -> None:
        """Test that invalid statuses return False."""
        assert not is_status_equivalent("invalid", "todo")
        assert not is_status_equivalent("done", "invalid")
