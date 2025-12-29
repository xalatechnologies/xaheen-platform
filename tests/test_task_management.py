#!/usr/bin/env python3
"""
Comprehensive Tasks Management Test Suite
==========================================

Tests the complete task lifecycle in XAHEEN including:
- Task CRUD operations
- Implementation plan management
- Status transitions and workflows
- Phase and subtask handling
- Progress tracking
- Follow-up task support
- Task logging and streaming

This test suite covers module 4 (Tasks Management) from the comprehensive
XAHEEN platform test specification.
"""

import json
import pytest
import tempfile
from pathlib import Path
from datetime import datetime
from unittest.mock import patch, MagicMock

import sys
sys.path.insert(0, str(Path(__file__).parent.parent / "apps" / "backend"))

from implementation_plan.plan import ImplementationPlan
from implementation_plan.phase import Phase
from implementation_plan.subtask import Subtask
from implementation_plan.enums import PhaseType, SubtaskStatus, WorkflowType
from task_logger.logger import TaskLogger
from task_logger.models import LogEntry, LogEntryType, LogPhase


# =============================================================================
# FIXTURES
# =============================================================================

@pytest.fixture
def temp_spec_dir():
    """Create a temporary spec directory for testing."""
    with tempfile.TemporaryDirectory() as tmpdir:
        spec_dir = Path(tmpdir) / "test-spec"
        spec_dir.mkdir(parents=True)
        yield spec_dir


@pytest.fixture
def sample_subtasks():
    """Create sample subtasks for testing."""
    return [
        Subtask(id="subtask-1", description="Setup database schema", status=SubtaskStatus.PENDING),
        Subtask(id="subtask-2", description="Implement API endpoints", status=SubtaskStatus.PENDING),
        Subtask(id="subtask-3", description="Add unit tests", status=SubtaskStatus.PENDING),
    ]


@pytest.fixture
def sample_phase(sample_subtasks):
    """Create a sample phase with subtasks."""
    return Phase(
        phase=1,
        name="Core Implementation",
        type=PhaseType.IMPLEMENTATION,
        subtasks=sample_subtasks,
        depends_on=[],
        parallel_safe=False,
    )


@pytest.fixture
def sample_plan(sample_phase):
    """Create a sample implementation plan."""
    return ImplementationPlan(
        feature="User Authentication Feature",
        workflow_type=WorkflowType.FEATURE,
        services_involved=["auth-service", "user-service"],
        phases=[sample_phase],
        final_acceptance=["All tests pass", "Code review approved"],
    )


@pytest.fixture
def multi_phase_plan():
    """Create a plan with multiple phases and dependencies."""
    phase1 = Phase(
        phase=1,
        name="Database Setup",
        type=PhaseType.IMPLEMENTATION,
        subtasks=[
            Subtask(id="db-1", description="Create migrations", status=SubtaskStatus.COMPLETED),
            Subtask(id="db-2", description="Add seed data", status=SubtaskStatus.COMPLETED),
        ],
        depends_on=[],
    )
    phase2 = Phase(
        phase=2,
        name="API Implementation",
        type=PhaseType.IMPLEMENTATION,
        subtasks=[
            Subtask(id="api-1", description="Create endpoints", status=SubtaskStatus.IN_PROGRESS),
            Subtask(id="api-2", description="Add validation", status=SubtaskStatus.PENDING),
        ],
        depends_on=[1],
    )
    phase3 = Phase(
        phase=3,
        name="Testing",
        type=PhaseType.TESTING,
        subtasks=[
            Subtask(id="test-1", description="Unit tests", status=SubtaskStatus.PENDING),
            Subtask(id="test-2", description="Integration tests", status=SubtaskStatus.PENDING),
        ],
        depends_on=[2],
    )
    return ImplementationPlan(
        feature="Multi-Phase Feature",
        workflow_type=WorkflowType.FEATURE,
        phases=[phase1, phase2, phase3],
        final_acceptance=["All phases complete"],
    )


# =============================================================================
# TASK CRUD OPERATIONS
# =============================================================================

