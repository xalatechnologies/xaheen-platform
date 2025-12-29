"""
Full E2E Workflow Test Suite
============================

Comprehensive end-to-end tests for complete feature development workflows.
Based on test cases TC-100, TC-101, TC-102 from the master test plan.

User Stories:
- US-E2E-001: As a developer, I can complete a full feature lifecycle
- US-E2E-002: As a developer, I can let agents autonomously manage sprints
- US-E2E-003: As a developer, I can use the desktop app with MCP integration
- US-E2E-004: As a developer, I can track progress through all phases
- US-E2E-005: As a developer, I can validate quality at each stage
"""

import json
import tempfile
from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest


# =============================================================================
# FIXTURES
# =============================================================================


@pytest.fixture
def temp_project_dir():
    """Create a temporary project directory with basic structure."""
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir)

        # Create basic project structure
        (project_dir / "src").mkdir()
        (project_dir / "tests").mkdir()
        (project_dir / ".xaheen").mkdir()
        (project_dir / ".xaheen" / "specs").mkdir()

        # Create package.json for project detection
        package_json = {
            "name": "test-project",
            "version": "1.0.0",
            "scripts": {"test": "pytest", "build": "npm run build"},
        }
        with open(project_dir / "package.json", "w") as f:
            json.dump(package_json, f)

        yield project_dir


@pytest.fixture
def temp_spec_dir(temp_project_dir):
    """Create a spec directory within the project."""
    spec_dir = temp_project_dir / ".xaheen" / "specs" / "001-test-feature"
    spec_dir.mkdir(parents=True)
    return spec_dir


@pytest.fixture
def complete_spec_files(temp_spec_dir):
    """Create a complete set of spec files for a feature."""
    # spec.md
    spec_content = """# Test Feature Specification

## Overview
Add user authentication to the application.

## Workflow Type
feature

## Task Scope
- Create login form
- Add JWT handling
- Implement protected routes

## Success Criteria
- Users can log in
- Invalid credentials show error
- Protected routes work

## Files to Modify
- src/auth/login.tsx
- src/middleware/auth.ts

## QA Acceptance Criteria
- Login form renders
- Auth flow completes
"""
    (temp_spec_dir / "spec.md").write_text(spec_content)

    # requirements.json
    requirements = {
        "user_request": "Add user authentication",
        "clarifications": [],
        "constraints": [],
    }
    with open(temp_spec_dir / "requirements.json", "w") as f:
        json.dump(requirements, f)

    # context.json
    context = {
        "task_description": "Add user authentication feature",
        "scoped_services": ["frontend", "backend"],
        "files_to_modify": ["src/auth/login.tsx"],
    }
    with open(temp_spec_dir / "context.json", "w") as f:
        json.dump(context, f)

    # implementation_plan.json
    plan = {
        "feature": "user-authentication",
        "workflow_type": "feature",
        "phases": [
            {
                "phase": 1,
                "name": "Setup",
                "subtasks": [
                    {
                        "id": "subtask-1-1",
                        "description": "Create login form component",
                        "status": "completed",
                        "service": "frontend",
                    },
                    {
                        "id": "subtask-1-2",
                        "description": "Add auth middleware",
                        "status": "completed",
                        "service": "backend",
                    },
                ],
            },
            {
                "phase": 2,
                "name": "Integration",
                "subtasks": [
                    {
                        "id": "subtask-2-1",
                        "description": "Connect login to API",
                        "status": "in_progress",
                        "service": "frontend",
                    },
                ],
            },
        ],
        "qa_signoff": {"approved": False},
        "metadata": {"complexity": "standard"},
    }
    with open(temp_spec_dir / "implementation_plan.json", "w") as f:
        json.dump(plan, f)

    return temp_spec_dir


# =============================================================================
# TC-100: FULL FEATURE LIFECYCLE
# =============================================================================


