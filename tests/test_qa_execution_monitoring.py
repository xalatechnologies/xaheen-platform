"""
Test Execution & Monitoring Test Suite (TC-040, TC-041)
========================================================

Comprehensive tests for the QA validation loop, test execution, triaging,
and monitoring system.

User Stories:
- US-QA-001: As a developer, I want automated QA validation of my implementation
- US-QA-002: As the system, I want to detect and track recurring issues
- US-QA-003: As a developer, I want clear test reports with actionable feedback
- US-QA-004: As the system, I want to escalate persistent issues to humans
- US-QA-005: As a developer, I want to see QA progress and iteration history
"""

import json
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# =============================================================================
# TEST FIXTURES
# =============================================================================


@pytest.fixture
def temp_spec_dir():
    """Create a temporary spec directory with realistic structure."""
    with tempfile.TemporaryDirectory() as tmpdir:
        spec_dir = Path(tmpdir) / "001-test-feature"
        spec_dir.mkdir(parents=True)

        # Create implementation_plan.json with completed subtasks
        plan = {
            "phases": [
                {
                    "id": "phase-1",
                    "name": "Implementation",
                    "subtasks": [
                        {"id": "subtask-1", "name": "Create component", "status": "completed"},
                        {"id": "subtask-2", "name": "Add tests", "status": "completed"},
                    ]
                }
            ],
            "status": "completed",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        (spec_dir / "implementation_plan.json").write_text(json.dumps(plan, indent=2))

        # Create spec.md with acceptance criteria
        spec_content = """# Test Feature Spec

## Overview
This is a test feature specification.

## Acceptance Criteria
- User can log in with email and password
- System validates credentials
- Error messages are displayed for invalid input
- Session is maintained after login

## Technical Requirements
- Use secure password hashing
- Implement rate limiting
"""
        (spec_dir / "spec.md").write_text(spec_content)

        yield spec_dir


@pytest.fixture
def temp_project_dir():
    """Create a temporary project directory with test infrastructure."""
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir)

        # Create package.json
        package_json = {
            "name": "test-project",
            "scripts": {
                "test": "vitest",
                "test:e2e": "playwright test",
            },
            "devDependencies": {
                "vitest": "^1.0.0",
                "playwright": "^1.40.0",
            }
        }
        (project_dir / "package.json").write_text(json.dumps(package_json, indent=2))

        # Create vitest.config.ts
        (project_dir / "vitest.config.ts").write_text("export default {}")

        # Create tests directory
        tests_dir = project_dir / "tests"
        tests_dir.mkdir()
        (tests_dir / "example.test.ts").write_text("test('example', () => {})")

        yield project_dir


@pytest.fixture
def sample_issues():
    """Sample QA issues for testing."""
    return [
        {
            "title": "Login validation missing",
            "file": "src/auth/login.ts",
            "line": 42,
            "type": "critical",
            "description": "No validation for empty email field",
        },
        {
            "title": "Error message not displayed",
            "file": "src/components/LoginForm.tsx",
            "line": 85,
            "type": "major",
            "description": "Error state not rendered in UI",
        },
        {
            "title": "Rate limiting not implemented",
            "file": "src/api/auth.ts",
            "line": 15,
            "type": "critical",
            "description": "Missing rate limit middleware",
        },
    ]


@pytest.fixture
def sample_iteration_history(sample_issues):
    """Sample QA iteration history."""
    return [
        {
            "iteration": 1,
            "status": "rejected",
            "timestamp": "2024-01-15T10:00:00+00:00",
            "issues": sample_issues[:2],
            "duration_seconds": 45.5,
        },
        {
            "iteration": 2,
            "status": "rejected",
            "timestamp": "2024-01-15T10:05:00+00:00",
            "issues": [sample_issues[0], sample_issues[2]],  # First issue persists
            "duration_seconds": 38.2,
        },
        {
            "iteration": 3,
            "status": "rejected",
            "timestamp": "2024-01-15T10:10:00+00:00",
            "issues": [sample_issues[0]],  # First issue still persists (recurring!)
            "duration_seconds": 42.1,
        },
    ]


# =============================================================================
# TC-040: Test Execution Tests
# =============================================================================