class TestTaskCRUD:
    """Test task creation, reading, updating, and deletion."""

    def test_create_implementation_plan(self, sample_plan):
        """TC-TASK-001: Create new implementation plan."""
        assert sample_plan.feature == "User Authentication Feature"
        assert sample_plan.workflow_type == WorkflowType.FEATURE
        assert len(sample_plan.phases) == 1
        assert len(sample_plan.final_acceptance) == 2

    def test_save_and_load_plan(self, sample_plan, temp_spec_dir):
        """TC-TASK-002: Save plan to disk and reload."""
        plan_path = temp_spec_dir / "implementation_plan.json"

        # Save
        sample_plan.save(plan_path)
        assert plan_path.exists()

        # Load
        loaded_plan = ImplementationPlan.load(plan_path)
        assert loaded_plan.feature == sample_plan.feature
        assert len(loaded_plan.phases) == len(sample_plan.phases)
        assert loaded_plan.created_at is not None
        assert loaded_plan.updated_at is not None

    def test_plan_to_dict_conversion(self, sample_plan):
        """TC-TASK-003: Convert plan to dictionary."""
        plan_dict = sample_plan.to_dict()

        assert "feature" in plan_dict
        assert "workflow_type" in plan_dict
        assert "phases" in plan_dict
        assert plan_dict["workflow_type"] == "feature"

    def test_plan_from_dict_creation(self):
        """TC-TASK-004: Create plan from dictionary."""
        data = {
            "feature": "Test Feature",
            "workflow_type": "bugfix",
            "services_involved": ["svc-1"],
            "phases": [
                {
                    "name": "Fix Phase",
                    "type": "implementation",
                    "subtasks": [
                        {"id": "fix-1", "description": "Apply fix", "status": "pending"}
                    ]
                }
            ],
            "final_acceptance": ["Bug is fixed"],
        }

        plan = ImplementationPlan.from_dict(data)

        assert plan.feature == "Test Feature"
        assert plan.workflow_type == WorkflowType.BUGFIX
        assert len(plan.phases) == 1
        assert plan.phases[0].subtasks[0].id == "fix-1"

    def test_plan_from_dict_with_unknown_workflow_type(self):
        """TC-TASK-005: Handle unknown workflow type gracefully."""
        data = {
            "feature": "Unknown Workflow",
            "workflow_type": "unknown_type",
            "phases": [],
        }

        plan = ImplementationPlan.from_dict(data)

        # Should default to FEATURE
        assert plan.workflow_type == WorkflowType.FEATURE

    def test_plan_with_title_field(self):
        """TC-TASK-006: Support 'title' field as alias for 'feature'."""
        data = {
            "title": "Task Title",
            "workflow_type": "feature",
            "phases": [],
        }

        plan = ImplementationPlan.from_dict(data)
        assert plan.feature == "Task Title"


# =============================================================================
# STATUS MANAGEMENT
# =============================================================================

