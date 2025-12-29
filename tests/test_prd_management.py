"""
PRD/Spec Management Test Suite
==============================

Comprehensive fullstack tests for the PRD and Spec creation system.
Based on test cases TC-001, TC-002, TC-003 from the master test plan.

User Stories:
- US-PRD-001: As a developer, I can create a project from a PRD/spec so that tasks are auto-generated
- US-PRD-002: As a developer, I can execute tasks with proper status transitions
- US-PRD-003: As a developer, I can modify specs and have dependent tasks revalidated
- US-PRD-004: As a developer, I can validate specs at each checkpoint
- US-PRD-005: As a developer, I can assess task complexity for appropriate phase selection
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
def temp_spec_dir():
    """Create a temporary spec directory with valid structure."""
    with tempfile.TemporaryDirectory() as tmpdir:
        spec_dir = Path(tmpdir) / "001-test-feature"
        spec_dir.mkdir(parents=True)
        yield spec_dir


@pytest.fixture
def sample_spec_content():
    """Return valid spec.md content with all required sections."""
    return """# Test Feature Specification

## Overview
This is a test feature that adds user authentication.

## Workflow Type
feature

## Task Scope
- Add login form component
- Implement JWT token handling
- Add protected route middleware

## Success Criteria
- Users can log in with valid credentials
- Invalid credentials show error message
- Protected routes redirect unauthenticated users

## Files to Modify
- src/components/LoginForm.tsx
- src/middleware/auth.ts
- src/pages/Dashboard.tsx

## Files to Reference
- src/api/auth.ts
- src/types/user.ts

## Requirements
- JWT tokens stored securely
- Password validation on client side
- Session timeout after 30 minutes

## QA Acceptance Criteria
- Login form renders correctly
- Form validation works
- Auth flow completes successfully
"""


@pytest.fixture
def sample_implementation_plan():
    """Return a valid implementation plan structure."""
    return {
        "feature": "test-feature",
        "workflow_type": "feature",
        "phases": [
            {
                "phase": 1,
                "name": "Setup",
                "subtasks": [
                    {
                        "id": "subtask-1-1",
                        "description": "Create login form component",
                        "status": "pending",
                        "service": "frontend",
                        "files_to_create": ["src/components/LoginForm.tsx"],
                        "verification": {"type": "manual"},
                    },
                    {
                        "id": "subtask-1-2",
                        "description": "Add auth middleware",
                        "status": "pending",
                        "service": "backend",
                        "files_to_modify": ["src/middleware/auth.ts"],
                        "verification": {"type": "command", "run": "npm test"},
                    },
                ],
            },
            {
                "phase": 2,
                "name": "Implementation",
                "subtasks": [
                    {
                        "id": "subtask-2-1",
                        "description": "Integrate login with API",
                        "status": "pending",
                        "service": "frontend",
                        "files_to_modify": ["src/components/LoginForm.tsx"],
                        "verification": {"type": "e2e"},
                    },
                ],
            },
        ],
        "metadata": {
            "created_at": datetime.now().isoformat(),
            "complexity": "standard",
        },
    }


@pytest.fixture
def sample_context():
    """Return a valid context.json structure."""
    return {
        "task_description": "Add user authentication feature",
        "scoped_services": ["frontend", "backend"],
        "files_to_modify": [
            "src/components/LoginForm.tsx",
            "src/middleware/auth.ts",
        ],
        "files_to_reference": ["src/api/auth.ts"],
        "patterns": {
            "component_pattern": "functional components with hooks",
            "state_management": "zustand",
        },
    }


# =============================================================================
# TC-001: CREATE PROJECT FROM SPEC
# =============================================================================


class TestSpecCreation:
    """
    TC-001: Create Project from Spec
    Tests spec creation, parsing, and task generation.
    """

    def test_spec_document_parsing(self, temp_spec_dir, sample_spec_content):
        """TC-PRD-001: Spec document is parsed and sections extracted correctly."""
        # Write spec file
        spec_file = temp_spec_dir / "spec.md"
        spec_file.write_text(sample_spec_content)

        # Validate using SpecDocumentValidator
        from spec.validate_pkg.validators.spec_document_validator import (
            SpecDocumentValidator,
        )

        validator = SpecDocumentValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True, f"Spec should be valid: {result.errors}"
        assert result.checkpoint == "spec"
        assert len(result.errors) == 0

    def test_spec_missing_required_sections(self, temp_spec_dir):
        """TC-PRD-002: Spec missing required sections fails validation."""
        # Write incomplete spec
        spec_file = temp_spec_dir / "spec.md"
        spec_file.write_text(
            """# Incomplete Spec