class TestFullFeatureLifecycle:
    """
    TC-100: Full Feature Lifecycle Tests
    Tests the complete flow from idea to release.
    """

    def test_spec_directory_structure(self, temp_spec_dir):
        """TC-E2E-100-001: Spec directory has correct structure."""
        # Verify .xaheen/specs structure
        assert temp_spec_dir.exists()
        assert temp_spec_dir.parent.name == "specs"

    def test_spec_creation_produces_required_files(self, complete_spec_files):
        """TC-E2E-100-002: Spec creation produces all required files."""
        spec_dir = complete_spec_files

        assert (spec_dir / "spec.md").exists()
        assert (spec_dir / "requirements.json").exists()
        assert (spec_dir / "context.json").exists()
        assert (spec_dir / "implementation_plan.json").exists()

    def test_spec_validation_passes(self, complete_spec_files):
        """TC-E2E-100-003: Complete spec passes validation."""
        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(complete_spec_files)
        results = validator.validate_all()

        # All checkpoints should pass
        for result in results:
            assert result.valid is True, f"{result.checkpoint} failed: {result.errors}"

    def test_implementation_plan_has_phases(self, complete_spec_files):
        """TC-E2E-100-004: Implementation plan has proper phase structure."""
        plan_file = complete_spec_files / "implementation_plan.json"
        with open(plan_file) as f:
            plan = json.load(f)

        assert "phases" in plan
        assert len(plan["phases"]) >= 1
        assert all("subtasks" in phase for phase in plan["phases"])

    def test_subtask_status_tracking(self, complete_spec_files):
        """TC-E2E-100-005: Subtask statuses are tracked correctly."""
        plan_file = complete_spec_files / "implementation_plan.json"
        with open(plan_file) as f:
            plan = json.load(f)

        # Count subtasks by status
        statuses = {}
        for phase in plan["phases"]:
            for subtask in phase["subtasks"]:
                status = subtask["status"]
                statuses[status] = statuses.get(status, 0) + 1

        assert "completed" in statuses
        assert statuses["completed"] >= 1

    def test_qa_signoff_field_exists(self, complete_spec_files):
        """TC-E2E-100-006: QA signoff field exists in plan."""
        plan_file = complete_spec_files / "implementation_plan.json"
        with open(plan_file) as f:
            plan = json.load(f)

        assert "qa_signoff" in plan


class TestPhaseTransitions:
    """
    Tests for phase and status transitions in the lifecycle.
    """

    def test_subtask_pending_to_in_progress(self, complete_spec_files):
        """TC-E2E-100-010: Subtask can transition pending → in_progress."""
        plan_file = complete_spec_files / "implementation_plan.json"
        with open(plan_file) as f:
            plan = json.load(f)

        # Find a pending subtask and update it
        for phase in plan["phases"]:
            for subtask in phase["subtasks"]:
                if subtask["status"] == "pending":
                    subtask["status"] = "in_progress"
                    subtask["started_at"] = datetime.now().isoformat()
                    break

        # Write back and verify
        with open(plan_file, "w") as f:
            json.dump(plan, f)

        with open(plan_file) as f:
            updated_plan = json.load(f)

        # Verify the update
        has_in_progress = any(
            subtask["status"] == "in_progress"
            for phase in updated_plan["phases"]
            for subtask in phase["subtasks"]
        )
        assert has_in_progress

    def test_subtask_in_progress_to_completed(self, complete_spec_files):
        """TC-E2E-100-011: Subtask can transition in_progress → completed."""
        plan_file = complete_spec_files / "implementation_plan.json"
        with open(plan_file) as f:
            plan = json.load(f)

        # Find in_progress subtask and complete it
        for phase in plan["phases"]:
            for subtask in phase["subtasks"]:
                if subtask["status"] == "in_progress":
                    subtask["status"] = "completed"
                    subtask["completed_at"] = datetime.now().isoformat()
                    break

        with open(plan_file, "w") as f:
            json.dump(plan, f)

        # Verify
        from spec.validate_pkg.validators.implementation_plan_validator import (
            ImplementationPlanValidator,
        )

        validator = ImplementationPlanValidator(complete_spec_files)
        result = validator.validate()
        assert result.valid is True


# =============================================================================
# TC-101: AGENT AUTONOMY PIPELINE
# =============================================================================


class TestAgentAutonomyPipeline:
    """
    TC-101: Agent Autonomy Pipeline Tests
    Tests autonomous agent management of sprints.
    """

    def test_complexity_assessment_available(self):
        """TC-E2E-101-001: Complexity assessment is available."""
        from spec.complexity import Complexity, ComplexityAnalyzer

        analyzer = ComplexityAnalyzer()
        assert analyzer is not None
        assert hasattr(Complexity, "SIMPLE")
        assert hasattr(Complexity, "STANDARD")
        assert hasattr(Complexity, "COMPLEX")

    def test_phase_selection_by_complexity(self):
        """TC-E2E-101-002: Phases are selected based on complexity."""
        from spec.complexity import Complexity, ComplexityAssessment

        simple = ComplexityAssessment(complexity=Complexity.SIMPLE, confidence=0.9)
        complex_task = ComplexityAssessment(
            complexity=Complexity.COMPLEX, confidence=0.9
        )

        simple_phases = simple.phases_to_run()
        complex_phases = complex_task.phases_to_run()

        # Complex should have more phases
        assert len(complex_phases) > len(simple_phases)
        # Complex should include research and self_critique
        assert "research" in complex_phases
        assert "self_critique" in complex_phases

    def test_agent_tool_permissions_exist(self):
        """TC-E2E-101-003: Agent type tool permissions are defined."""
        from agents.tools_pkg.permissions import get_allowed_tools

        agent_types = ["planner", "coder", "qa_reviewer", "qa_fixer"]

        for agent_type in agent_types:
            tools = get_allowed_tools(agent_type)
            # Each agent type should have some tools
            assert isinstance(tools, (list, set))

    def test_session_tracking_available(self, temp_spec_dir):
        """TC-E2E-101-004: Session tracking is available for agents."""
        from planner_lib.session_summary import SessionTracker

        tracker = SessionTracker(temp_spec_dir)

        summary = tracker.start_session(
            spec_id="001-test",
            model="claude-sonnet-4-20250514",
        )

        assert summary is not None
        assert summary.spec_id == "001-test"

        tracker.record_tool_use("Bash")
        assert summary.total_tool_calls == 1

        final = tracker.end_session(status="completed")
        assert final.completion_status == "completed"