class TestStatusManagement:
    """Test task status transitions and workflows."""

    def test_initial_status_backlog(self, sample_plan):
        """TC-TASK-010: New plans start in backlog status."""
        sample_plan.update_status_from_subtasks()

        assert sample_plan.status == "backlog"
        assert sample_plan.planStatus == "pending"

    def test_status_in_progress_when_subtask_starts(self, sample_plan):
        """TC-TASK-011: Status changes to in_progress when subtask starts."""
        sample_plan.phases[0].subtasks[0].status = SubtaskStatus.IN_PROGRESS
        sample_plan.update_status_from_subtasks()

        assert sample_plan.status == "in_progress"
        assert sample_plan.planStatus == "in_progress"

    def test_status_in_progress_with_completed_subtasks(self, sample_plan):
        """TC-TASK-012: Status stays in_progress with mixed completion."""
        sample_plan.phases[0].subtasks[0].status = SubtaskStatus.COMPLETED
        sample_plan.phases[0].subtasks[1].status = SubtaskStatus.IN_PROGRESS
        sample_plan.update_status_from_subtasks()

        assert sample_plan.status == "in_progress"

    def test_status_ai_review_when_all_completed(self, sample_plan):
        """TC-TASK-013: Status moves to ai_review when all subtasks complete."""
        for subtask in sample_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.COMPLETED
        sample_plan.update_status_from_subtasks()

        assert sample_plan.status == "ai_review"
        assert sample_plan.planStatus == "review"

    def test_status_human_review_after_qa_approval(self, sample_plan):
        """TC-TASK-014: Status moves to human_review after QA approval."""
        for subtask in sample_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.COMPLETED
        sample_plan.qa_signoff = {"status": "approved", "timestamp": datetime.now().isoformat()}
        sample_plan.update_status_from_subtasks()

        assert sample_plan.status == "human_review"
        assert sample_plan.planStatus == "review"

    def test_status_preserved_during_plan_approval_stage(self, sample_plan):
        """TC-TASK-015: Preserve human_review during plan approval."""
        # Set to plan approval state (all pending, but waiting for approval)
        sample_plan.status = "human_review"
        sample_plan.planStatus = "review"
        sample_plan.update_status_from_subtasks()

        # Should preserve the status (not reset to backlog)
        assert sample_plan.status == "human_review"
        assert sample_plan.planStatus == "review"

    def test_status_with_failed_subtasks(self, sample_plan):
        """TC-TASK-016: Failed subtasks keep status as in_progress."""
        sample_plan.phases[0].subtasks[0].status = SubtaskStatus.COMPLETED
        sample_plan.phases[0].subtasks[1].status = SubtaskStatus.FAILED
        sample_plan.update_status_from_subtasks()

        assert sample_plan.status == "in_progress"
        assert sample_plan.planStatus == "in_progress"

    def test_status_fields_in_dict(self, sample_plan):
        """TC-TASK-017: Status fields included in dict when set."""
        sample_plan.status = "in_progress"
        sample_plan.planStatus = "in_progress"

        plan_dict = sample_plan.to_dict()

        assert plan_dict.get("status") == "in_progress"
        assert plan_dict.get("planStatus") == "in_progress"


# =============================================================================
# PHASE AND SUBTASK HANDLING
# =============================================================================

class TestPhaseAndSubtaskHandling:
    """Test phase dependencies and subtask management."""

    def test_get_available_phases_no_deps(self, sample_plan):
        """TC-TASK-020: All phases without dependencies are available."""
        available = sample_plan.get_available_phases()

        assert len(available) == 1
        assert available[0].name == "Core Implementation"

    def test_get_available_phases_with_deps(self, multi_phase_plan):
        """TC-TASK-021: Only phases with satisfied deps are available."""
        available = multi_phase_plan.get_available_phases()

        # Phase 1 is complete, Phase 2 has work in progress
        assert len(available) == 1
        assert available[0].name == "API Implementation"

    def test_get_next_subtask(self, sample_plan):
        """TC-TASK-022: Get next pending subtask."""
        result = sample_plan.get_next_subtask()

        assert result is not None
        phase, subtask = result
        assert subtask.id == "subtask-1"

    def test_get_next_subtask_skips_completed(self, sample_plan):
        """TC-TASK-023: Skip completed subtasks when getting next."""
        sample_plan.phases[0].subtasks[0].status = SubtaskStatus.COMPLETED

        result = sample_plan.get_next_subtask()

        phase, subtask = result
        assert subtask.id == "subtask-2"

    def test_get_next_subtask_none_when_blocked(self, multi_phase_plan):
        """TC-TASK-024: Return None when all available phases complete."""
        # Complete all subtasks in Phase 2 (which blocks Phase 3)
        for subtask in multi_phase_plan.phases[1].subtasks:
            subtask.status = SubtaskStatus.COMPLETED

        result = multi_phase_plan.get_next_subtask()

        assert result is not None
        phase, subtask = result
        # Phase 3 should now be available
        assert phase.name == "Testing"

    def test_subtask_status_transitions(self):
        """TC-TASK-025: Test all valid subtask status values."""
        for status in SubtaskStatus:
            subtask = Subtask(id="test", description="Test", status=status)
            assert subtask.status == status


