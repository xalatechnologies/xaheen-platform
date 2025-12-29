#!/usr/bin/env python3
"""
Clarification Questions System Tests
=====================================

Tests for the pre-build clarification questions feature including:
- ClarificationPhaseMixin functionality
- Orchestrator checkpoint/resume logic
- Clarification question generation and storage
"""

import json
import pytest
from pathlib import Path
from unittest.mock import MagicMock, AsyncMock, patch
from datetime import datetime


# =============================================================================
# FIXTURES
# =============================================================================

@pytest.fixture
def clarification_spec_dir(spec_dir: Path) -> Path:
    """Create a spec directory with pre-existing spec content for clarification testing."""
    # Write requirements.json (needed for clarification phase)
    requirements = {
        "task_description": "Add user authentication with OAuth",
        "workflow_type": "feature",
        "services_involved": ["backend", "frontend"],
        "user_requirements": [
            "Users can sign in with Google",
            "Session persistence",
        ],
        "acceptance_criteria": [
            "OAuth endpoint works",
            "Frontend shows login button",
        ],
        "constraints": [],
        "out_of_scope": [],
    }
    (spec_dir / "requirements.json").write_text(json.dumps(requirements, indent=2))

    # Write spec.md (clarification runs after spec writing)
    spec_content = """# User Authentication with OAuth

## Overview
Add Google OAuth2 authentication to the application.

## Requirements
1. Users can sign in with Google
2. Sessions persist across refreshes
"""
    (spec_dir / "spec.md").write_text(spec_content)

    # Write complexity assessment
    assessment = {
        "complexity": "standard",
        "confidence": 0.85,
        "reasoning": "OAuth integration",
        "needs_research": False,
        "needs_self_critique": False,
    }
    (spec_dir / "complexity_assessment.json").write_text(json.dumps(assessment, indent=2))

    return spec_dir


@pytest.fixture
def sample_clarifications() -> dict:
    """Sample clarifications.json content."""
    return {
        "status": "pending",
        "questions": [
            {
                "id": "q1",
                "category": "scope",
                "question": "Should we support multiple OAuth providers or just Google?",
                "context": "The requirements mention Google, but other providers are possible.",
                "priority": "high",
                "options": [
                    "Google only",
                    "Google + GitHub",
                    "All major providers",
                ],
            },
            {
                "id": "q2",
                "category": "technical",
                "question": "How should we handle token refresh?",
                "context": "Access tokens expire after 1 hour.",
                "priority": "medium",
                "options": [
                    "Silent refresh in background",
                    "Prompt user to re-authenticate",
                    "Use refresh tokens",
                ],
            },
        ],
        "generated_at": "2024-01-15T10:00:00",
        "no_questions_needed": False,
    }


@pytest.fixture
def answered_clarifications(sample_clarifications: dict) -> dict:
    """Clarifications with user answers."""
    clarifications = sample_clarifications.copy()
    clarifications["status"] = "answered"
    clarifications["answers"] = {
        "q1": "Google only",
        "q2": "Use refresh tokens",
    }
    clarifications["answered_at"] = "2024-01-15T10:30:00"
    return clarifications


@pytest.fixture
def checkpoint_state() -> dict:
    """Sample checkpoint_state.json content."""
    return {
        "checkpoint": "clarification_pending",
        "current_phase": "clarification_questions",
        "remaining_phases": [
            "clarification_questions",
            "planning",
            "validation",
        ],
        "created_at": "2024-01-15T10:00:00",
    }


# =============================================================================
# CLARIFICATION PHASE MIXIN TESTS
# =============================================================================

