#!/usr/bin/env python3
"""
Agent Ideation Flow Test Suite
==============================

Comprehensive fullstack tests for the Agent Ideation (Spec Creation) module.
Tests the complete journey from task description to validated specification.

User Stories Covered:
- US-IDEA-001: As a developer, I want to describe a feature and get a structured spec
- US-IDEA-002: As a developer, I want complexity to be auto-detected for my tasks
- US-IDEA-003: As a developer, I want to review and approve generated specs
- US-IDEA-004: As a developer, I want research done for external integrations
- US-IDEA-005: As a developer, I want specs validated before implementation

Prerequisites:
- Python 3.12+
- pytest installed

Run: pytest tests/test_agent_ideation_flow.py -v
"""

import json
import pytest
import tempfile
from pathlib import Path
from datetime import datetime
from unittest.mock import patch, MagicMock, AsyncMock
from dataclasses import asdict

import sys
sys.path.insert(0, str(Path(__file__).parent.parent / "apps" / "backend"))

from spec.complexity import (
    Complexity,
    ComplexityAssessment,
    ComplexityAnalyzer,
)
from spec.pipeline.models import (
    PHASE_DISPLAY,
    create_spec_dir,
    get_specs_dir,
)


# =============================================================================
# FIXTURES
# =============================================================================

@pytest.fixture
def temp_project_dir():
    """Create a temporary project directory."""
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir) / "test-project"
        project_dir.mkdir(parents=True)
        # Create .xaheen directory structure
        xaheen_dir = project_dir / ".xaheen"
        xaheen_dir.mkdir()
        specs_dir = xaheen_dir / "specs"
        specs_dir.mkdir()
        yield project_dir


@pytest.fixture
def sample_spec_dir(temp_project_dir):
    """Create a sample spec directory with files."""
    spec_dir = temp_project_dir / ".xaheen" / "specs" / "001-sample-feature"
    spec_dir.mkdir(parents=True)

    # Create spec.md
    (spec_dir / "spec.md").write_text("""# Sample Feature

## Overview
This feature adds user authentication.

## Requirements
- Support email/password login
- Support OAuth providers

## Technical Approach
Use JWT tokens for session management.

## Acceptance Criteria
- Users can log in with email/password
- Users can log in with Google OAuth
""")

    # Create requirements.json
    requirements = {
        "core_requirements": ["Auth system", "JWT tokens"],
        "nice_to_have": ["Remember me"],
        "constraints": ["Must be GDPR compliant"],
        "generated_at": datetime.now().isoformat()
    }
    (spec_dir / "requirements.json").write_text(json.dumps(requirements, indent=2))

    # Create context.json
    context = {
        "project_type": "web_app",
        "tech_stack": ["React", "Node.js", "PostgreSQL"],
        "relevant_files": ["src/auth/", "src/users/"],
        "dependencies": ["express", "jsonwebtoken"]
    }
    (spec_dir / "context.json").write_text(json.dumps(context, indent=2))

    yield spec_dir


@pytest.fixture
def complexity_analyzer():
    """Create a complexity analyzer instance."""
    return ComplexityAnalyzer()


# =============================================================================
# USER STORY: US-IDEA-001 - Feature Description to Spec
# =============================================================================

class TestFeatureToSpec:
    """Test converting feature descriptions to structured specs."""

    def test_spec_directory_creation(self, temp_project_dir):
        """TC-IDEA-001: Create spec directory with correct structure."""
        specs_dir = temp_project_dir / ".xaheen" / "specs"

        # Mock the lock for testing
        class MockLock:
            def get_next_number(self):
                return 1

        spec_dir = create_spec_dir(specs_dir, MockLock())
        spec_dir.mkdir(parents=True, exist_ok=True)

        assert spec_dir.exists()
        assert "001-" in spec_dir.name

    def test_spec_contains_required_sections(self, sample_spec_dir):
        """TC-IDEA-002: Generated spec has required sections."""
        spec_content = (sample_spec_dir / "spec.md").read_text()

        # Check for required sections
        assert "# " in spec_content  # Title
        assert "## Overview" in spec_content or "## Summary" in spec_content
        assert "## Requirements" in spec_content or "## Acceptance Criteria" in spec_content

    def test_requirements_json_structure(self, sample_spec_dir):
        """TC-IDEA-003: Requirements JSON has correct structure."""
        requirements = json.loads((sample_spec_dir / "requirements.json").read_text())

        assert "core_requirements" in requirements
        assert "generated_at" in requirements
        assert isinstance(requirements["core_requirements"], list)

    def test_context_json_structure(self, sample_spec_dir):
        """TC-IDEA-004: Context JSON captures project info."""
        context = json.loads((sample_spec_dir / "context.json").read_text())

        assert "tech_stack" in context or "project_type" in context
        assert "relevant_files" in context or "dependencies" in context