# =============================================================================
# PROGRESS TRACKING
# =============================================================================

class TestProgressTracking:
    """Test progress calculation and reporting."""

    def test_get_progress_empty_plan(self):
        """TC-TASK-030: Progress for empty plan."""
        plan = ImplementationPlan(feature="Empty", phases=[])
        progress = plan.get_progress()

        assert progress["total_phases"] == 0
        assert progress["total_subtasks"] == 0
        assert progress["percent_complete"] == 0

    def test_get_progress_no_completion(self, sample_plan):
        """TC-TASK-031: Progress with no completed subtasks."""
        progress = sample_plan.get_progress()

        assert progress["total_subtasks"] == 3
        assert progress["completed_subtasks"] == 0
        assert progress["percent_complete"] == 0
        assert progress["is_complete"] is False

    def test_get_progress_partial_completion(self, sample_plan):
        """TC-TASK-032: Progress with partial completion."""
        sample_plan.phases[0].subtasks[0].status = SubtaskStatus.COMPLETED
        progress = sample_plan.get_progress()

        assert progress["completed_subtasks"] == 1
        assert progress["percent_complete"] == pytest.approx(33.3, rel=0.1)
        assert progress["is_complete"] is False

    def test_get_progress_full_completion(self, sample_plan):
        """TC-TASK-033: Progress with all subtasks complete."""
        for subtask in sample_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.COMPLETED
        progress = sample_plan.get_progress()

        assert progress["completed_subtasks"] == 3
        assert progress["percent_complete"] == 100.0
        assert progress["is_complete"] is True

    def test_get_progress_with_failures(self, sample_plan):
        """TC-TASK-034: Progress tracking with failed subtasks."""
        sample_plan.phases[0].subtasks[0].status = SubtaskStatus.COMPLETED
        sample_plan.phases[0].subtasks[1].status = SubtaskStatus.FAILED

        progress = sample_plan.get_progress()

        assert progress["completed_subtasks"] == 1
        assert progress["failed_subtasks"] == 1
        assert progress["is_complete"] is False

    def test_get_status_summary(self, sample_plan):
        """TC-TASK-035: Human-readable status summary."""
        summary = sample_plan.get_status_summary()

        assert "User Authentication Feature" in summary
        assert "0/3 subtasks" in summary
        assert "0%" in summary

    def test_get_status_summary_complete(self, sample_plan):
        """TC-TASK-036: Status summary for completed plan."""
        for subtask in sample_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.COMPLETED

        summary = sample_plan.get_status_summary()

        assert "COMPLETE" in summary
        assert "Ready for final acceptance testing" in summary


# =============================================================================
# FOLLOW-UP TASK SUPPORT
# =============================================================================