class TestClarificationPhaseMixin:
    """Tests for the ClarificationPhaseMixin functionality."""

    @pytest.fixture
    def phase_executor(
        self,
        clarification_spec_dir: Path,
        mock_run_agent_fn,
        mock_task_logger,
        mock_ui_module,
        mock_spec_validator,
    ):
        """Create a PhaseExecutor for testing clarification phase."""
        from spec.phases import PhaseExecutor

        return PhaseExecutor(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Add user authentication with OAuth",
            spec_validator=mock_spec_validator(),
            run_agent_fn=mock_run_agent_fn(success=True, output="Questions generated"),
            task_logger=mock_task_logger,
            ui_module=mock_ui_module,
        )

    @pytest.mark.asyncio
    async def test_phase_clarification_questions_generates_questions(
        self,
        phase_executor,
        clarification_spec_dir: Path,
    ):
        """Test that clarification phase generates questions and saves them."""
        # Mock the agent to return valid questions JSON
        questions_json = json.dumps({
            "questions": [
                {
                    "id": "q1",
                    "category": "scope",
                    "question": "Which OAuth providers to support?",
                    "context": "Spec mentions Google",
                    "priority": "high",
                    "options": ["Google only", "Multiple"],
                },
            ],
            "no_questions_needed": False,
        })

        phase_executor._run_agent = AsyncMock(return_value=(True, questions_json))

        result = await phase_executor.phase_clarification_questions()

        # Verify result
        assert result.success is False  # Should pause with checkpoint
        assert result.checkpoint == "clarification_pending"

        # Verify clarifications.json was created
        clarifications_file = clarification_spec_dir / "clarifications.json"
        assert clarifications_file.exists()

        data = json.loads(clarifications_file.read_text())
        assert data["status"] == "pending"
        assert len(data["questions"]) == 1
        assert data["questions"][0]["id"] == "q1"

    @pytest.mark.asyncio
    async def test_phase_clarification_questions_no_questions_needed(
        self,
        phase_executor,
        clarification_spec_dir: Path,
    ):
        """Test that phase succeeds without checkpoint when no questions needed."""
        questions_json = json.dumps({
            "questions": [],
            "no_questions_needed": True,
        })

        phase_executor._run_agent = AsyncMock(return_value=(True, questions_json))

        result = await phase_executor.phase_clarification_questions()

        # Should succeed without checkpoint
        assert result.success is True
        assert result.checkpoint is None

        # Clarifications file should still be created
        clarifications_file = clarification_spec_dir / "clarifications.json"
        assert clarifications_file.exists()

        data = json.loads(clarifications_file.read_text())
        assert data["no_questions_needed"] is True

    @pytest.mark.asyncio
    async def test_phase_clarification_questions_already_answered(
        self,
        phase_executor,
        clarification_spec_dir: Path,
        answered_clarifications: dict,
    ):
        """Test that phase succeeds when clarifications already answered."""
        # Write pre-answered clarifications
        (clarification_spec_dir / "clarifications.json").write_text(
            json.dumps(answered_clarifications, indent=2)
        )

        result = await phase_executor.phase_clarification_questions()

        # Should succeed without checkpoint (already answered)
        assert result.success is True
        assert result.checkpoint is None

    @pytest.mark.asyncio
    async def test_phase_clarification_questions_agent_failure(
        self,
        phase_executor,
        clarification_spec_dir: Path,
    ):
        """Test that phase fails gracefully when agent fails."""
        phase_executor._run_agent = AsyncMock(return_value=(False, "Agent error"))

        result = await phase_executor.phase_clarification_questions()

        # Should fail without checkpoint
        assert result.success is False
        assert result.checkpoint is None
        assert "Agent error" in result.errors or len(result.errors) > 0


# =============================================================================
# ORCHESTRATOR CHECKPOINT/RESUME TESTS
# =============================================================================