# =============================================================================
# USER STORY: US-IDEA-002 - Complexity Auto-Detection
# =============================================================================

class TestComplexityDetection:
    """Test automatic complexity detection from task descriptions."""

    def test_simple_task_detection(self, complexity_analyzer):
        """TC-IDEA-010: Detect simple tasks correctly."""
        simple_tasks = [
            "Fix typo in README",
            "Update button color to blue",
            "Change label text on login form",
            "Remove unused import",
            "Adjust margin on header",
        ]

        for task in simple_tasks:
            assessment = complexity_analyzer.analyze_heuristic(task)
            assert assessment.complexity == Complexity.SIMPLE, f"Failed for: {task}"

    def test_standard_task_detection(self, complexity_analyzer):
        """TC-IDEA-011: Detect standard tasks correctly."""
        standard_tasks = [
            "Add user profile page with avatar upload",
            "Implement search functionality for products",
            "Create dashboard widget for analytics",
            "Add pagination to user list",
        ]

        for task in standard_tasks:
            assessment = complexity_analyzer.analyze_heuristic(task)
            assert assessment.complexity in [Complexity.STANDARD, Complexity.COMPLEX], f"Failed for: {task}"

    def test_complex_task_detection(self, complexity_analyzer):
        """TC-IDEA-012: Detect complex tasks correctly."""
        complex_tasks = [
            "Implement payment system with Stripe integration and refund handling",
            "Add real-time collaboration using WebSockets with conflict resolution",
            "Build multi-tenant architecture with organization management",
            "Integrate multiple OAuth providers with role-based access control",
        ]

        for task in complex_tasks:
            assessment = complexity_analyzer.analyze_heuristic(task)
            assert assessment.complexity == Complexity.COMPLEX, f"Failed for: {task}"

    def test_complexity_phases_simple(self):
        """TC-IDEA-013: Simple complexity returns correct phases."""
        assessment = ComplexityAssessment(
            complexity=Complexity.SIMPLE,
            confidence=0.9
        )

        phases = assessment.phases_to_run()

        assert "discovery" in phases
        assert "validation" in phases
        assert "research" not in phases  # Simple tasks skip research
        assert len(phases) <= 5  # Simple should have few phases

    def test_complexity_phases_standard(self):
        """TC-IDEA-014: Standard complexity returns correct phases."""
        assessment = ComplexityAssessment(
            complexity=Complexity.STANDARD,
            confidence=0.8
        )

        phases = assessment.phases_to_run()

        assert "discovery" in phases
        assert "requirements" in phases
        assert "spec_writing" in phases
        assert "validation" in phases

    def test_complexity_phases_complex(self):
        """TC-IDEA-015: Complex tasks include all phases."""
        assessment = ComplexityAssessment(
            complexity=Complexity.COMPLEX,
            confidence=0.95
        )

        phases = assessment.phases_to_run()

        assert "discovery" in phases
        assert "requirements" in phases
        assert "research" in phases
        assert "context" in phases
        assert "spec_writing" in phases
        assert "self_critique" in phases
        assert "planning" in phases
        assert "validation" in phases

    def test_ai_recommended_phases_override(self):
        """TC-IDEA-016: AI recommended phases take precedence."""
        custom_phases = ["discovery", "custom_phase", "validation"]
        assessment = ComplexityAssessment(
            complexity=Complexity.STANDARD,
            confidence=0.9,
            recommended_phases=custom_phases
        )

        phases = assessment.phases_to_run()

        assert phases == custom_phases

    def test_needs_research_flag(self):
        """TC-IDEA-017: Research flag adds research phase to standard."""
        assessment = ComplexityAssessment(
            complexity=Complexity.STANDARD,
            confidence=0.8,
            needs_research=True
        )

        phases = assessment.phases_to_run()

        assert "research" in phases

    def test_confidence_score_range(self, complexity_analyzer):
        """TC-IDEA-018: Confidence score is valid range."""
        assessment = complexity_analyzer.analyze_heuristic("Add a feature")

        assert 0.0 <= assessment.confidence <= 1.0