class TestFollowUpTasks:
    """Test follow-up task functionality for extending builds."""

    def test_add_followup_phase_to_empty(self):
        """TC-TASK-040: Add follow-up to empty plan."""
        plan = ImplementationPlan(feature="Empty Plan", phases=[])
        new_subtasks = [
            Subtask(id="followup-1", description="Initial work")
        ]

        new_phase = plan.add_followup_phase("Initial Phase", new_subtasks)

        assert new_phase.phase == 1
        assert len(new_phase.depends_on) == 0
        assert len(plan.phases) == 1

    def test_add_followup_phase_to_existing(self, sample_plan):
        """TC-TASK-041: Add follow-up phase after existing phases."""
        new_subtasks = [
            Subtask(id="followup-1", description="Add error handling")
        ]

        new_phase = sample_plan.add_followup_phase("Follow-Up: Error Handling", new_subtasks)

        assert new_phase.phase == 2
        assert new_phase.depends_on == [1]
        assert len(sample_plan.phases) == 2

    def test_followup_clears_qa_signoff(self, sample_plan):
        """TC-TASK-042: Follow-up clears QA signoff."""
        sample_plan.qa_signoff = {"status": "approved"}
        new_subtasks = [Subtask(id="followup-1", description="Fix")]

        sample_plan.add_followup_phase("Fix Phase", new_subtasks)

        assert sample_plan.qa_signoff is None

    def test_followup_sets_status_in_progress(self, sample_plan):
        """TC-TASK-043: Follow-up sets status to in_progress."""
        sample_plan.status = "done"
        sample_plan.planStatus = "completed"
        new_subtasks = [Subtask(id="followup-1", description="More work")]

        sample_plan.add_followup_phase("More Work", new_subtasks)

        assert sample_plan.status == "in_progress"
        assert sample_plan.planStatus == "in_progress"

    def test_reset_for_followup_from_completed(self, sample_plan):
        """TC-TASK-044: Reset completed plan for follow-up work."""
        for subtask in sample_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.COMPLETED
        sample_plan.status = "done"
        sample_plan.planStatus = "completed"
        sample_plan.qa_signoff = {"status": "approved"}

        result = sample_plan.reset_for_followup()

        assert result is True
        assert sample_plan.status == "in_progress"
        assert sample_plan.planStatus == "in_progress"
        assert sample_plan.qa_signoff is None

    def test_reset_for_followup_from_backlog(self, sample_plan):
        """TC-TASK-045: Reset returns False for non-completed plan."""
        result = sample_plan.reset_for_followup()

        assert result is False
        # Status should not have changed
        assert sample_plan.status is None

    def test_reset_clears_recovery_note(self, sample_plan):
        """TC-TASK-046: Reset clears recovery notes."""
        for subtask in sample_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.COMPLETED
        sample_plan.status = "done"
        sample_plan.recoveryNote = "Previous recovery"

        sample_plan.reset_for_followup()

        assert sample_plan.recoveryNote is None


# =============================================================================
# TASK LOGGER TESTS
# =============================================================================

class TestTaskLogger:
    """Test task logging and streaming functionality."""

    def test_logger_initialization(self, temp_spec_dir):
        """TC-TASK-050: Initialize task logger."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)

        assert logger.spec_dir == temp_spec_dir
        assert logger.current_phase is None
        assert logger.current_session is None

    def test_start_phase(self, temp_spec_dir):
        """TC-TASK-051: Start a logging phase."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)

        logger.start_phase(LogPhase.CODING, "Starting implementation")

        assert logger.current_phase == LogPhase.CODING
        phase_data = logger.get_phase_logs(LogPhase.CODING)
        assert phase_data["status"] == "active"

    def test_end_phase(self, temp_spec_dir):
        """TC-TASK-052: End a logging phase."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.end_phase(LogPhase.CODING, success=True)

        assert logger.current_phase is None
        phase_data = logger.get_phase_logs(LogPhase.CODING)
        assert phase_data["status"] == "completed"

    def test_end_phase_failure(self, temp_spec_dir):
        """TC-TASK-053: End phase with failure status."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.end_phase(LogPhase.CODING, success=False)

        phase_data = logger.get_phase_logs(LogPhase.CODING)
        assert phase_data["status"] == "failed"

    def test_log_message(self, temp_spec_dir):
        """TC-TASK-054: Log a text message."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.log("Test message", print_to_console=False)

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        assert any("Test message" in str(e.get("content", "")) for e in entries)

    def test_log_error(self, temp_spec_dir):
        """TC-TASK-055: Log an error message."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.log_error("Error occurred")

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        error_entries = [e for e in entries if e.get("type") == "error"]
        assert len(error_entries) > 0

    def test_log_success(self, temp_spec_dir):
        """TC-TASK-056: Log a success message."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.log_success("Operation successful")

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        success_entries = [e for e in entries if e.get("type") == "success"]
        assert len(success_entries) > 0

    def test_log_with_detail(self, temp_spec_dir):
        """TC-TASK-057: Log message with expandable detail."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.log_with_detail(
            "File contents",
            "def hello():\n    print('world')",
            print_to_console=False
        )

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        detail_entries = [e for e in entries if e.get("detail")]
        assert len(detail_entries) > 0

    def test_tool_start_and_end(self, temp_spec_dir):
        """TC-TASK-058: Log tool execution."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        logger.tool_start("Read", "/path/to/file.py", print_to_console=False)
        logger.tool_end("Read", success=True, result="200 lines", print_to_console=False)

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        tool_entries = [e for e in entries if e.get("tool_name") == "Read"]
        assert len(tool_entries) == 2

    def test_set_session(self, temp_spec_dir):
        """TC-TASK-059: Set session number for logs."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)

        logger.set_session(42)

        assert logger.current_session == 42

    def test_set_subtask(self, temp_spec_dir):
        """TC-TASK-060: Set current subtask for logs."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)

        logger.set_subtask("subtask-123")

        assert logger.current_subtask == "subtask-123"

    def test_auto_close_stale_phases(self, temp_spec_dir):
        """TC-TASK-061: Auto-close stale phases on recovery."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)

        # Start coding phase and leave it open
        logger.start_phase(LogPhase.CODING)

        # Start a new phase without closing previous
        logger.start_phase(LogPhase.QA_REVIEW)

        # Previous phase should be auto-closed
        coding_data = logger.get_phase_logs(LogPhase.CODING)
        assert coding_data["status"] == "completed"

    def test_clear_logs(self, temp_spec_dir):
        """TC-TASK-062: Clear all logs."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)
        logger.log("Test message", print_to_console=False)

        logger.clear()

        logs = logger.get_logs()
        assert len(logs.get("entries", [])) == 0

    def test_subphase_logging(self, temp_spec_dir):
        """TC-TASK-063: Log subphases within main phases."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.SPEC_CREATION)

        logger.start_subphase("PROJECT DISCOVERY", print_to_console=False)

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        subphase_entries = [e for e in entries if e.get("subphase") == "PROJECT DISCOVERY"]
        assert len(subphase_entries) > 0


