"""
Tests for framework adapters.
"""

import pytest
from bmad.adapters.factory import (
    register_adapter,
    unregister_adapter,
    get_adapter,
    list_adapters,
    clear_adapters,
)
from bmad.adapters.native import NativeAdapter
from bmad.adapters.bmad_adapter import BMADAdapter
from bmad.models.status import UnifiedStatus


class TestAdapterFactory:
    """Tests for the adapter factory."""
    
    def setup_method(self) -> None:
        """Clear adapters before each test."""
        clear_adapters()
    
    def teardown_method(self) -> None:
        """Clear adapters after each test."""
        clear_adapters()
    
    def test_register_adapter(self) -> None:
        """Test registering an adapter."""
        register_adapter("native", NativeAdapter)
        assert "native" in list_adapters()
    
    def test_register_duplicate_raises(self) -> None:
        """Test that registering duplicate adapter raises."""
        register_adapter("native", NativeAdapter)
        with pytest.raises(ValueError, match="already registered"):
            register_adapter("native", NativeAdapter)
    
    def test_get_adapter(self) -> None:
        """Test getting an adapter instance."""
        register_adapter("native", NativeAdapter)
        adapter = get_adapter("native")
        assert adapter is not None
        assert adapter.name == "native"
    
    def test_get_nonexistent_adapter(self) -> None:
        """Test getting a non-existent adapter returns None."""
        adapter = get_adapter("nonexistent")
        assert adapter is None
    
    def test_unregister_adapter(self) -> None:
        """Test unregistering an adapter."""
        register_adapter("native", NativeAdapter)
        assert unregister_adapter("native") is True
        assert "native" not in list_adapters()
    
    def test_unregister_nonexistent(self) -> None:
        """Test unregistering non-existent adapter returns False."""
        assert unregister_adapter("nonexistent") is False
    
    def test_list_adapters(self) -> None:
        """Test listing adapters."""
        register_adapter("native", NativeAdapter)
        register_adapter("bmad", BMADAdapter)
        adapters = list_adapters()
        assert "native" in adapters
        assert "bmad" in adapters


class TestNativeAdapter:
    """Tests for the NativeAdapter."""
    
    def setup_method(self) -> None:
        """Create adapter instance."""
        self.adapter = NativeAdapter()
    
    def test_adapter_name(self) -> None:
        """Test adapter name."""
        assert self.adapter.name == "native"
    
    def test_adapter_version(self) -> None:
        """Test adapter version."""
        assert self.adapter.version == "1.0.0"
    
    def test_to_unified_status(self) -> None:
        """Test converting native status to unified."""
        assert self.adapter.to_unified_status("backlog") == UnifiedStatus.PENDING
        assert self.adapter.to_unified_status("in_progress") == UnifiedStatus.IN_PROGRESS
        assert self.adapter.to_unified_status("human_review") == UnifiedStatus.REVIEW
        assert self.adapter.to_unified_status("done") == UnifiedStatus.COMPLETED
    
    def test_from_unified_status(self) -> None:
        """Test converting unified status to native."""
        assert self.adapter.from_unified_status(UnifiedStatus.PENDING) == "backlog"
        assert self.adapter.from_unified_status(UnifiedStatus.IN_PROGRESS) == "in_progress"
        assert self.adapter.from_unified_status(UnifiedStatus.REVIEW) == "human_review"
        assert self.adapter.from_unified_status(UnifiedStatus.COMPLETED) == "done"
    
    def test_create_task(self) -> None:
        """Test creating a task from native data."""
        data = {
            "id": "subtask-1",
            "title": "Implement feature",
            "description": "Add the new feature",
            "status": "in_progress",
            "files": ["feature.py"],
            "priority": 5,
        }
        task = self.adapter.create_task(data)
        assert task.id == "subtask-1"
        assert task.name == "Implement feature"
        assert task.status == UnifiedStatus.IN_PROGRESS
        assert task.priority == 5
    
    def test_export_task(self) -> None:
        """Test exporting a task to native format."""
        from bmad.models.task import Task
        task = Task(
            id="task-1",
            name="Test Task",
            description="A test",
            status=UnifiedStatus.REVIEW,
            priority=3,
        )
        data = self.adapter.export_task(task)
        assert data["id"] == "task-1"
        assert data["title"] == "Test Task"
        assert data["status"] == "human_review"
    
    def test_parse_implementation_plan(self) -> None:
        """Test parsing implementation plan."""
        plan_data = {
            "spec_id": "spec-001",
            "feature_title": "New Feature",
            "status": "in_progress",
            "phases": [
                {
                    "id": "phase-1",
                    "name": "Setup",
                    "subtasks": [
                        {"id": "task-1", "title": "Init", "status": "completed"},
                        {"id": "task-2", "title": "Config", "status": "pending"},
                    ],
                },
            ],
        }
        result = self.adapter.parse_implementation_plan(plan_data)
        assert result["id"] == "spec-001"
        assert result["name"] == "New Feature"
        assert len(result["work_units"]) == 1
        assert len(result["work_units"][0]["tasks"]) == 2