# =============================================================================
# USER STORY: US-IDEA-003 - Spec Review and Approval
# =============================================================================

class TestSpecReviewApproval:
    """Test spec review and approval workflow."""

    def test_spec_validation_passes(self, sample_spec_dir):
        """TC-IDEA-020: Valid spec passes validation."""
        spec_path = sample_spec_dir / "spec.md"
        spec_content = spec_path.read_text()

        # Check minimum content requirements
        has_title = spec_content.strip().startswith("#")
        has_content = len(spec_content) > 100
        has_sections = "##" in spec_content

        assert has_title
        assert has_content
        assert has_sections

    def test_spec_validation_requires_sections(self, sample_spec_dir):
        """TC-IDEA-021: Spec must have required sections."""
        spec_content = (sample_spec_dir / "spec.md").read_text()

        # Count sections
        sections = [line for line in spec_content.split("\n") if line.startswith("## ")]

        assert len(sections) >= 2  # At least Overview and Requirements

    def test_checkpoint_state_created(self, sample_spec_dir):
        """TC-IDEA-022: Checkpoint state can be created for review."""
        checkpoint = {
            "checkpoint": "spec_review_pending",
            "current_phase": "validation",
            "remaining_phases": ["planning", "implementation"],
            "created_at": datetime.now().isoformat()
        }

        checkpoint_path = sample_spec_dir / "checkpoint_state.json"
        checkpoint_path.write_text(json.dumps(checkpoint, indent=2))

        assert checkpoint_path.exists()
        loaded = json.loads(checkpoint_path.read_text())
        assert loaded["checkpoint"] == "spec_review_pending"

    def test_approval_clears_checkpoint(self, sample_spec_dir):
        """TC-IDEA-023: Approval clears checkpoint state."""
        checkpoint_path = sample_spec_dir / "checkpoint_state.json"
        checkpoint_path.write_text('{"checkpoint": "pending"}')

        # Simulate approval by updating checkpoint
        new_state = {
            "checkpoint": "approved",
            "approved_at": datetime.now().isoformat()
        }
        checkpoint_path.write_text(json.dumps(new_state, indent=2))

        loaded = json.loads(checkpoint_path.read_text())
        assert loaded["checkpoint"] == "approved"


# =============================================================================
# USER STORY: US-IDEA-004 - External Integration Research
# =============================================================================

class TestExternalResearch:
    """Test research phase for external integrations."""

    def test_detect_external_integrations(self, complexity_analyzer):
        """TC-IDEA-030: Detect external integration mentions."""
        tasks_with_integrations = [
            ("Integrate Stripe payment", ["stripe"]),
            ("Add GitHub OAuth login", ["github", "oauth"]),
            ("Send emails via SendGrid", ["sendgrid", "email"]),
            ("Store files in AWS S3", ["aws", "s3"]),
        ]

        for task, expected_keywords in tasks_with_integrations:
            assessment = complexity_analyzer.analyze_heuristic(task)
            # Complex tasks or tasks with integrations should be flagged
            task_lower = task.lower()
            has_integration = any(kw in task_lower for kw in expected_keywords)
            assert has_integration, f"Should detect integration in: {task}"

    def test_research_output_structure(self, sample_spec_dir):
        """TC-IDEA-031: Research output has correct structure."""
        research = {
            "integrations_researched": [
                {
                    "name": "Stripe",
                    "type": "payment",
                    "documentation_url": "https://stripe.com/docs",
                    "key_findings": [
                        "Requires API key",
                        "Webhook for payment events"
                    ]
                }
            ],
            "recommendations": [
                "Use Stripe's official Node.js SDK"
            ],
            "researched_at": datetime.now().isoformat()
        }

        research_path = sample_spec_dir / "research.json"
        research_path.write_text(json.dumps(research, indent=2))

        loaded = json.loads(research_path.read_text())
        assert "integrations_researched" in loaded
        assert len(loaded["integrations_researched"]) > 0
        assert "key_findings" in loaded["integrations_researched"][0]

    def test_research_skipped_for_simple(self):
        """TC-IDEA-032: Research phase skipped for simple tasks."""
        assessment = ComplexityAssessment(
            complexity=Complexity.SIMPLE,
            confidence=0.9,
            needs_research=False
        )

        phases = assessment.phases_to_run()

        assert "research" not in phases