class TestQASignoffStatus:
    """TC-QA-001 through TC-QA-010: QA sign-off status management."""

    def test_load_implementation_plan(self, temp_spec_dir):
        """TC-QA-001: Load implementation plan successfully."""
        from qa.criteria import load_implementation_plan

        plan = load_implementation_plan(temp_spec_dir)

        assert plan is not None
        assert "phases" in plan
        assert len(plan["phases"]) == 1

    def test_load_implementation_plan_not_found(self, temp_spec_dir):
        """TC-QA-002: Handle missing implementation plan gracefully."""
        from qa.criteria import load_implementation_plan

        (temp_spec_dir / "implementation_plan.json").unlink()
        plan = load_implementation_plan(temp_spec_dir)

        assert plan is None

    def test_save_implementation_plan(self, temp_spec_dir):
        """TC-QA-003: Save implementation plan successfully."""
        from qa.criteria import load_implementation_plan, save_implementation_plan

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "approved"}

        result = save_implementation_plan(temp_spec_dir, plan)

        assert result is True

        # Verify persistence
        reloaded = load_implementation_plan(temp_spec_dir)
        assert reloaded["qa_signoff"]["status"] == "approved"

    def test_get_qa_signoff_status_not_set(self, temp_spec_dir):
        """TC-QA-004: Return None when QA signoff not set."""
        from qa.criteria import get_qa_signoff_status

        status = get_qa_signoff_status(temp_spec_dir)

        assert status is None

    def test_get_qa_signoff_status_approved(self, temp_spec_dir):
        """TC-QA-005: Return approved status correctly."""
        from qa.criteria import (
            get_qa_signoff_status,
            load_implementation_plan,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {
            "status": "approved",
            "qa_session": 3,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        save_implementation_plan(temp_spec_dir, plan)

        status = get_qa_signoff_status(temp_spec_dir)

        assert status["status"] == "approved"
        assert status["qa_session"] == 3

    def test_is_qa_approved_true(self, temp_spec_dir):
        """TC-QA-006: Correctly detect approved status."""
        from qa.criteria import (
            is_qa_approved,
            load_implementation_plan,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "approved"}
        save_implementation_plan(temp_spec_dir, plan)

        assert is_qa_approved(temp_spec_dir) is True

    def test_is_qa_approved_false_when_rejected(self, temp_spec_dir):
        """TC-QA-007: Return False when status is rejected."""
        from qa.criteria import (
            is_qa_approved,
            load_implementation_plan,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "rejected"}
        save_implementation_plan(temp_spec_dir, plan)

        assert is_qa_approved(temp_spec_dir) is False

    def test_is_qa_rejected(self, temp_spec_dir):
        """TC-QA-008: Correctly detect rejected status."""
        from qa.criteria import (
            is_qa_rejected,
            load_implementation_plan,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "rejected"}
        save_implementation_plan(temp_spec_dir, plan)

        assert is_qa_rejected(temp_spec_dir) is True

    def test_get_qa_iteration_count(self, temp_spec_dir):
        """TC-QA-009: Get correct iteration count."""
        from qa.criteria import (
            get_qa_iteration_count,
            load_implementation_plan,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "rejected", "qa_session": 5}
        save_implementation_plan(temp_spec_dir, plan)

        count = get_qa_iteration_count(temp_spec_dir)

        assert count == 5

    def test_is_fixes_applied(self, temp_spec_dir):
        """TC-QA-010: Detect fixes_applied status."""
        from qa.criteria import (
            is_fixes_applied,
            load_implementation_plan,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {
            "status": "fixes_applied",
            "ready_for_qa_revalidation": True,
        }
        save_implementation_plan(temp_spec_dir, plan)

        assert is_fixes_applied(temp_spec_dir) is True


class TestQAReadinessChecks:
    """TC-QA-011 through TC-QA-020: QA readiness and workflow checks."""

    def test_should_run_qa_when_complete(self, temp_spec_dir):
        """TC-QA-011: QA should run when build is complete."""
        from qa.criteria import should_run_qa

        # Default fixture has completed subtasks
        assert should_run_qa(temp_spec_dir) is True

    def test_should_not_run_qa_when_incomplete(self, temp_spec_dir):
        """TC-QA-012: QA should not run when build is incomplete."""
        from qa.criteria import (
            load_implementation_plan,
            save_implementation_plan,
            should_run_qa,
        )

        # Mark subtasks as incomplete
        plan = load_implementation_plan(temp_spec_dir)
        plan["phases"][0]["subtasks"][0]["status"] = "in_progress"
        save_implementation_plan(temp_spec_dir, plan)

        assert should_run_qa(temp_spec_dir) is False

    def test_should_not_run_qa_when_already_approved(self, temp_spec_dir):
        """TC-QA-013: QA should not run when already approved."""
        from qa.criteria import (
            load_implementation_plan,
            save_implementation_plan,
            should_run_qa,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "approved"}
        save_implementation_plan(temp_spec_dir, plan)

        assert should_run_qa(temp_spec_dir) is False

    def test_should_run_fixes_when_rejected(self, temp_spec_dir):
        """TC-QA-014: Fixes should run when QA rejected."""
        from qa.criteria import (
            load_implementation_plan,
            save_implementation_plan,
            should_run_fixes,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "rejected", "qa_session": 1}
        save_implementation_plan(temp_spec_dir, plan)

        assert should_run_fixes(temp_spec_dir) is True

    def test_should_not_run_fixes_at_max_iterations(self, temp_spec_dir):
        """TC-QA-015: Fixes should not run at max iterations."""
        from qa.criteria import (
            load_implementation_plan,
            save_implementation_plan,
            should_run_fixes,
        )
        from qa.loop import MAX_QA_ITERATIONS

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "rejected", "qa_session": MAX_QA_ITERATIONS}
        save_implementation_plan(temp_spec_dir, plan)

        assert should_run_fixes(temp_spec_dir) is False


# =============================================================================
# TC-041: Triaging Tests
# =============================================================================


class TestIterationTracking:
    """TC-QA-021 through TC-QA-030: Iteration history tracking."""

    def test_get_iteration_history_empty(self, temp_spec_dir):
        """TC-QA-021: Return empty list when no history."""
        from qa.report import get_iteration_history

        history = get_iteration_history(temp_spec_dir)

        assert history == []

    def test_record_iteration(self, temp_spec_dir, sample_issues):
        """TC-QA-022: Record iteration to history."""
        from qa.report import get_iteration_history, record_iteration

        result = record_iteration(
            temp_spec_dir,
            iteration=1,
            status="rejected",
            issues=sample_issues,
            duration_seconds=45.5,
        )

        assert result is True

        history = get_iteration_history(temp_spec_dir)
        assert len(history) == 1
        assert history[0]["iteration"] == 1
        assert history[0]["status"] == "rejected"
        assert len(history[0]["issues"]) == 3

    def test_record_multiple_iterations(self, temp_spec_dir, sample_issues):
        """TC-QA-023: Track multiple iterations correctly."""
        from qa.report import get_iteration_history, record_iteration

        # Record multiple iterations
        for i in range(3):
            record_iteration(
                temp_spec_dir,
                iteration=i + 1,
                status="rejected" if i < 2 else "approved",
                issues=sample_issues[:i + 1] if i < 2 else [],
            )

        history = get_iteration_history(temp_spec_dir)

        assert len(history) == 3
        assert history[0]["iteration"] == 1
        assert history[2]["status"] == "approved"

    def test_iteration_stats_updated(self, temp_spec_dir, sample_issues):
        """TC-QA-024: QA stats updated on each iteration."""
        from qa.criteria import load_implementation_plan
        from qa.report import record_iteration

        record_iteration(temp_spec_dir, 1, "rejected", sample_issues)
        record_iteration(temp_spec_dir, 2, "rejected", sample_issues[:1])
        record_iteration(temp_spec_dir, 3, "approved", [])

        plan = load_implementation_plan(temp_spec_dir)
        stats = plan.get("qa_stats", {})

        assert stats["total_iterations"] == 3
        assert stats["last_iteration"] == 3
        assert stats["last_status"] == "approved"


class TestRecurringIssueDetection:
    """TC-QA-031 through TC-QA-040: Recurring issue detection and escalation."""

    def test_normalize_issue_key(self, sample_issues):
        """TC-QA-031: Issue keys are normalized correctly."""
        from qa.report import _normalize_issue_key

        key = _normalize_issue_key(sample_issues[0])

        assert "login validation missing" in key.lower()
        assert "src/auth/login.ts" in key

    def test_issue_similarity_identical(self, sample_issues):
        """TC-QA-032: Identical issues have similarity 1.0."""
        from qa.report import _issue_similarity

        similarity = _issue_similarity(sample_issues[0], sample_issues[0])

        assert similarity == 1.0

    def test_issue_similarity_different(self, sample_issues):
        """TC-QA-033: Different issues have low similarity."""
        from qa.report import _issue_similarity

        similarity = _issue_similarity(sample_issues[0], sample_issues[2])

        assert similarity < 0.5

    def test_has_recurring_issues_false(self, sample_issues):
        """TC-QA-034: No recurring issues with fresh history."""
        from qa.report import has_recurring_issues

        # Only one iteration
        history = [
            {"iteration": 1, "status": "rejected", "issues": sample_issues}
        ]

        has_recurring, recurring = has_recurring_issues(sample_issues, history)

        assert has_recurring is False
        assert recurring == []

    def test_has_recurring_issues_true(self, sample_issues, sample_iteration_history):
        """TC-QA-035: Detect recurring issues correctly."""
        from qa.report import has_recurring_issues

        # The first issue appears in all 3 iterations
        current_issues = [sample_issues[0]]

        has_recurring, recurring = has_recurring_issues(
            current_issues,
            sample_iteration_history,
        )

        assert has_recurring is True
        assert len(recurring) == 1
        assert recurring[0]["occurrence_count"] >= 3

    def test_get_recurring_issue_summary(self, sample_iteration_history):
        """TC-QA-036: Generate correct issue summary."""
        from qa.report import get_recurring_issue_summary

        summary = get_recurring_issue_summary(sample_iteration_history)

        assert summary["total_issues"] > 0
        assert summary["unique_issues"] <= summary["total_issues"]
        assert len(summary["most_common"]) <= 5
        assert summary["iterations_rejected"] == 3
        assert summary["iterations_approved"] == 0


class TestNoTestProjectHandling:
    """TC-QA-041 through TC-QA-050: Projects without test infrastructure."""

    def test_is_no_test_project_false(self, temp_spec_dir, temp_project_dir):
        """TC-QA-041: Detect project with test infrastructure."""
        from qa.report import is_no_test_project

        # temp_project_dir has vitest.config.ts
        result = is_no_test_project(temp_spec_dir, temp_project_dir)

        assert result is False

    def test_is_no_test_project_true(self, temp_spec_dir):
        """TC-QA-042: Detect project without test infrastructure."""
        from qa.report import is_no_test_project

        # Create empty project dir
        with tempfile.TemporaryDirectory() as tmpdir:
            project_dir = Path(tmpdir)
            (project_dir / "package.json").write_text('{"name": "test"}')

            result = is_no_test_project(temp_spec_dir, project_dir)

            assert result is True

    def test_check_test_discovery_none(self, temp_spec_dir):
        """TC-QA-043: Return None when no discovery file."""
        from qa.report import check_test_discovery

        result = check_test_discovery(temp_spec_dir)

        assert result is None

    def test_check_test_discovery_with_file(self, temp_spec_dir):
        """TC-QA-044: Load test discovery from file."""
        from qa.report import check_test_discovery

        discovery = {
            "frameworks": ["vitest", "playwright"],
            "test_commands": ["npm test", "npm run test:e2e"],
        }
        (temp_spec_dir / "test_discovery.json").write_text(json.dumps(discovery))

        result = check_test_discovery(temp_spec_dir)

        assert result is not None
        assert "vitest" in result["frameworks"]

    def test_create_manual_test_plan(self, temp_spec_dir):
        """TC-QA-045: Create manual test plan for no-test projects."""
        from qa.report import create_manual_test_plan

        plan_path = create_manual_test_plan(temp_spec_dir, "test-feature")

        assert plan_path.exists()
        content = plan_path.read_text()
        assert "Manual Test Plan" in content
        assert "Acceptance Criteria Verification" in content
        # Should include criteria from spec.md
        assert "log in with email" in content.lower() or "[ ]" in content


class TestEscalation:
    """TC-QA-051 through TC-QA-060: Human escalation handling."""

    @pytest.mark.asyncio
    async def test_escalate_to_human(self, temp_spec_dir, sample_issues, sample_iteration_history):
        """TC-QA-051: Create escalation file for recurring issues."""
        from qa.criteria import load_implementation_plan, save_implementation_plan
        from qa.report import escalate_to_human

        # Set up iteration history
        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_iteration_history"] = sample_iteration_history
        save_implementation_plan(temp_spec_dir, plan)

        recurring_issues = [
            {**sample_issues[0], "occurrence_count": 3}
        ]

        await escalate_to_human(temp_spec_dir, recurring_issues, iteration=4)

        escalation_file = temp_spec_dir / "QA_ESCALATION.md"
        assert escalation_file.exists()

        content = escalation_file.read_text()
        assert "Human Intervention Required" in content
        assert "Recurring Issues" in content
        assert "Login validation missing" in content


class TestQAStatusDisplay:
    """TC-QA-061 through TC-QA-070: QA status display and reporting."""

    def test_print_qa_status_not_started(self, temp_spec_dir, capsys):
        """TC-QA-061: Display 'Not started' when no QA."""
        from qa.criteria import print_qa_status

        print_qa_status(temp_spec_dir)
        captured = capsys.readouterr()

        assert "Not started" in captured.out

    def test_print_qa_status_approved(self, temp_spec_dir, capsys):
        """TC-QA-062: Display approved status correctly."""
        from qa.criteria import (
            load_implementation_plan,
            print_qa_status,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {
            "status": "approved",
            "qa_session": 2,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tests_passed": {"unit": "10/10", "integration": "5/5", "e2e": "3/3"},
        }
        save_implementation_plan(temp_spec_dir, plan)

        print_qa_status(temp_spec_dir)
        captured = capsys.readouterr()

        assert "APPROVED" in captured.out
        assert "10/10" in captured.out

    def test_print_qa_status_rejected(self, temp_spec_dir, sample_issues, capsys):
        """TC-QA-063: Display rejected status with issues."""
        from qa.criteria import (
            load_implementation_plan,
            print_qa_status,
            save_implementation_plan,
        )

        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {
            "status": "rejected",
            "qa_session": 1,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "issues_found": sample_issues,
        }
        save_implementation_plan(temp_spec_dir, plan)

        print_qa_status(temp_spec_dir)
        captured = capsys.readouterr()

        assert "REJECTED" in captured.out
        assert "Issues Found: 3" in captured.out


# =============================================================================
# Integration Tests: Full QA Workflow
# =============================================================================


class TestQAWorkflowIntegration:
    """TC-QA-071 through TC-QA-080: Full QA workflow integration."""

    def test_complete_qa_cycle(self, temp_spec_dir, sample_issues):
        """TC-QA-071: Complete QA cycle from rejection to approval."""
        from qa.criteria import (
            get_qa_iteration_count,
            is_qa_approved,
            load_implementation_plan,
            save_implementation_plan,
        )
        from qa.report import get_iteration_history, record_iteration

        # Iteration 1: Rejected with issues
        record_iteration(temp_spec_dir, 1, "rejected", sample_issues)
        plan = load_implementation_plan(temp_spec_dir)
        plan["qa_signoff"] = {"status": "rejected", "qa_session": 1}
        save_implementation_plan(temp_spec_dir, plan)

        assert is_qa_approved(temp_spec_dir) is False
        assert get_qa_iteration_count(temp_spec_dir) == 1

        # Iteration 2: Still rejected (fewer issues)
        record_iteration(temp_spec_dir, 2, "rejected", sample_issues[:1])
        plan["qa_signoff"] = {"status": "rejected", "qa_session": 2}
        save_implementation_plan(temp_spec_dir, plan)

        assert get_qa_iteration_count(temp_spec_dir) == 2

        # Iteration 3: Approved
        record_iteration(temp_spec_dir, 3, "approved", [])
        plan["qa_signoff"] = {
            "status": "approved",
            "qa_session": 3,
            "tests_passed": {"unit": "10/10"},
        }
        save_implementation_plan(temp_spec_dir, plan)

        assert is_qa_approved(temp_spec_dir) is True
        assert len(get_iteration_history(temp_spec_dir)) == 3

    def test_escalation_on_recurring_issues(self, temp_spec_dir, sample_issues):
        """TC-QA-072: Escalate when same issue recurs 3+ times."""
        from qa.criteria import load_implementation_plan, save_implementation_plan
        from qa.report import get_iteration_history, has_recurring_issues, record_iteration

        # Record 3 iterations with the same issue
        recurring_issue = sample_issues[0]
        for i in range(3):
            record_iteration(temp_spec_dir, i + 1, "rejected", [recurring_issue])

        history = get_iteration_history(temp_spec_dir)
        has_recurring, recurring = has_recurring_issues([recurring_issue], history)

        assert has_recurring is True
        assert recurring[0]["occurrence_count"] >= 3


# =============================================================================
# Error Handling Tests
# =============================================================================


class TestQAErrorHandling:
    """TC-QA-081 through TC-QA-090: Error handling and edge cases."""

    def test_malformed_implementation_plan(self, temp_spec_dir):
        """TC-QA-081: Handle malformed JSON gracefully."""
        from qa.criteria import load_implementation_plan

        (temp_spec_dir / "implementation_plan.json").write_text("{ invalid json }")

        plan = load_implementation_plan(temp_spec_dir)

        assert plan is None

    def test_missing_qa_fields(self, temp_spec_dir):
        """TC-QA-082: Handle missing QA fields gracefully."""
        from qa.criteria import get_qa_iteration_count, is_qa_approved

        # Empty qa_signoff
        plan = {"phases": [], "qa_signoff": {}}
        (temp_spec_dir / "implementation_plan.json").write_text(json.dumps(plan))

        assert is_qa_approved(temp_spec_dir) is False
        assert get_qa_iteration_count(temp_spec_dir) == 0

    def test_empty_issues_list(self, temp_spec_dir):
        """TC-QA-083: Handle empty issues list."""
        from qa.report import record_iteration

        result = record_iteration(temp_spec_dir, 1, "approved", [])

        assert result is True

    def test_concurrent_plan_updates(self, temp_spec_dir):
        """TC-QA-084: Handle concurrent updates safely."""
        from qa.criteria import load_implementation_plan, save_implementation_plan

        # Simulate concurrent reads
        plan1 = load_implementation_plan(temp_spec_dir)
        plan2 = load_implementation_plan(temp_spec_dir)

        # Both modify
        plan1["qa_signoff"] = {"status": "approved"}
        plan2["qa_signoff"] = {"status": "rejected"}

        # Last write wins (expected behavior)
        save_implementation_plan(temp_spec_dir, plan1)
        save_implementation_plan(temp_spec_dir, plan2)

        final = load_implementation_plan(temp_spec_dir)
        assert final["qa_signoff"]["status"] == "rejected"


# =============================================================================
# Data Integrity Tests
# =============================================================================


class TestQADataIntegrity:
    """TC-QA-091 through TC-QA-100: Data integrity validation."""

    def test_timestamps_are_iso_format(self, temp_spec_dir, sample_issues):
        """TC-QA-091: All timestamps use ISO format."""
        from qa.report import get_iteration_history, record_iteration

        record_iteration(temp_spec_dir, 1, "rejected", sample_issues)

        history = get_iteration_history(temp_spec_dir)
        timestamp = history[0]["timestamp"]

        # Should be parseable as ISO timestamp
        parsed = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        assert parsed.tzinfo is not None

    def test_issue_types_preserved(self, temp_spec_dir, sample_issues):
        """TC-QA-092: Issue types are preserved through storage."""
        from qa.report import get_iteration_history, record_iteration

        record_iteration(temp_spec_dir, 1, "rejected", sample_issues)

        history = get_iteration_history(temp_spec_dir)
        stored_issues = history[0]["issues"]

        assert stored_issues[0]["type"] == "critical"
        assert stored_issues[1]["type"] == "major"

    def test_duration_tracking_accuracy(self, temp_spec_dir):
        """TC-QA-093: Duration is tracked accurately."""
        from qa.report import get_iteration_history, record_iteration

        record_iteration(
            temp_spec_dir,
            iteration=1,
            status="rejected",
            issues=[],
            duration_seconds=123.456,
        )

        history = get_iteration_history(temp_spec_dir)

        assert history[0]["duration_seconds"] == 123.46  # Rounded to 2 decimals


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