# =============================================================================
# MULTI-PHASE WORKFLOW TESTS
# =============================================================================

class TestMultiPhaseWorkflow:
    """Test complex multi-phase workflow scenarios."""

    def test_sequential_phase_completion(self, multi_phase_plan):
        """TC-TASK-070: Complete phases sequentially."""
        # Phase 1 already complete
        # Complete Phase 2
        for subtask in multi_phase_plan.phases[1].subtasks:
            subtask.status = SubtaskStatus.COMPLETED

        # Phase 3 should now be available
        available = multi_phase_plan.get_available_phases()
        assert any(p.name == "Testing" for p in available)

    def test_blocked_phase_detection(self, multi_phase_plan):
        """TC-TASK-071: Detect blocked phases due to dependencies."""
        # Reset Phase 1 to pending
        for subtask in multi_phase_plan.phases[0].subtasks:
            subtask.status = SubtaskStatus.PENDING

        available = multi_phase_plan.get_available_phases()

        # Only Phase 1 should be available
        assert len(available) == 1
        assert available[0].name == "Database Setup"

    def test_parallel_phase_support(self):
        """TC-TASK-072: Phases without dependencies can be parallel."""
        phase1 = Phase(phase=1, name="Phase 1", subtasks=[
            Subtask(id="p1-1", description="Task 1", status=SubtaskStatus.PENDING)
        ], depends_on=[])
        phase2 = Phase(phase=2, name="Phase 2", subtasks=[
            Subtask(id="p2-1", description="Task 2", status=SubtaskStatus.PENDING)
        ], depends_on=[])

        plan = ImplementationPlan(feature="Parallel", phases=[phase1, phase2])
        available = plan.get_available_phases()

        # Both phases should be available
        assert len(available) == 2


# =============================================================================
# EDGE CASES AND ERROR HANDLING
# =============================================================================