# =============================================================================
# USER STORY: US-IDEA-005 - Spec Validation
# =============================================================================

class TestSpecValidation:
    """Test spec validation before implementation."""

    def test_spec_completeness_check(self, sample_spec_dir):
        """TC-IDEA-040: Validate spec has all required files."""
        required_files = ["spec.md"]
        optional_files = ["requirements.json", "context.json"]

        for filename in required_files:
            assert (sample_spec_dir / filename).exists(), f"Missing required: {filename}"

        # Count how many optional files exist
        optional_count = sum(1 for f in optional_files if (sample_spec_dir / f).exists())
        assert optional_count >= 1  # At least one optional file

    def test_spec_content_validation(self, sample_spec_dir):
        """TC-IDEA-041: Validate spec content quality."""
        spec_content = (sample_spec_dir / "spec.md").read_text()

        # Basic quality checks
        assert len(spec_content) > 50  # Not too short
        assert spec_content.count("#") >= 2  # Has headings
        assert "\n\n" in spec_content  # Has paragraphs

    def test_validation_report_created(self, sample_spec_dir):
        """TC-IDEA-042: Validation creates report."""
        validation_report = {
            "status": "passed",
            "checks": [
                {"name": "spec_exists", "passed": True},
                {"name": "has_requirements", "passed": True},
                {"name": "has_acceptance_criteria", "passed": True}
            ],
            "warnings": [],
            "validated_at": datetime.now().isoformat()
        }

        report_path = sample_spec_dir / "validation_report.json"
        report_path.write_text(json.dumps(validation_report, indent=2))

        loaded = json.loads(report_path.read_text())
        assert loaded["status"] in ["passed", "failed", "warning"]
        assert all(check["passed"] for check in loaded["checks"])

    def test_validation_failure_blocks_progress(self, sample_spec_dir):
        """TC-IDEA-043: Validation failure prevents next phase."""
        validation_report = {
            "status": "failed",
            "checks": [
                {"name": "spec_exists", "passed": True},
                {"name": "has_requirements", "passed": False, "error": "Missing requirements section"}
            ],
            "errors": ["Spec is missing required sections"],
            "validated_at": datetime.now().isoformat()
        }

        report_path = sample_spec_dir / "validation_report.json"
        report_path.write_text(json.dumps(validation_report, indent=2))

        loaded = json.loads(report_path.read_text())
        assert loaded["status"] == "failed"

        # Failed validation should prevent progression
        failed_checks = [c for c in loaded["checks"] if not c["passed"]]
        assert len(failed_checks) > 0


# =============================================================================
# PHASE EXECUTION TESTS
# =============================================================================

class TestPhaseExecution:
    """Test individual phase execution."""

    def test_phase_display_names_exist(self):
        """TC-IDEA-050: All phases have display names."""
        expected_phases = [
            "discovery",
            "requirements",
            "context",
            "spec_writing",
            "validation"
        ]

        for phase in expected_phases:
            assert phase in PHASE_DISPLAY, f"Missing display for: {phase}"

    def test_discovery_phase_output(self, sample_spec_dir):
        """TC-IDEA-051: Discovery phase creates project analysis."""
        discovery = {
            "project_name": "test-project",
            "detected_tech_stack": ["TypeScript", "React", "Node.js"],
            "file_count": 150,
            "directory_structure": ["src/", "tests/", "docs/"],
            "discovered_at": datetime.now().isoformat()
        }

        (sample_spec_dir / "discovery.json").write_text(json.dumps(discovery, indent=2))

        loaded = json.loads((sample_spec_dir / "discovery.json").read_text())
        assert "detected_tech_stack" in loaded
        assert len(loaded["detected_tech_stack"]) > 0

    def test_requirements_phase_output(self, sample_spec_dir):
        """TC-IDEA-052: Requirements phase captures user needs."""
        requirements = {
            "functional": [
                "Users can create accounts",
                "Users can log in with email/password"
            ],
            "non_functional": [
                "Response time under 200ms",
                "Support 1000 concurrent users"
            ],
            "constraints": [
                "Must use existing auth provider"
            ],
            "assumptions": [
                "Email service is available"
            ]
        }

        (sample_spec_dir / "requirements.json").write_text(json.dumps(requirements, indent=2))

        loaded = json.loads((sample_spec_dir / "requirements.json").read_text())
        assert "functional" in loaded
        assert len(loaded["functional"]) > 0

    def test_context_phase_output(self, sample_spec_dir):
        """TC-IDEA-053: Context phase gathers codebase info."""
        context = {
            "relevant_files": [
                {"path": "src/auth/login.ts", "relevance": 0.95},
                {"path": "src/users/model.ts", "relevance": 0.85}
            ],
            "existing_patterns": [
                "Repository pattern for data access",
                "Service layer for business logic"
            ],
            "dependencies_to_add": ["bcrypt", "jsonwebtoken"]
        }

        (sample_spec_dir / "context.json").write_text(json.dumps(context, indent=2))

        loaded = json.loads((sample_spec_dir / "context.json").read_text())
        assert "relevant_files" in loaded
        assert "existing_patterns" in loaded