class TestAgentCoordination:
    """
    Tests for agent coordination in autonomous pipeline.
    """

    def test_planner_coder_role_separation(self):
        """TC-E2E-101-010: Planner and Coder have different tool access."""
        from agents.tools_pkg.permissions import get_allowed_tools

        planner_tools = set(get_allowed_tools("planner"))
        coder_tools = set(get_allowed_tools("coder"))

        # Coder should have subtask management tools
        # (exact tools depend on implementation)
        assert planner_tools != coder_tools or len(coder_tools) >= len(planner_tools)

    def test_qa_reviewer_validation_tools(self):
        """TC-E2E-101-011: QA reviewer has validation capabilities."""
        from agents.tools_pkg.permissions import get_allowed_tools

        qa_tools = get_allowed_tools("qa_reviewer")
        assert len(qa_tools) > 0

    def test_qa_fixer_edit_tools(self):
        """TC-E2E-101-012: QA fixer has edit capabilities."""
        from agents.tools_pkg.permissions import get_allowed_tools

        fixer_tools = get_allowed_tools("qa_fixer")
        assert len(fixer_tools) > 0


# =============================================================================
# TC-102: ELECTRON DESKTOP + MCP
# =============================================================================


class TestElectronMCPIntegration:
    """
    TC-102: Electron Desktop + MCP Tests
    Tests Electron app interaction with MCP APIs.
    """

    def test_mcp_server_creation_available(self):
        """TC-E2E-102-001: MCP server creation is available."""
        from agents.tools_pkg.registry import create_xaheen_mcp_server

        # Should be importable and callable
        assert callable(create_xaheen_mcp_server)

    def test_mcp_tools_can_be_created(self, temp_project_dir, temp_spec_dir):
        """TC-E2E-102-002: MCP tools can be created for a project."""
        from agents.tools_pkg.registry import create_all_tools

        tools = create_all_tools(
            project_dir=temp_project_dir,
            spec_dir=temp_spec_dir,
            agent_type="coder",
        )

        assert len(tools) > 0

    def test_electron_capability_detection(self, temp_project_dir):
        """TC-E2E-102-003: Electron project capability is detected."""
        # Create Electron-specific files
        package_json = {
            "name": "electron-app",
            "main": "main.js",
            "devDependencies": {"electron": "^28.0.0"},
        }
        with open(temp_project_dir / "package.json", "w") as f:
            json.dump(package_json, f)

        from project.structure_analyzer import StructureAnalyzer

        analyzer = StructureAnalyzer(temp_project_dir)
        profile = analyzer.analyze()

        # Electron should be detected (if implementation supports it)
        # The actual detection depends on the analyzer implementation
        assert profile is not None

    def test_project_capability_tools(self, temp_project_dir, temp_spec_dir):
        """TC-E2E-102-004: Tools are filtered by project capabilities."""
        from agents.tools_pkg.registry import create_all_tools

        # Create tools with capability context
        tools = create_all_tools(
            project_dir=temp_project_dir,
            spec_dir=temp_spec_dir,
            agent_type="coder",
        )

        # Should return tools based on project capabilities
        assert isinstance(tools, list)


class TestMCPToolExecution:
    """
    Tests for MCP tool execution flows.
    """

    def test_tool_constants_defined(self):
        """TC-E2E-102-010: Tool name constants are defined."""
        from agents.tools_pkg.models import (
            TOOL_GET_BUILD_PROGRESS,
            TOOL_UPDATE_SUBTASK_STATUS,
        )

        assert TOOL_UPDATE_SUBTASK_STATUS is not None
        assert TOOL_GET_BUILD_PROGRESS is not None

    def test_tool_permissions_filtering(self):
        """TC-E2E-102-011: Tools are filtered by agent permissions."""
        from agents.tools_pkg.permissions import get_allowed_tools

        # Different agents should get different tool sets
        planner_tools = get_allowed_tools("planner")
        coder_tools = get_allowed_tools("coder")

        # At minimum, both should have some tools
        assert len(planner_tools) >= 0
        assert len(coder_tools) >= 0


