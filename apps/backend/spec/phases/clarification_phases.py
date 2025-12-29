"""
Clarification Questions Phase Implementation
=============================================

Phase for generating clarifying questions before implementation begins.
This ensures alignment between user intent and spec interpretation.
"""

import json
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING

from .models import MAX_RETRIES, PhaseResult

if TYPE_CHECKING:
    pass


# Question categories for organizing clarification requests
QUESTION_CATEGORIES = [
    "scope",        # Feature boundaries and what's in/out of scope
    "technical",    # Technical choices, libraries, architecture
    "ux",           # User experience and interaction design
    "integration",  # Integration with existing systems
    "priority",     # Priority and trade-offs between features
]


class ClarificationPhaseMixin:
    """Mixin for clarification questions phase methods."""

    def _get_clarifications_path(self) -> Path:
        """Get path to clarifications.json file."""
        return self.spec_dir / "clarifications.json"

    def _load_clarifications(self) -> dict | None:
        """Load existing clarifications from file.

        Returns:
            Clarifications dict or None if not found
        """
        path = self._get_clarifications_path()
        if path.exists():
            try:
                with open(path) as f:
                    return json.load(f)
            except (json.JSONDecodeError, IOError):
                return None
        return None

    def _save_clarifications(self, clarifications: dict) -> None:
        """Save clarifications to file.

        Args:
            clarifications: The clarifications data to save
        """
        path = self._get_clarifications_path()
        with open(path, "w") as f:
            json.dump(clarifications, f, indent=2, default=str)

    def _has_unanswered_questions(self, clarifications: dict | None) -> bool:
        """Check if there are unanswered questions.

        Args:
            clarifications: The clarifications data

        Returns:
            True if there are unanswered questions
        """
        if not clarifications:
            return True

        if clarifications.get("status") == "answered":
            return False

        questions = clarifications.get("questions", [])
        return any(q.get("answer") is None for q in questions)

    async def phase_clarification_questions(self) -> PhaseResult:
        """Generate clarifying questions based on the spec.

        This phase analyzes the spec.md and generates questions to ensure
        alignment before implementation begins.

        The phase works in two modes:
        1. First call: Generate questions and save to clarifications.json
        2. Subsequent calls: Check if all questions are answered

        Returns:
            PhaseResult indicating success/failure and any outputs
        """
        spec_file = self.spec_dir / "spec.md"
        requirements_file = self.spec_dir / "requirements.json"
        clarifications_path = self._get_clarifications_path()

        if not spec_file.exists():
            self.ui.print_status("No spec.md to generate questions for", "error")
            return PhaseResult(
                "clarification_questions",
                False,
                [],
                ["spec.md does not exist"],
                0
            )

        # Check existing clarifications
        existing = self._load_clarifications()

        # If questions already exist and are all answered, we're done
        if existing and existing.get("status") == "answered":
            self.ui.print_status("Clarification questions already answered", "success")
            return PhaseResult(
                "clarification_questions",
                True,
                [str(clarifications_path)],
                [],
                0
            )

        # If questions exist but not answered, signal that we're waiting
        if existing and self._has_unanswered_questions(existing):
            unanswered_count = sum(
                1 for q in existing.get("questions", [])
                if q.get("answer") is None
            )
            self.ui.print_status(
                f"Waiting for {unanswered_count} clarification answers...",
                "warning"
            )
            return PhaseResult(
                "clarification_questions",
                False,
                [str(clarifications_path)],
                [f"Waiting for {unanswered_count} clarification answer(s)"],
                0,
                checkpoint="clarification_pending"  # Signal to UI
            )

        # Generate new questions
        errors = []
        for attempt in range(MAX_RETRIES):
            self.ui.print_status(
                f"Generating clarification questions (attempt {attempt + 1})...",
                "progress"
            )

            # Load requirements for additional context
            requirements_context = ""
            if requirements_file.exists():
                try:
                    with open(requirements_file) as f:
                        req = json.load(f)
                        requirements_context = f"""
Requirements Context:
- Task: {req.get('task_description', 'Not specified')}
- Acceptance Criteria: {json.dumps(req.get('acceptance_criteria', []), indent=2)}
- Constraints: {json.dumps(req.get('constraints', []), indent=2)}
"""
                except (json.JSONDecodeError, IOError):
                    pass

            context_str = f"""
**Task**: {self.task_description}
**Spec File**: {spec_file}
**Output File**: {clarifications_path}

{requirements_context}

Analyze the spec.md and generate clarifying questions to ensure alignment
before implementation begins.

Focus on questions that:
1. Could significantly affect implementation approach
2. Reveal ambiguity in requirements
3. Clarify scope boundaries
4. Validate technical assumptions
5. Confirm UX/interaction expectations

Output clarifications.json with structure:
{{
  "status": "pending",
  "questions": [
    {{
      "id": "q1",
      "category": "scope|technical|ux|integration|priority",
      "question": "Clear, specific question?",
      "context": "Why this matters for implementation",
      "options": ["Option A", "Option B", "Option C"],  // 2-4 options
      "answer": null
    }}
  ],
  "created_at": "ISO timestamp",
  "answered_at": null
}}

Rules:
- Generate 3-5 high-impact questions
- Each question should have 2-4 clear options
- Include a "context" explaining why this matters
- Categories: scope, technical, ux, integration, priority
"""
            success, output = await self.run_agent_fn(
                "clarification_questions.md",
                additional_context=context_str,
                phase_name="clarification_questions",
            )

            if success and clarifications_path.exists():
                try:
                    with open(clarifications_path) as f:
                        generated = json.load(f)

                    questions = generated.get("questions", [])
                    if questions:
                        self.ui.print_status(
                            f"Generated {len(questions)} clarification questions",
                            "success"
                        )
                        return PhaseResult(
                            "clarification_questions",
                            False,  # Not complete until answered
                            [str(clarifications_path)],
                            [],
                            attempt,
                            checkpoint="clarification_pending"
                        )
                    else:
                        # No questions needed - mark as complete
                        generated["status"] = "answered"
                        generated["answered_at"] = datetime.now().isoformat()
                        generated["no_questions_needed"] = True
                        self._save_clarifications(generated)

                        self.ui.print_status(
                            "No clarification questions needed",
                            "success"
                        )
                        return PhaseResult(
                            "clarification_questions",
                            True,
                            [str(clarifications_path)],
                            [],
                            attempt
                        )
                except (json.JSONDecodeError, IOError) as e:
                    errors.append(f"Attempt {attempt + 1}: Invalid JSON - {e}")
            else:
                errors.append(f"Attempt {attempt + 1}: Agent failed to generate questions")

        return PhaseResult(
            "clarification_questions",
            False,
            [],
            errors,
            MAX_RETRIES
        )

    def submit_clarification_answers(self, answers: dict[str, str]) -> bool:
        """Submit answers to clarification questions.

        Args:
            answers: Dict mapping question ID to answer string

        Returns:
            True if all questions are now answered, False otherwise
        """
        clarifications = self._load_clarifications()
        if not clarifications:
            return False

        questions = clarifications.get("questions", [])

        for question in questions:
            qid = question.get("id")
            if qid in answers:
                question["answer"] = answers[qid]

        # Check if all questions are answered
        all_answered = all(q.get("answer") is not None for q in questions)

        if all_answered:
            clarifications["status"] = "answered"
            clarifications["answered_at"] = datetime.now().isoformat()

        self._save_clarifications(clarifications)

        return all_answered

    def get_clarifications_for_spec_update(self) -> str:
        """Get answered clarifications formatted for spec context.

        Returns:
            Formatted string of Q&A for spec context
        """
        clarifications = self._load_clarifications()
        if not clarifications or clarifications.get("status") != "answered":
            return ""

        questions = clarifications.get("questions", [])
        if not questions:
            return ""

        lines = ["## Clarification Answers\n"]
        for q in questions:
            if q.get("answer"):
                lines.append(f"**Q: {q.get('question')}**")
                lines.append(f"A: {q.get('answer')}\n")

        return "\n".join(lines)