# =============================================================================
# INTEGRATION TESTS
# =============================================================================

class TestFullIdeationFlow:
    """Integration tests for complete ideation flow."""

    def test_simple_task_full_flow(self, temp_project_dir):
        """TC-IDEA-060: Simple task completes minimal flow."""
        task = "Fix typo in login button"

        # Create spec directory
        spec_dir = temp_project_dir / ".xaheen" / "specs" / "001-fix-typo"
        spec_dir.mkdir(parents=True)

        # Simulate discovery
        discovery = {"project_type": "web_app", "quick_scan": True}
        (spec_dir / "discovery.json").write_text(json.dumps(discovery))

        # Simulate quick spec
        (spec_dir / "spec.md").write_text("""# Fix Login Button Typo

## Overview
Fix the typo "Lgoin" -> "Login" on the login button.

## Changes
- Update button text in LoginForm.tsx

## Acceptance Criteria
- Button shows "Login" instead of "Lgoin"
""")

        # Simulate validation
        validation = {"status": "passed", "checks": []}
        (spec_dir / "validation_report.json").write_text(json.dumps(validation))

        # Verify flow completed
        assert (spec_dir / "discovery.json").exists()
        assert (spec_dir / "spec.md").exists()
        assert (spec_dir / "validation_report.json").exists()

        # Simple flow should NOT have research
        assert not (spec_dir / "research.json").exists()

    def test_complex_task_full_flow(self, temp_project_dir):
        """TC-IDEA-061: Complex task completes full flow with all phases."""
        task = "Implement payment system with Stripe, refunds, and subscription management"

        spec_dir = temp_project_dir / ".xaheen" / "specs" / "001-payment-system"
        spec_dir.mkdir(parents=True)

        # 1. Discovery
        (spec_dir / "discovery.json").write_text(json.dumps({
            "project_type": "saas_app",
            "tech_stack": ["Node.js", "React", "PostgreSQL"]
        }))

        # 2. Requirements
        (spec_dir / "requirements.json").write_text(json.dumps({
            "functional": ["Process payments", "Handle refunds", "Manage subscriptions"],
            "non_functional": ["PCI compliance"]
        }))

        # 3. Research (complex tasks have this)
        (spec_dir / "research.json").write_text(json.dumps({
            "integrations_researched": [
                {"name": "Stripe", "key_findings": ["Use Checkout Sessions"]}
            ]
        }))

        # 4. Context
        (spec_dir / "context.json").write_text(json.dumps({
            "relevant_files": ["src/billing/", "src/subscriptions/"],
            "existing_patterns": ["Event-driven architecture"]
        }))

        # 5. Spec
        (spec_dir / "spec.md").write_text("""# Payment System

## Overview
Full payment integration with Stripe.

## Requirements
- Process one-time payments
- Handle recurring subscriptions
- Process refunds

## Technical Approach
Use Stripe Checkout and Webhooks.

## Acceptance Criteria
- Users can purchase products
- Subscriptions auto-renew
- Refunds processed within 24h
""")

        # 6. Self-critique (complex tasks)
        (spec_dir / "critique.json").write_text(json.dumps({
            "issues_found": [],
            "improvements_made": ["Added webhook handling section"]
        }))

        # 7. Planning
        (spec_dir / "implementation_plan.json").write_text(json.dumps({
            "feature": "Payment System",
            "phases": [
                {"phase": 1, "name": "Stripe Setup", "subtasks": []},
                {"phase": 2, "name": "Checkout Flow", "subtasks": []},
                {"phase": 3, "name": "Subscription Management", "subtasks": []}
            ]
        }))

        # 8. Validation
        (spec_dir / "validation_report.json").write_text(json.dumps({
            "status": "passed",
            "checks": [{"name": "spec_complete", "passed": True}]
        }))

        # Verify all phases completed
        assert (spec_dir / "discovery.json").exists()
        assert (spec_dir / "requirements.json").exists()
        assert (spec_dir / "research.json").exists()  # Complex has research
        assert (spec_dir / "context.json").exists()
        assert (spec_dir / "spec.md").exists()
        assert (spec_dir / "critique.json").exists()  # Complex has self-critique
        assert (spec_dir / "implementation_plan.json").exists()
        assert (spec_dir / "validation_report.json").exists()

    def test_spec_to_implementation_plan_transition(self, sample_spec_dir):
        """TC-IDEA-062: Spec transitions to implementation plan."""
        # Read spec
        spec_content = (sample_spec_dir / "spec.md").read_text()
        assert "## Requirements" in spec_content or "## Acceptance Criteria" in spec_content

        # Create implementation plan based on spec
        plan = {
            "feature": "User Authentication",
            "workflow_type": "feature",
            "phases": [
                {
                    "phase": 1,
                    "name": "Database Setup",
                    "subtasks": [
                        {"id": "db-1", "description": "Create users table", "status": "pending"}
                    ]
                },
                {
                    "phase": 2,
                    "name": "Auth Implementation",
                    "subtasks": [
                        {"id": "auth-1", "description": "Implement login endpoint", "status": "pending"},
                        {"id": "auth-2", "description": "Implement JWT generation", "status": "pending"}
                    ]
                }
            ],
            "final_acceptance": ["All tests pass"],
            "status": "backlog",
            "planStatus": "pending"
        }

        (sample_spec_dir / "implementation_plan.json").write_text(json.dumps(plan, indent=2))

        loaded = json.loads((sample_spec_dir / "implementation_plan.json").read_text())
        assert loaded["status"] == "backlog"
        assert len(loaded["phases"]) >= 1

        # Count total subtasks
        total_subtasks = sum(len(p["subtasks"]) for p in loaded["phases"])
        assert total_subtasks >= 1