## Overview
This spec is missing required sections.
"""
        )

        from spec.validate_pkg.validators.spec_document_validator import (
            SpecDocumentValidator,
        )

        validator = SpecDocumentValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is False
        assert any("Workflow Type" in e for e in result.errors)
        assert any("Task Scope" in e for e in result.errors)
        assert any("Success Criteria" in e for e in result.errors)

    def test_spec_with_warnings_for_recommended_sections(
        self, temp_spec_dir, sample_spec_content
    ):
        """TC-PRD-003: Spec without recommended sections produces warnings."""
        # Write spec with required sections only
        minimal_spec = """# Minimal Spec

## Overview
Basic overview of the feature.

## Workflow Type
feature

## Task Scope
- Do the thing

## Success Criteria
- Thing is done
"""
        spec_file = temp_spec_dir / "spec.md"
        spec_file.write_text(minimal_spec)

        from spec.validate_pkg.validators.spec_document_validator import (
            SpecDocumentValidator,
        )

        validator = SpecDocumentValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True  # Should still pass
        assert len(result.warnings) > 0  # But have warnings for recommended sections

    def test_spec_too_short_warning(self, temp_spec_dir):
        """TC-PRD-004: Very short spec produces warning."""
        short_spec = """## Overview
Short

## Workflow Type
fix

## Task Scope
Fix it