class TestOrchestratorCheckpoint:
    """Tests for orchestrator checkpoint save/resume functionality."""

    @pytest.fixture
    def mock_orchestrator_deps(self):
        """Mock dependencies for SpecOrchestrator."""
        with patch('spec.pipeline.orchestrator.get_task_logger') as mock_logger, \
             patch('spec.pipeline.orchestrator.analyze_project') as mock_analyze, \
             patch('spec.pipeline.orchestrator.should_refresh_project_index') as mock_refresh:
            mock_logger.return_value = MagicMock()
            mock_analyze.return_value = {}
            mock_refresh.return_value = False
            yield {
                'task_logger': mock_logger,
                'analyze_project': mock_analyze,
                'should_refresh': mock_refresh,
            }

    def test_check_for_checkpoint_resume_no_checkpoint(
        self,
        clarification_spec_dir: Path,
    ):
        """Test that resume check returns None when no checkpoint exists."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        result = orchestrator._check_for_checkpoint_resume()
        assert result is None

    def test_check_for_checkpoint_resume_pending_not_answered(
        self,
        clarification_spec_dir: Path,
        checkpoint_state: dict,
        sample_clarifications: dict,
    ):
        """Test that resume check returns None when clarifications not yet answered."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        # Write checkpoint state
        (clarification_spec_dir / "checkpoint_state.json").write_text(
            json.dumps(checkpoint_state, indent=2)
        )

        # Write pending clarifications (not answered)
        (clarification_spec_dir / "clarifications.json").write_text(
            json.dumps(sample_clarifications, indent=2)
        )

        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        result = orchestrator._check_for_checkpoint_resume()
        assert result is None

    def test_check_for_checkpoint_resume_answered(
        self,
        clarification_spec_dir: Path,
        checkpoint_state: dict,
        answered_clarifications: dict,
    ):
        """Test that resume check returns remaining phases when answered."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        # Write checkpoint state
        (clarification_spec_dir / "checkpoint_state.json").write_text(
            json.dumps(checkpoint_state, indent=2)
        )

        # Write answered clarifications
        (clarification_spec_dir / "clarifications.json").write_text(
            json.dumps(answered_clarifications, indent=2)
        )

        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        result = orchestrator._check_for_checkpoint_resume()

        assert result is not None
        remaining_phases, checkpoint_name = result
        assert checkpoint_name == "clarification_pending"
        # Should skip clarification_questions since it's done
        assert "clarification_questions" not in remaining_phases
        assert "planning" in remaining_phases
        assert "validation" in remaining_phases

    def test_check_for_checkpoint_resume_skipped(
        self,
        clarification_spec_dir: Path,
        checkpoint_state: dict,
    ):
        """Test that resume check works when clarifications were skipped."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        # Write checkpoint state
        (clarification_spec_dir / "checkpoint_state.json").write_text(
            json.dumps(checkpoint_state, indent=2)
        )

        # Write skipped clarifications
        skipped = {
            "status": "skipped",
            "questions": [],
            "skipped_at": "2024-01-15T10:30:00",
        }
        (clarification_spec_dir / "clarifications.json").write_text(
            json.dumps(skipped, indent=2)
        )

        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        result = orchestrator._check_for_checkpoint_resume()

        assert result is not None
        remaining_phases, _ = result
        assert "planning" in remaining_phases

    def test_clear_checkpoint(
        self,
        clarification_spec_dir: Path,
        checkpoint_state: dict,
    ):
        """Test that clear_checkpoint removes the checkpoint file."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        # Write checkpoint state
        checkpoint_file = clarification_spec_dir / "checkpoint_state.json"
        checkpoint_file.write_text(json.dumps(checkpoint_state, indent=2))
        assert checkpoint_file.exists()

        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        orchestrator._clear_checkpoint()

        assert not checkpoint_file.exists()

    def test_save_checkpoint_state(
        self,
        clarification_spec_dir: Path,
    ):
        """Test that save_checkpoint_state creates correct checkpoint file."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        phases_to_run = [
            "context",
            "spec_writing",
            "clarification_questions",
            "planning",
            "validation",
        ]

        orchestrator._save_checkpoint_state(
            current_phase="clarification_questions",
            checkpoint="clarification_pending",
            phases_to_run=phases_to_run,
        )

        checkpoint_file = clarification_spec_dir / "checkpoint_state.json"
        assert checkpoint_file.exists()

        data = json.loads(checkpoint_file.read_text())
        assert data["checkpoint"] == "clarification_pending"
        assert data["current_phase"] == "clarification_questions"
        assert "clarification_questions" in data["remaining_phases"]
        assert "planning" in data["remaining_phases"]
        assert data["created_at"] is not None


# =============================================================================
# CLARIFICATION INJECTION TESTS
# =============================================================================

class TestClarificationPhaseInjection:
    """Tests for the _inject_clarification_phase method."""

    def test_inject_after_quick_spec(self):
        """Test clarification is injected after quick_spec for simple tasks."""
        from spec.pipeline.orchestrator import SpecOrchestrator
        from pathlib import Path
        import tempfile

        with tempfile.TemporaryDirectory() as tmpdir:
            spec_dir = Path(tmpdir) / "spec"
            spec_dir.mkdir()

            orchestrator = SpecOrchestrator(
                project_dir=Path(tmpdir),
                spec_dir=spec_dir,
                task_description="Simple task",
            )

            phases = ["quick_spec", "planning", "validation"]
            result = orchestrator._inject_clarification_phase(phases)

            assert result == [
                "quick_spec",
                "clarification_questions",
                "planning",
                "validation",
            ]

    def test_inject_after_spec_writing(self):
        """Test clarification is injected after spec_writing for standard tasks."""
        from spec.pipeline.orchestrator import SpecOrchestrator
        from pathlib import Path
        import tempfile

        with tempfile.TemporaryDirectory() as tmpdir:
            spec_dir = Path(tmpdir) / "spec"
            spec_dir.mkdir()

            orchestrator = SpecOrchestrator(
                project_dir=Path(tmpdir),
                spec_dir=spec_dir,
                task_description="Standard task",
            )

            phases = ["context", "spec_writing", "planning", "validation"]
            result = orchestrator._inject_clarification_phase(phases)

            assert result == [
                "context",
                "spec_writing",
                "clarification_questions",
                "planning",
                "validation",
            ]

    def test_inject_after_self_critique(self):
        """Test clarification is injected after self_critique for complex tasks."""
        from spec.pipeline.orchestrator import SpecOrchestrator
        from pathlib import Path
        import tempfile

        with tempfile.TemporaryDirectory() as tmpdir:
            spec_dir = Path(tmpdir) / "spec"
            spec_dir.mkdir()

            orchestrator = SpecOrchestrator(
                project_dir=Path(tmpdir),
                spec_dir=spec_dir,
                task_description="Complex task",
            )

            phases = ["context", "spec_writing", "self_critique", "planning", "validation"]
            result = orchestrator._inject_clarification_phase(phases)

            assert result == [
                "context",
                "spec_writing",
                "self_critique",
                "clarification_questions",
                "planning",
                "validation",
            ]

    def test_no_duplicate_injection(self):
        """Test clarification is not injected if already present."""
        from spec.pipeline.orchestrator import SpecOrchestrator
        from pathlib import Path
        import tempfile

        with tempfile.TemporaryDirectory() as tmpdir:
            spec_dir = Path(tmpdir) / "spec"
            spec_dir.mkdir()

            orchestrator = SpecOrchestrator(
                project_dir=Path(tmpdir),
                spec_dir=spec_dir,
                task_description="Task",
            )

            phases = ["spec_writing", "clarification_questions", "planning"]
            result = orchestrator._inject_clarification_phase(phases)

            # Should not add duplicate
            assert result.count("clarification_questions") == 1