class TestBMADAdapter:
    """Tests for the BMADAdapter."""
    
    def setup_method(self) -> None:
        """Create adapter instance."""
        self.adapter = BMADAdapter()
    
    def test_adapter_name(self) -> None:
        """Test adapter name."""
        assert self.adapter.name == "bmad"
    
    def test_adapter_version(self) -> None:
        """Test adapter version."""
        assert self.adapter.version == "1.0.0"
    
    def test_to_unified_status(self) -> None:
        """Test converting BMAD status to unified."""
        assert self.adapter.to_unified_status("todo") == UnifiedStatus.PENDING
        assert self.adapter.to_unified_status("in_progress") == UnifiedStatus.IN_PROGRESS
        assert self.adapter.to_unified_status("review") == UnifiedStatus.REVIEW
        assert self.adapter.to_unified_status("done") == UnifiedStatus.COMPLETED
    
    def test_from_unified_status(self) -> None:
        """Test converting unified status to BMAD."""
        assert self.adapter.from_unified_status(UnifiedStatus.PENDING) == "todo"
        assert self.adapter.from_unified_status(UnifiedStatus.IN_PROGRESS) == "in_progress"
        assert self.adapter.from_unified_status(UnifiedStatus.REVIEW) == "review"
        assert self.adapter.from_unified_status(UnifiedStatus.COMPLETED) == "done"
    
    def test_create_task_from_story(self) -> None:
        """Test creating a task from BMAD story data."""
        data = {
            "id": "STORY-001",
            "title": "User login",
            "description": "As a user, I want to log in",
            "status": "in_progress",
            "story_points": 5,
            "acceptance_criteria": ["Can log in", "Can log out"],
        }
        task = self.adapter.create_task(data)
        assert task.id == "STORY-001"
        assert task.name == "User login"
        assert task.status == UnifiedStatus.IN_PROGRESS
        assert task.metadata["story_points"] == 5
    
    def test_determine_track_quick(self) -> None:
        """Test track determination for small projects."""
        assert self.adapter.determine_track(5) == "quick"
        assert self.adapter.determine_track(15) == "quick"
    
    def test_determine_track_bmad(self) -> None:
        """Test track determination for medium projects."""
        assert self.adapter.determine_track(20) == "bmad"
        assert self.adapter.determine_track(50) == "bmad"
    
    def test_determine_track_enterprise(self) -> None:
        """Test track determination for large projects."""
        assert self.adapter.determine_track(51) == "enterprise"
        assert self.adapter.determine_track(100) == "enterprise"
    
    def test_get_required_artifacts(self) -> None:
        """Test getting required artifacts for tracks."""
        quick_artifacts = self.adapter.get_required_artifacts("quick")
        assert "tech_spec" in quick_artifacts
        
        bmad_artifacts = self.adapter.get_required_artifacts("bmad")
        assert "prd" in bmad_artifacts
        assert "architecture" in bmad_artifacts
        
        enterprise_artifacts = self.adapter.get_required_artifacts("enterprise")
        assert "security_spec" in enterprise_artifacts
        assert "test_strategy" in enterprise_artifacts