## Success Criteria
Fixed
"""
        spec_file = temp_spec_dir / "spec.md"
        spec_file.write_text(short_spec)

        from spec.validate_pkg.validators.spec_document_validator import (
            SpecDocumentValidator,
        )

        validator = SpecDocumentValidator(temp_spec_dir)
        result = validator.validate()

        assert any("too short" in w for w in result.warnings)

    def test_implementation_plan_generation(
        self, temp_spec_dir, sample_implementation_plan
    ):
        """TC-PRD-005: Implementation plan is generated from spec with correct structure."""
        plan_file = temp_spec_dir / "implementation_plan.json"
        with open(plan_file, "w") as f:
            json.dump(sample_implementation_plan, f, indent=2)

        from spec.validate_pkg.validators.implementation_plan_validator import (
            ImplementationPlanValidator,
        )

        validator = ImplementationPlanValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True, f"Plan should be valid: {result.errors}"
        assert result.checkpoint == "implementation_plan"

    def test_context_json_validation(self, temp_spec_dir, sample_context):
        """TC-PRD-006: Context.json is validated correctly."""
        context_file = temp_spec_dir / "context.json"
        with open(context_file, "w") as f:
            json.dump(sample_context, f, indent=2)

        from spec.validate_pkg.validators.context_validator import ContextValidator

        validator = ContextValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True


class TestSpecValidatorOrchestration:
    """
    TC-001 continued: Full spec validation orchestration.
    """

    def test_validate_all_checkpoints(
        self,
        temp_spec_dir,
        sample_spec_content,
        sample_implementation_plan,
        sample_context,
    ):
        """TC-PRD-010: All validation checkpoints pass for complete spec."""
        # Create all required files
        (temp_spec_dir / "spec.md").write_text(sample_spec_content)
        with open(temp_spec_dir / "implementation_plan.json", "w") as f:
            json.dump(sample_implementation_plan, f)
        with open(temp_spec_dir / "context.json", "w") as f:
            json.dump(sample_context, f)
        with open(temp_spec_dir / "requirements.json", "w") as f:
            json.dump({"user_request": "Add auth feature"}, f)

        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(temp_spec_dir)
        results = validator.validate_all()

        # All 4 checkpoints should be validated
        assert len(results) == 4
        checkpoints = [r.checkpoint for r in results]
        assert "prereqs" in checkpoints
        assert "context" in checkpoints
        assert "spec" in checkpoints
        assert "implementation_plan" in checkpoints

    def test_partial_validation_with_missing_files(self, temp_spec_dir):
        """TC-PRD-011: Validation reports missing files correctly."""
        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(temp_spec_dir)
        results = validator.validate_all()

        # All validations should fail due to missing files
        for result in results:
            assert result.valid is False
            assert len(result.errors) > 0


# =============================================================================
# TC-002: TASK EXECUTION AUTOMATION
# =============================================================================


class TestTaskStatusTransitions:
    """
    TC-002: Task Execution Automation
    Tests task status flows: Created → In Progress → Done.
    """

    def test_subtask_status_values(self):
        """TC-PRD-020: Subtask status values are validated correctly."""
        from spec.validate_pkg.schemas import IMPLEMENTATION_PLAN_SCHEMA

        valid_statuses = IMPLEMENTATION_PLAN_SCHEMA["subtask_schema"]["status_values"]

        assert "pending" in valid_statuses
        assert "in_progress" in valid_statuses
        assert "completed" in valid_statuses
        assert "blocked" in valid_statuses
        assert "failed" in valid_statuses

    def test_subtask_transition_pending_to_in_progress(
        self, temp_spec_dir, sample_implementation_plan
    ):
        """TC-PRD-021: Subtask can transition from pending to in_progress."""
        # Start with pending status
        plan = sample_implementation_plan.copy()
        assert plan["phases"][0]["subtasks"][0]["status"] == "pending"

        # Simulate transition
        plan["phases"][0]["subtasks"][0]["status"] = "in_progress"
        plan["phases"][0]["subtasks"][0]["started_at"] = datetime.now().isoformat()

        # Write and validate
        plan_file = temp_spec_dir / "implementation_plan.json"
        with open(plan_file, "w") as f:
            json.dump(plan, f, indent=2)

        from spec.validate_pkg.validators.implementation_plan_validator import (
            ImplementationPlanValidator,
        )

        validator = ImplementationPlanValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True

    def test_subtask_transition_in_progress_to_completed(
        self, temp_spec_dir, sample_implementation_plan
    ):
        """TC-PRD-022: Subtask can transition from in_progress to completed."""
        plan = sample_implementation_plan.copy()
        plan["phases"][0]["subtasks"][0]["status"] = "completed"
        plan["phases"][0]["subtasks"][0]["started_at"] = datetime.now().isoformat()
        plan["phases"][0]["subtasks"][0]["completed_at"] = datetime.now().isoformat()

        plan_file = temp_spec_dir / "implementation_plan.json"
        with open(plan_file, "w") as f:
            json.dump(plan, f, indent=2)

        from spec.validate_pkg.validators.implementation_plan_validator import (
            ImplementationPlanValidator,
        )

        validator = ImplementationPlanValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True

    def test_subtask_with_verification(self, temp_spec_dir, sample_implementation_plan):
        """TC-PRD-023: Subtask verification types are validated."""
        from spec.validate_pkg.schemas import IMPLEMENTATION_PLAN_SCHEMA

        valid_types = IMPLEMENTATION_PLAN_SCHEMA["verification_schema"][
            "verification_types"
        ]

        assert "command" in valid_types
        assert "api" in valid_types
        assert "e2e" in valid_types
        assert "manual" in valid_types
        assert "browser" in valid_types


class TestWorkflowTypes:
    """
    TC-002 continued: Workflow type validation.
    """

    def test_valid_workflow_types(self):
        """TC-PRD-025: All valid workflow types are accepted."""
        from spec.validate_pkg.schemas import IMPLEMENTATION_PLAN_SCHEMA

        valid_types = IMPLEMENTATION_PLAN_SCHEMA["workflow_types"]

        assert "feature" in valid_types
        assert "refactor" in valid_types
        assert "investigation" in valid_types
        assert "migration" in valid_types
        assert "simple" in valid_types

    def test_simple_workflow_minimal_plan(self, temp_spec_dir):
        """TC-PRD-026: Simple workflow creates minimal implementation plan."""
        from spec.writer import create_minimal_plan

        plan_file = create_minimal_plan(temp_spec_dir, "Fix button color")

        assert plan_file.exists()

        with open(plan_file) as f:
            plan = json.load(f)

        assert plan["workflow_type"] == "simple"
        assert len(plan["phases"]) == 1
        assert plan["metadata"]["complexity"] == "simple"


# =============================================================================
# TC-003: REGRESSION FROM SPEC CHANGES
# =============================================================================


class TestSpecRegressionValidation:
    """
    TC-003: Regression from Spec Changes
    Tests that spec modifications trigger revalidation.
    """

    def test_spec_modification_detected(
        self, temp_spec_dir, sample_spec_content, sample_implementation_plan
    ):
        """TC-PRD-030: Modified spec.md is detected for revalidation."""
        # Create initial spec
        spec_file = temp_spec_dir / "spec.md"
        spec_file.write_text(sample_spec_content)

        # Create initial plan
        plan_file = temp_spec_dir / "implementation_plan.json"
        with open(plan_file, "w") as f:
            json.dump(sample_implementation_plan, f)

        # Modify spec
        modified_content = sample_spec_content.replace(
            "## Task Scope\n- Add login form",
            "## Task Scope\n- Add login form\n- Add OAuth integration",
        )
        spec_file.write_text(modified_content)

        # Validation should still pass (content is still valid)
        from spec.validate_pkg.validators.spec_document_validator import (
            SpecDocumentValidator,
        )

        validator = SpecDocumentValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is True

    def test_implementation_plan_invalidation(
        self, temp_spec_dir, sample_implementation_plan
    ):
        """TC-PRD-031: Invalid implementation plan fails validation."""
        # Create plan with missing required fields
        invalid_plan = {
            "workflow_type": "feature",
            # Missing "feature" and "phases" fields
        }

        plan_file = temp_spec_dir / "implementation_plan.json"
        with open(plan_file, "w") as f:
            json.dump(invalid_plan, f)

        from spec.validate_pkg.validators.implementation_plan_validator import (
            ImplementationPlanValidator,
        )

        validator = ImplementationPlanValidator(temp_spec_dir)
        result = validator.validate()

        assert result.valid is False
        assert len(result.errors) > 0


# =============================================================================
# COMPLEXITY ASSESSMENT
# =============================================================================


class TestComplexityAssessment:
    """
    Tests for complexity assessment that determines phase selection.
    Related to US-PRD-005.
    """

    def test_complexity_enum_values(self):
        """TC-PRD-040: Complexity enum has expected values."""
        from spec.complexity import Complexity

        assert Complexity.SIMPLE.value == "simple"
        assert Complexity.STANDARD.value == "standard"
        assert Complexity.COMPLEX.value == "complex"

    def test_simple_complexity_phases(self):
        """TC-PRD-041: Simple complexity runs minimal phases."""
        from spec.complexity import Complexity, ComplexityAssessment

        assessment = ComplexityAssessment(
            complexity=Complexity.SIMPLE,
            confidence=0.9,
        )

        phases = assessment.phases_to_run()

        assert "discovery" in phases
        assert "validation" in phases
        # Simple tasks should NOT have research or self_critique
        assert "research" not in phases
        assert "self_critique" not in phases

    def test_standard_complexity_phases(self):
        """TC-PRD-042: Standard complexity runs typical phases."""
        from spec.complexity import Complexity, ComplexityAssessment

        assessment = ComplexityAssessment(
            complexity=Complexity.STANDARD,
            confidence=0.85,
        )

        phases = assessment.phases_to_run()

        assert "discovery" in phases
        assert "requirements" in phases
        assert "context" in phases
        assert "spec_writing" in phases
        assert "planning" in phases
        assert "validation" in phases

    def test_complex_complexity_phases(self):
        """TC-PRD-043: Complex complexity runs all phases including research and critique."""
        from spec.complexity import Complexity, ComplexityAssessment

        assessment = ComplexityAssessment(
            complexity=Complexity.COMPLEX,
            confidence=0.95,
        )

        phases = assessment.phases_to_run()

        assert "research" in phases
        assert "self_critique" in phases
        assert "discovery" in phases
        assert "validation" in phases

    def test_ai_recommended_phases_override(self):
        """TC-PRD-044: AI-recommended phases override default phase sets."""
        from spec.complexity import Complexity, ComplexityAssessment

        custom_phases = ["discovery", "custom_phase", "validation"]
        assessment = ComplexityAssessment(
            complexity=Complexity.STANDARD,
            confidence=0.8,
            recommended_phases=custom_phases,
        )

        phases = assessment.phases_to_run()

        assert phases == custom_phases
        assert "custom_phase" in phases


class TestComplexitySignals:
    """
    Tests for complexity signal detection.
    """

    def test_complexity_assessment_dataclass(self):
        """TC-PRD-045: ComplexityAssessment captures all required fields."""
        from spec.complexity import Complexity, ComplexityAssessment

        assessment = ComplexityAssessment(
            complexity=Complexity.COMPLEX,
            confidence=0.9,
            signals={"file_count": 15, "integration_count": 3},
            reasoning="Multiple services and external APIs",
            estimated_files=15,
            estimated_services=3,
            external_integrations=["Stripe", "Auth0"],
            infrastructure_changes=True,
            needs_research=True,
            needs_self_critique=True,
        )

        assert assessment.complexity == Complexity.COMPLEX
        assert assessment.confidence == 0.9
        assert assessment.estimated_files == 15
        assert assessment.infrastructure_changes is True
        assert "Stripe" in assessment.external_integrations


# =============================================================================
# PHASE EXECUTION
# =============================================================================


class TestPhaseExecution:
    """
    Tests for phase execution models and flow.
    """

    def test_phase_result_dataclass(self):
        """TC-PRD-050: PhaseResult captures execution outcome."""
        from spec.phases.models import PhaseResult

        result = PhaseResult(
            phase="discovery",
            success=True,
            output_files=["project_index.json"],
            errors=[],
            retries=0,
            checkpoint=None,
        )

        assert result.phase == "discovery"
        assert result.success is True
        assert "project_index.json" in result.output_files

    def test_phase_result_with_checkpoint(self):
        """TC-PRD-051: PhaseResult can signal checkpoint (e.g., clarification)."""
        from spec.phases.models import PhaseResult

        result = PhaseResult(
            phase="requirements",
            success=True,
            output_files=["requirements.json"],
            errors=[],
            retries=0,
            checkpoint="clarification_pending",
        )

        assert result.checkpoint == "clarification_pending"

    def test_max_retries_constant(self):
        """TC-PRD-052: MAX_RETRIES constant is defined."""
        from spec.phases.models import MAX_RETRIES

        assert MAX_RETRIES >= 1
        assert MAX_RETRIES <= 5  # Reasonable upper bound


# =============================================================================
# VALIDATION RESULT MODEL
# =============================================================================


class TestValidationResultModel:
    """
    Tests for the ValidationResult model.
    """

    def test_validation_result_string_representation(self):
        """TC-PRD-055: ValidationResult has readable string format."""
        from spec.validate_pkg.models import ValidationResult

        result = ValidationResult(
            valid=False,
            checkpoint="spec",
            errors=["Missing section: Overview"],
            warnings=["Spec seems short"],
            fixes=["Add ## Overview section"],
        )

        str_repr = str(result)

        assert "Checkpoint: spec" in str_repr
        assert "FAIL" in str_repr
        assert "Missing section: Overview" in str_repr
        assert "Spec seems short" in str_repr
        assert "Add ## Overview section" in str_repr

    def test_validation_result_pass_format(self):
        """TC-PRD-056: Passing ValidationResult shows PASS status."""
        from spec.validate_pkg.models import ValidationResult

        result = ValidationResult(
            valid=True,
            checkpoint="context",
            errors=[],
            warnings=[],
            fixes=[],
        )

        str_repr = str(result)

        assert "PASS" in str_repr
        assert "FAIL" not in str_repr


# =============================================================================
# SPEC WRITER UTILITIES
# =============================================================================


class TestSpecWriterUtilities:
    """
    Tests for spec writing utility functions.
    """

    def test_create_minimal_plan(self, temp_spec_dir):
        """TC-PRD-060: create_minimal_plan creates valid simple plan."""
        from spec.writer import create_minimal_plan

        plan_path = create_minimal_plan(temp_spec_dir, "Fix typo in README")

        assert plan_path.exists()

        with open(plan_path) as f:
            plan = json.load(f)

        assert plan["workflow_type"] == "simple"
        assert plan["total_phases"] == 1
        assert plan["recommended_workers"] == 1
        assert len(plan["phases"]) == 1
        assert len(plan["phases"][0]["subtasks"]) == 1

    def test_get_plan_stats(self, temp_spec_dir, sample_implementation_plan):
        """TC-PRD-061: get_plan_stats returns correct statistics."""
        plan_file = temp_spec_dir / "implementation_plan.json"
        with open(plan_file, "w") as f:
            json.dump(sample_implementation_plan, f)

        from spec.writer import get_plan_stats

        stats = get_plan_stats(temp_spec_dir)

        assert stats["total_phases"] == 2
        assert stats["total_subtasks"] == 3  # 2 in phase 1 + 1 in phase 2

    def test_get_plan_stats_missing_file(self, temp_spec_dir):
        """TC-PRD-062: get_plan_stats returns empty dict for missing file."""
        from spec.writer import get_plan_stats

        stats = get_plan_stats(temp_spec_dir)

        assert stats == {}


# =============================================================================
# DISCOVERY UTILITIES
# =============================================================================


class TestDiscoveryUtilities:
    """
    Tests for project discovery utilities.
    """

    def test_get_project_index_stats_missing(self, temp_spec_dir):
        """TC-PRD-065: get_project_index_stats returns empty for missing index."""
        from spec.discovery import get_project_index_stats

        stats = get_project_index_stats(temp_spec_dir)

        assert stats == {}


# =============================================================================
# SCHEMA VALIDATION
# =============================================================================


class TestSchemaValidation:
    """
    Tests for JSON schema definitions.
    """

    def test_implementation_plan_schema_fields(self):
        """TC-PRD-070: Implementation plan schema has required fields."""
        from spec.validate_pkg.schemas import IMPLEMENTATION_PLAN_SCHEMA

        assert "required_fields" in IMPLEMENTATION_PLAN_SCHEMA
        assert "feature" in IMPLEMENTATION_PLAN_SCHEMA["required_fields"]
        assert "workflow_type" in IMPLEMENTATION_PLAN_SCHEMA["required_fields"]
        assert "phases" in IMPLEMENTATION_PLAN_SCHEMA["required_fields"]

    def test_context_schema_fields(self):
        """TC-PRD-071: Context schema has required fields."""
        from spec.validate_pkg.schemas import CONTEXT_SCHEMA

        assert "task_description" in CONTEXT_SCHEMA["required_fields"]

    def test_project_index_schema_fields(self):
        """TC-PRD-072: Project index schema has required fields."""
        from spec.validate_pkg.schemas import PROJECT_INDEX_SCHEMA

        assert "project_type" in PROJECT_INDEX_SCHEMA["required_fields"]
        assert "single" in PROJECT_INDEX_SCHEMA["project_types"]
        assert "monorepo" in PROJECT_INDEX_SCHEMA["project_types"]

    def test_spec_required_sections_complete(self):
        """TC-PRD-073: All required spec sections are defined."""
        from spec.validate_pkg.schemas import SPEC_REQUIRED_SECTIONS

        assert "Overview" in SPEC_REQUIRED_SECTIONS
        assert "Workflow Type" in SPEC_REQUIRED_SECTIONS
        assert "Task Scope" in SPEC_REQUIRED_SECTIONS
        assert "Success Criteria" in SPEC_REQUIRED_SECTIONS

    def test_spec_recommended_sections_defined(self):
        """TC-PRD-074: Recommended spec sections are defined."""
        from spec.validate_pkg.schemas import SPEC_RECOMMENDED_SECTIONS

        assert "Files to Modify" in SPEC_RECOMMENDED_SECTIONS
        assert "QA Acceptance Criteria" in SPEC_RECOMMENDED_SECTIONS


# =============================================================================
# INTEGRATION TESTS
# =============================================================================


class TestFullSpecValidationFlow:
    """
    Integration tests for the complete spec validation flow.
    """

    def test_complete_spec_creation_flow(
        self,
        temp_spec_dir,
        sample_spec_content,
        sample_implementation_plan,
        sample_context,
    ):
        """TC-PRD-080: Complete spec creation and validation flow succeeds."""
        # 1. Write spec.md
        (temp_spec_dir / "spec.md").write_text(sample_spec_content)

        # 2. Write context.json
        with open(temp_spec_dir / "context.json", "w") as f:
            json.dump(sample_context, f)

        # 3. Write implementation_plan.json
        with open(temp_spec_dir / "implementation_plan.json", "w") as f:
            json.dump(sample_implementation_plan, f)

        # 4. Write requirements.json (for prereqs)
        with open(temp_spec_dir / "requirements.json", "w") as f:
            json.dump({"user_request": "Add authentication"}, f)

        # 5. Run full validation
        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(temp_spec_dir)
        results = validator.validate_all()

        # All checkpoints should pass
        for result in results:
            assert result.valid is True, f"{result.checkpoint} failed: {result.errors}"

    def test_spec_validation_order(self, temp_spec_dir):
        """TC-PRD-081: Validation runs in correct order."""
        from spec.validate_pkg.spec_validator import SpecValidator

        validator = SpecValidator(temp_spec_dir)
        results = validator.validate_all()

        checkpoints = [r.checkpoint for r in results]

        # Verify order
        assert checkpoints.index("prereqs") < checkpoints.index("context")
        assert checkpoints.index("context") < checkpoints.index("spec")
        assert checkpoints.index("spec") < checkpoints.index("implementation_plan")