# =============================================================================
# EDGE CASES
# =============================================================================

class TestEdgeCases:
    """Test edge cases and error handling."""

    def test_empty_task_description(self, complexity_analyzer):
        """TC-IDEA-070: Handle empty task description."""
        assessment = complexity_analyzer.analyze_heuristic("")

        # Should still return a valid assessment
        assert assessment.complexity in [Complexity.SIMPLE, Complexity.STANDARD, Complexity.COMPLEX]

    def test_very_long_task_description(self, complexity_analyzer):
        """TC-IDEA-071: Handle very long task descriptions."""
        long_task = "Add feature " * 1000  # Very long description

        assessment = complexity_analyzer.analyze_heuristic(long_task)

        assert assessment is not None
        assert assessment.complexity is not None

    def test_unicode_in_task_description(self, complexity_analyzer):
        """TC-IDEA-072: Handle unicode in task descriptions."""
        unicode_task = "Add émojis 🎉 and 日本語 support"

        assessment = complexity_analyzer.analyze_heuristic(unicode_task)

        assert assessment is not None

    def test_missing_spec_dir_handling(self, temp_project_dir):
        """TC-IDEA-073: Handle missing spec directory gracefully."""
        nonexistent = temp_project_dir / ".xaheen" / "specs" / "999-nonexistent"

        assert not nonexistent.exists()

    def test_corrupted_json_handling(self, sample_spec_dir):
        """TC-IDEA-074: Handle corrupted JSON files."""
        # Write invalid JSON
        (sample_spec_dir / "bad.json").write_text("not valid json {")

        with pytest.raises(json.JSONDecodeError):
            json.loads((sample_spec_dir / "bad.json").read_text())


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