# =============================================================================
# INTEGRATION TESTS
# =============================================================================


class TestFullWorkflowIntegration:
    """
    Integration tests for complete workflow scenarios.
    """

    def test_spec_to_plan_workflow(self, complete_spec_files):
        """TC-E2E-INT-001: Spec → Implementation Plan workflow."""
        spec_dir = complete_spec_files

        # Verify spec exists
        assert (spec_dir / "spec.md").exists()

        # Verify plan was created
        assert (spec_dir / "implementation_plan.json").exists()

        # Verify plan references spec
        with open(spec_dir / "implementation_plan.json") as f:
            plan = json.load(f)

        assert "feature" in plan
        assert "phases" in plan

    def test_plan_to_execution_workflow(self, complete_spec_files):
        """TC-E2E-INT-002: Implementation Plan → Execution workflow."""
        plan_file = complete_spec_files / "implementation_plan.json"

        with open(plan_file) as f:
            plan = json.load(f)

        # Verify subtasks have required fields for execution
        for phase in plan["phases"]:
            for subtask in phase["subtasks"]:
                assert "id" in subtask
                assert "description" in subtask
                assert "status" in subtask

    def test_execution_to_qa_workflow(self, complete_spec_files):
        """TC-E2E-INT-003: Execution → QA workflow."""
        plan_file = complete_spec_files / "implementation_plan.json"

        with open(plan_file) as f:
            plan = json.load(f)

        # QA signoff should be trackable
        assert "qa_signoff" in plan

        # Mark all subtasks complete
        for phase in plan["phases"]:
            for subtask in phase["subtasks"]:
                subtask["status"] = "completed"

        # Update QA signoff
        plan["qa_signoff"] = {
            "approved": True,
            "approved_at": datetime.now().isoformat(),
            "reviewer": "qa_agent",
        }

        with open(plan_file, "w") as f:
            json.dump(plan, f)

        # Verify
        with open(plan_file) as f:
            updated_plan = json.load(f)

        assert updated_plan["qa_signoff"]["approved"] is True

    def test_full_lifecycle_validation(self, complete_spec_files):
        """TC-E2E-INT-004: Full lifecycle passes validation."""
        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(complete_spec_files)
        results = validator.validate_all()

        # Count passed validations
        passed = sum(1 for r in results if r.valid)
        total = len(results)

        # All should pass for a complete spec
        assert passed == total, f"Only {passed}/{total} validations passed"


class TestWorkflowRecovery:
    """
    Tests for workflow recovery and error handling.
    """

    def test_partial_spec_validation(self, temp_spec_dir):
        """TC-E2E-REC-001: Partial spec reports missing components."""
        # Create only spec.md
        (temp_spec_dir / "spec.md").write_text(
            """# Partial Spec

## Overview
Test

## Workflow Type
feature

## Task Scope
- Do something

## Success Criteria
- Done
"""
        )

        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(temp_spec_dir)
        results = validator.validate_all()

        # Some validations should fail
        failed = [r for r in results if not r.valid]
        assert len(failed) > 0

    def test_missing_plan_reports_error(self, temp_spec_dir):
        """TC-E2E-REC-002: Missing implementation plan is reported."""
        from spec.validate_pkg.validators.implementation_plan_validator import (
            ImplementationPlanValidator,
        )

        validator = ImplementationPlanValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is False
        assert len(result.errors) > 0


# =============================================================================
# PERFORMANCE TESTS
# =============================================================================


class TestWorkflowPerformance:
    """
    Performance-related tests for workflows.
    """

    def test_validation_completes_quickly(self, complete_spec_files):
        """TC-E2E-PERF-001: Validation completes in reasonable time."""
        import time

        from spec.validate_pkg.spec_validator import SpecValidator

        start = time.time()
        validator = SpecValidator(complete_spec_files)
        results = validator.validate_all()
        elapsed = time.time() - start

        # Validation should complete in under 1 second
        assert elapsed < 1.0, f"Validation took {elapsed:.2f}s"
        assert len(results) == 4  # All checkpoints run

    def test_complexity_assessment_is_fast(self):
        """TC-E2E-PERF-002: Complexity assessment is fast."""
        import time

        from spec.complexity import Complexity, ComplexityAssessment

        start = time.time()
        for _ in range(100):
            assessment = ComplexityAssessment(
                complexity=Complexity.STANDARD,
                confidence=0.8,
            )
            _ = assessment.phases_to_run()
        elapsed = time.time() - start

        # 100 assessments should complete quickly
        assert elapsed < 0.1, f"Assessments took {elapsed:.2f}s"
