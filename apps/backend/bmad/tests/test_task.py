"""
Tests for Task model.
"""

import pytest
from datetime import datetime
from bmad.models.task import Task
from bmad.models.status import UnifiedStatus


class TestTask:
    """Tests for the Task dataclass."""
    
    def test_task_creation(self) -> None:
        """Test basic task creation."""
        task = Task(id="task-1", name="Test Task")
        assert task.id == "task-1"
        assert task.name == "Test Task"
        assert task.status == UnifiedStatus.PENDING
        assert task.priority == 0
        assert task.dependencies == []
    
    def test_task_with_all_fields(self) -> None:
        """Test task creation with all fields."""
        task = Task(
            id="task-2",
            name="Full Task",
            description="A complete task",
            status=UnifiedStatus.IN_PROGRESS,
            priority=5,
            dependencies=["task-1"],
            assignee="agent-1",
            estimated_hours=4.0,
            tags=["backend", "api"],
            parallel=True,
        )
        assert task.description == "A complete task"
        assert task.status == UnifiedStatus.IN_PROGRESS
        assert task.priority == 5
        assert task.dependencies == ["task-1"]
        assert task.assignee == "agent-1"
        assert task.parallel is True
    
    def test_task_validation_empty_id(self) -> None:
        """Test that empty ID raises ValueError."""
        with pytest.raises(ValueError, match="Task ID cannot be empty"):
            Task(id="", name="Test")
    
    def test_task_validation_empty_name(self) -> None:
        """Test that empty name raises ValueError."""
        with pytest.raises(ValueError, match="Task name cannot be empty"):
            Task(id="task-1", name="")
    
    def test_can_start_no_dependencies(self) -> None:
        """Test can_start with no dependencies."""
        task = Task(id="task-1", name="Test")
        assert task.can_start([])
        assert task.can_start(["other-task"])
    
    def test_can_start_with_dependencies(self) -> None:
        """Test can_start with dependencies."""
        task = Task(id="task-2", name="Test", dependencies=["task-1"])
        assert not task.can_start([])
        assert not task.can_start(["other-task"])
        assert task.can_start(["task-1"])
        assert task.can_start(["task-1", "task-3"])
    
    def test_can_start_multiple_dependencies(self) -> None:
        """Test can_start with multiple dependencies."""
        task = Task(id="task-3", name="Test", dependencies=["task-1", "task-2"])
        assert not task.can_start(["task-1"])
        assert not task.can_start(["task-2"])
        assert task.can_start(["task-1", "task-2"])
    
    def test_mark_in_progress(self) -> None:
        """Test marking task as in progress."""
        task = Task(id="task-1", name="Test")
        task.mark_in_progress()
        assert task.status == UnifiedStatus.IN_PROGRESS
    
    def test_mark_in_progress_invalid_transition(self) -> None:
        """Test invalid transition to in_progress."""
        task = Task(id="task-1", name="Test", status=UnifiedStatus.COMPLETED)
        with pytest.raises(ValueError):
            task.mark_in_progress()
    
    def test_submit_for_review(self) -> None:
        """Test submitting task for review."""
        task = Task(id="task-1", name="Test", status=UnifiedStatus.IN_PROGRESS)
        task.submit_for_review()
        assert task.status == UnifiedStatus.REVIEW
    
    def test_submit_for_review_invalid(self) -> None:
        """Test invalid submit for review."""
        task = Task(id="task-1", name="Test")
        with pytest.raises(ValueError):
            task.submit_for_review()
    
    def test_mark_completed(self) -> None:
        """Test marking task as completed."""
        task = Task(id="task-1", name="Test", status=UnifiedStatus.REVIEW)
        task.mark_completed()
        assert task.status == UnifiedStatus.COMPLETED
        assert task.completed_at is not None
    
    def test_mark_failed(self) -> None:
        """Test marking task as failed."""
        task = Task(id="task-1", name="Test", status=UnifiedStatus.IN_PROGRESS)
        task.mark_failed("Test failure")
        assert task.status == UnifiedStatus.FAILED
        assert task.metadata["failure_reason"] == "Test failure"
    
    def test_to_dict(self) -> None:
        """Test converting task to dictionary."""
        task = Task(id="task-1", name="Test", priority=3)
        data = task.to_dict()
        assert data["id"] == "task-1"
        assert data["name"] == "Test"
        assert data["status"] == "pending"
        assert data["priority"] == 3
    
    def test_from_dict(self) -> None:
        """Test creating task from dictionary."""
        data = {
            "id": "task-1",
            "name": "Test Task",
            "description": "A test",
            "status": "in_progress",
            "priority": 5,
        }
        task = Task.from_dict(data)
        assert task.id == "task-1"
        assert task.name == "Test Task"
        assert task.status == UnifiedStatus.IN_PROGRESS
        assert task.priority == 5
    
    def test_roundtrip_dict(self) -> None:
        """Test that to_dict and from_dict are reversible."""
        original = Task(
            id="task-1",
            name="Test",
            description="Description",
            status=UnifiedStatus.REVIEW,
            priority=10,
            tags=["tag1", "tag2"],
        )
        data = original.to_dict()
        restored = Task.from_dict(data)
        assert restored.id == original.id
        assert restored.name == original.name
        assert restored.status == original.status
        assert restored.priority == original.priority