class TestEdgeCases:
    """Test edge cases and error handling."""

    def test_empty_phases_list(self):
        """TC-TASK-080: Handle empty phases list."""
        plan = ImplementationPlan(feature="No Phases", phases=[])

        assert plan.get_available_phases() == []
        assert plan.get_next_subtask() is None
        assert plan.get_progress()["is_complete"] is False

    def test_plan_with_no_subtasks(self):
        """TC-TASK-081: Handle phases with no subtasks."""
        empty_phase = Phase(phase=1, name="Empty", subtasks=[])
        plan = ImplementationPlan(feature="Empty Phase", phases=[empty_phase])

        progress = plan.get_progress()
        assert progress["total_subtasks"] == 0

    def test_save_creates_directory(self, temp_spec_dir):
        """TC-TASK-082: Save creates parent directories."""
        nested_path = temp_spec_dir / "nested" / "deep" / "plan.json"
        plan = ImplementationPlan(feature="Nested", phases=[])

        plan.save(nested_path)

        assert nested_path.exists()

    def test_load_nonexistent_file(self, temp_spec_dir):
        """TC-TASK-083: Loading nonexistent file raises error."""
        with pytest.raises(FileNotFoundError):
            ImplementationPlan.load(temp_spec_dir / "nonexistent.json")

    def test_unicode_content(self, temp_spec_dir):
        """TC-TASK-084: Handle unicode in feature names and descriptions."""
        plan = ImplementationPlan(
            feature="Функция с Unicode: 日本語 🚀",
            phases=[Phase(
                phase=1,
                name="фаза",
                subtasks=[Subtask(id="t1", description="描述", status=SubtaskStatus.PENDING)]
            )]
        )

        plan_path = temp_spec_dir / "unicode_plan.json"
        plan.save(plan_path)

        loaded = ImplementationPlan.load(plan_path)
        assert "Unicode" in loaded.feature
        assert "日本語" in loaded.feature

    def test_recovery_note_persistence(self, sample_plan, temp_spec_dir):
        """TC-TASK-085: Recovery notes persist across saves."""
        sample_plan.recoveryNote = "Failed on subtask-2, retry with different approach"
        plan_path = temp_spec_dir / "plan.json"

        sample_plan.save(plan_path)
        loaded = ImplementationPlan.load(plan_path)

        assert loaded.recoveryNote == sample_plan.recoveryNote


# =============================================================================
# INTEGRATION TESTS
# =============================================================================

class TestIntegration:
    """Integration tests combining multiple components."""

    def test_full_task_lifecycle(self, temp_spec_dir):
        """TC-TASK-090: Complete task lifecycle from creation to completion."""
        # 1. Create plan
        plan = ImplementationPlan(
            feature="Integration Test Feature",
            phases=[Phase(
                phase=1,
                name="Implementation",
                subtasks=[
                    Subtask(id="s1", description="Step 1", status=SubtaskStatus.PENDING),
                    Subtask(id="s2", description="Step 2", status=SubtaskStatus.PENDING),
                ]
            )],
            final_acceptance=["All tests pass"]
        )

        # 2. Save plan
        plan_path = temp_spec_dir / "implementation_plan.json"
        plan.save(plan_path)

        # 3. Start execution
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.start_phase(LogPhase.CODING)

        # 4. Work through subtasks
        while True:
            result = plan.get_next_subtask()
            if result is None:
                break
            phase, subtask = result
            logger.log(f"Working on: {subtask.description}", print_to_console=False)
            subtask.status = SubtaskStatus.COMPLETED

        # 5. End phase
        logger.end_phase(LogPhase.CODING, success=True)

        # 6. Verify completion
        plan.update_status_from_subtasks()
        assert plan.status == "ai_review"
        assert plan.get_progress()["is_complete"] is True

    def test_plan_with_logger_session(self, temp_spec_dir, sample_plan):
        """TC-TASK-091: Plan execution with session tracking."""
        logger = TaskLogger(temp_spec_dir, emit_markers=False)
        logger.set_session(1)
        logger.start_phase(LogPhase.CODING)

        # Execute first subtask
        phase, subtask = sample_plan.get_next_subtask()
        logger.set_subtask(subtask.id)
        logger.log(f"Executing: {subtask.description}", print_to_console=False)
        subtask.status = SubtaskStatus.COMPLETED

        logs = logger.get_logs()
        entries = logs.get("entries", [])
        session_entries = [e for e in entries if e.get("session") == 1]
        assert len(session_entries) > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