# =============================================================================
# CLARIFICATION FILE FORMAT TESTS
# =============================================================================

class TestClarificationFileFormat:
    """Tests for clarification.json file format validation."""

    def test_pending_clarifications_format(self, sample_clarifications: dict):
        """Test the format of pending clarifications."""
        assert sample_clarifications["status"] == "pending"
        assert "questions" in sample_clarifications
        assert len(sample_clarifications["questions"]) > 0

        q = sample_clarifications["questions"][0]
        assert "id" in q
        assert "category" in q
        assert "question" in q
        assert "priority" in q

    def test_answered_clarifications_format(self, answered_clarifications: dict):
        """Test the format of answered clarifications."""
        assert answered_clarifications["status"] == "answered"
        assert "answers" in answered_clarifications
        assert "answered_at" in answered_clarifications

        # Each question should have an answer
        for q in answered_clarifications["questions"]:
            assert q["id"] in answered_clarifications["answers"]

    def test_question_categories_valid(self, sample_clarifications: dict):
        """Test that question categories are from valid set."""
        valid_categories = {"scope", "technical", "ux", "integration", "priority"}

        for q in sample_clarifications["questions"]:
            assert q["category"] in valid_categories

    def test_question_priorities_valid(self, sample_clarifications: dict):
        """Test that question priorities are from valid set."""
        valid_priorities = {"low", "medium", "high", "critical"}

        for q in sample_clarifications["questions"]:
            assert q["priority"] in valid_priorities


# =============================================================================
# INTEGRATION TESTS
# =============================================================================

class TestClarificationIntegration:
    """Integration tests for the full clarification flow."""

    @pytest.mark.asyncio
    async def test_full_checkpoint_resume_flow(
        self,
        clarification_spec_dir: Path,
        checkpoint_state: dict,
        answered_clarifications: dict,
        mock_run_agent_fn,
        mock_task_logger,
        mock_ui_module,
    ):
        """Test the full flow: checkpoint → answer → resume."""
        from spec.pipeline.orchestrator import SpecOrchestrator

        # Write checkpoint and answered clarifications
        (clarification_spec_dir / "checkpoint_state.json").write_text(
            json.dumps(checkpoint_state, indent=2)
        )
        (clarification_spec_dir / "clarifications.json").write_text(
            json.dumps(answered_clarifications, indent=2)
        )

        # Create orchestrator
        orchestrator = SpecOrchestrator(
            project_dir=clarification_spec_dir.parent,
            spec_dir=clarification_spec_dir,
            task_description="Test task",
        )

        # Verify checkpoint is detected
        resume = orchestrator._check_for_checkpoint_resume()
        assert resume is not None

        remaining_phases, _ = resume
        assert "planning" in remaining_phases
        assert "validation" in remaining_phases
        assert "clarification_questions" not in remaining_phases

        # Verify checkpoint can be cleared
        orchestrator._clear_checkpoint()
        assert not (clarification_spec_dir / "checkpoint_state.json").exists()

    def test_clarification_answers_preserved_after_resume(
        self,
        clarification_spec_dir: Path,
        answered_clarifications: dict,
    ):
        """Test that user answers are preserved after checkpoint resume."""
        # Write answered clarifications
        clarifications_file = clarification_spec_dir / "clarifications.json"
        clarifications_file.write_text(json.dumps(answered_clarifications, indent=2))

        # Simulate resume (read file)
        data = json.loads(clarifications_file.read_text())

        # Answers should be preserved
        assert data["status"] == "answered"
        assert data["answers"]["q1"] == "Google only"
        assert data["answers"]["q2"] == "Use refresh tokens"
