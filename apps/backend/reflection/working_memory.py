"""
Working Memory for Agent Sessions
==================================

Transient state management for the current agent session.
Provides checkpointing and state persistence between tool calls.

The WorkingMemory tracks:
- Current subtask and phase
- Implementation approach being followed
- Assumptions made during implementation
- Decisions and their rationale
- Intermediate results for verification
- Reflection warnings from validation loops
- Checkpoint history for recovery
"""

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class Assumption:
    """
    An assumption made during implementation.

    Attributes:
        id: Unique identifier
        description: What was assumed
        confidence: How confident in this assumption (0.0-1.0)
        validated: Whether this assumption was validated
        validation_result: Result of validation if performed
        created_at: When the assumption was made
    """

    id: str
    description: str
    confidence: float = 0.5
    validated: bool = False
    validation_result: str | None = None
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "id": self.id,
            "description": self.description,
            "confidence": self.confidence,
            "validated": self.validated,
            "validation_result": self.validation_result,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Assumption":
        """Create from dictionary."""
        return cls(
            id=data["id"],
            description=data["description"],
            confidence=data.get("confidence", 0.5),
            validated=data.get("validated", False),
            validation_result=data.get("validation_result"),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class Decision:
    """
    A decision made during implementation.

    Attributes:
        id: Unique identifier
        description: What was decided
        rationale: Why this decision was made
        alternatives_considered: Other options that were evaluated
        reversible: Whether this decision can be easily undone
        created_at: When the decision was made
    """

    id: str
    description: str
    rationale: str
    alternatives_considered: list[str] = field(default_factory=list)
    reversible: bool = True
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "id": self.id,
            "description": self.description,
            "rationale": self.rationale,
            "alternatives_considered": self.alternatives_considered,
            "reversible": self.reversible,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Decision":
        """Create from dictionary."""
        return cls(
            id=data["id"],
            description=data["description"],
            rationale=data.get("rationale", ""),
            alternatives_considered=data.get("alternatives_considered", []),
            reversible=data.get("reversible", True),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class IntermediateResult:
    """
    An intermediate result during implementation.

    Attributes:
        id: Unique identifier
        description: What was accomplished
        files_modified: Files that were changed
        verification_status: Status of verification (pending, passed, failed)
        verification_output: Output from verification
        created_at: When the result was recorded
    """

    id: str
    description: str
    files_modified: list[str] = field(default_factory=list)
    verification_status: str = "pending"
    verification_output: str | None = None
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "id": self.id,
            "description": self.description,
            "files_modified": self.files_modified,
            "verification_status": self.verification_status,
            "verification_output": self.verification_output,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "IntermediateResult":
        """Create from dictionary."""
        return cls(
            id=data["id"],
            description=data["description"],
            files_modified=data.get("files_modified", []),
            verification_status=data.get("verification_status", "pending"),
            verification_output=data.get("verification_output"),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class Checkpoint:
    """
    A checkpoint in the implementation process.

    Attributes:
        id: Unique identifier
        description: What was accomplished at this checkpoint
        phase: Current phase at checkpoint
        assumptions_count: Number of assumptions at checkpoint
        decisions_count: Number of decisions at checkpoint
        results_count: Number of intermediate results at checkpoint
        warnings_count: Number of reflection warnings at checkpoint
        files_modified: Files modified up to this point
        created_at: When the checkpoint was created
    """

    id: str
    description: str
    phase: str
    assumptions_count: int = 0
    decisions_count: int = 0
    results_count: int = 0
    warnings_count: int = 0
    files_modified: list[str] = field(default_factory=list)
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "id": self.id,
            "description": self.description,
            "phase": self.phase,
            "assumptions_count": self.assumptions_count,
            "decisions_count": self.decisions_count,
            "results_count": self.results_count,
            "warnings_count": self.warnings_count,
            "files_modified": self.files_modified,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Checkpoint":
        """Create from dictionary."""
        return cls(
            id=data["id"],
            description=data["description"],
            phase=data["phase"],
            assumptions_count=data.get("assumptions_count", 0),
            decisions_count=data.get("decisions_count", 0),
            results_count=data.get("results_count", 0),
            warnings_count=data.get("warnings_count", 0),
            files_modified=data.get("files_modified", []),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class WorkingMemory:
    """
    Working memory for the current agent session.

    Tracks all transient state during implementation of a subtask.
    Provides checkpointing for recovery and persistence between tool calls.

    Attributes:
        current_subtask_id: ID of the subtask being worked on
        phase: Current phase (pre_implementation, implementation, verification)
        implementation_approach: Description of the approach being followed
        assumptions: List of assumptions made during implementation
        decision_log: List of decisions made during implementation
        intermediate_results: List of intermediate results
        reflection_warnings: Warnings from reflection validation loops
        checkpoint_history: History of checkpoints for recovery
        files_modified_count: Number of file modifications since last checkpoint
        session_start: When this session started
        last_updated: When working memory was last updated
    """

    current_subtask_id: str
    phase: str = "pre_implementation"
    implementation_approach: str = ""
    assumptions: list[Assumption] = field(default_factory=list)
    decision_log: list[Decision] = field(default_factory=list)
    intermediate_results: list[IntermediateResult] = field(default_factory=list)
    reflection_warnings: list[str] = field(default_factory=list)
    checkpoint_history: list[Checkpoint] = field(default_factory=list)
    files_modified_count: int = 0
    session_start: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    last_updated: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    # Internal tracking
    _spec_dir: Path | None = field(default=None, repr=False)

    def add_assumption(
        self,
        description: str,
        confidence: float = 0.5,
    ) -> Assumption:
        """
        Add an assumption to working memory.

        Args:
            description: What is being assumed
            confidence: Confidence level (0.0-1.0)

        Returns:
            The created Assumption
        """
        assumption_id = f"assumption-{len(self.assumptions) + 1:03d}"
        assumption = Assumption(
            id=assumption_id,
            description=description,
            confidence=confidence,
        )
        self.assumptions.append(assumption)
        self._update_timestamp()
        return assumption

    def add_decision(
        self,
        description: str,
        rationale: str,
        alternatives: list[str] | None = None,
        reversible: bool = True,
    ) -> Decision:
        """
        Add a decision to the decision log.

        Args:
            description: What was decided
            rationale: Why this decision was made
            alternatives: Other options considered
            reversible: Whether the decision can be easily undone

        Returns:
            The created Decision
        """
        decision_id = f"decision-{len(self.decision_log) + 1:03d}"
        decision = Decision(
            id=decision_id,
            description=description,
            rationale=rationale,
            alternatives_considered=alternatives or [],
            reversible=reversible,
        )
        self.decision_log.append(decision)
        self._update_timestamp()
        return decision

    def add_intermediate_result(
        self,
        description: str,
        files_modified: list[str] | None = None,
    ) -> IntermediateResult:
        """
        Add an intermediate result.

        Args:
            description: What was accomplished
            files_modified: Files that were changed

        Returns:
            The created IntermediateResult
        """
        result_id = f"result-{len(self.intermediate_results) + 1:03d}"
        result = IntermediateResult(
            id=result_id,
            description=description,
            files_modified=files_modified or [],
        )
        self.intermediate_results.append(result)
        self.files_modified_count += len(files_modified or [])
        self._update_timestamp()
        return result

    def add_warning(self, warning: str) -> None:
        """
        Add a reflection warning.

        Args:
            warning: Warning message from reflection loop
        """
        if warning not in self.reflection_warnings:
            self.reflection_warnings.append(warning)
            self._update_timestamp()

    def create_checkpoint(self, description: str) -> Checkpoint:
        """
        Create a checkpoint of the current state.

        Args:
            description: Description of what was accomplished

        Returns:
            The created Checkpoint
        """
        checkpoint_id = f"checkpoint-{len(self.checkpoint_history) + 1:03d}"

        # Collect all modified files
        all_files = []
        for result in self.intermediate_results:
            all_files.extend(result.files_modified)

        checkpoint = Checkpoint(
            id=checkpoint_id,
            description=description,
            phase=self.phase,
            assumptions_count=len(self.assumptions),
            decisions_count=len(self.decision_log),
            results_count=len(self.intermediate_results),
            warnings_count=len(self.reflection_warnings),
            files_modified=list(set(all_files)),
        )
        self.checkpoint_history.append(checkpoint)
        self.files_modified_count = 0  # Reset counter after checkpoint
        self._update_timestamp()
        return checkpoint

    def set_phase(self, phase: str) -> None:
        """
        Update the current phase.

        Args:
            phase: New phase (pre_implementation, implementation, verification)
        """
        valid_phases = ["pre_implementation", "implementation", "verification"]
        if phase not in valid_phases:
            logger.warning(f"Invalid phase '{phase}', must be one of {valid_phases}")
            return

        self.phase = phase
        self._update_timestamp()

    def set_approach(self, approach: str) -> None:
        """
        Set the implementation approach.

        Args:
            approach: Description of the approach being followed
        """
        self.implementation_approach = approach
        self._update_timestamp()

    def validate_assumption(
        self,
        assumption_id: str,
        result: str,
        passed: bool = True,
    ) -> bool:
        """
        Mark an assumption as validated.

        Args:
            assumption_id: ID of the assumption to validate
            result: Result of the validation
            passed: Whether validation passed

        Returns:
            True if assumption was found and updated
        """
        for assumption in self.assumptions:
            if assumption.id == assumption_id:
                assumption.validated = True
                assumption.validation_result = result
                if passed:
                    assumption.confidence = 1.0
                else:
                    assumption.confidence = 0.0
                self._update_timestamp()
                return True
        return False

    def get_unvalidated_assumptions(self) -> list[Assumption]:
        """Get all assumptions that have not been validated."""
        return [a for a in self.assumptions if not a.validated]

    def get_low_confidence_assumptions(
        self, threshold: float = 0.5
    ) -> list[Assumption]:
        """Get assumptions below a confidence threshold."""
        return [a for a in self.assumptions if a.confidence < threshold]

    def get_summary(self) -> dict[str, Any]:
        """Get a summary of the current working memory state."""
        return {
            "subtask_id": self.current_subtask_id,
            "phase": self.phase,
            "has_approach": bool(self.implementation_approach),
            "assumptions_count": len(self.assumptions),
            "unvalidated_assumptions": len(self.get_unvalidated_assumptions()),
            "decisions_count": len(self.decision_log),
            "results_count": len(self.intermediate_results),
            "warnings_count": len(self.reflection_warnings),
            "checkpoints_count": len(self.checkpoint_history),
            "files_modified_since_checkpoint": self.files_modified_count,
            "session_duration_seconds": self._get_session_duration(),
        }

    def _get_session_duration(self) -> float:
        """Calculate session duration in seconds."""
        try:
            start = datetime.fromisoformat(self.session_start.replace("Z", "+00:00"))
            now = datetime.now(timezone.utc)
            return (now - start).total_seconds()
        except (ValueError, AttributeError):
            return 0.0

    def _update_timestamp(self) -> None:
        """Update the last_updated timestamp."""
        self.last_updated = datetime.now(timezone.utc).isoformat()

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            "current_subtask_id": self.current_subtask_id,
            "phase": self.phase,
            "implementation_approach": self.implementation_approach,
            "assumptions": [a.to_dict() for a in self.assumptions],
            "decision_log": [d.to_dict() for d in self.decision_log],
            "intermediate_results": [r.to_dict() for r in self.intermediate_results],
            "reflection_warnings": self.reflection_warnings,
            "checkpoint_history": [c.to_dict() for c in self.checkpoint_history],
            "files_modified_count": self.files_modified_count,
            "session_start": self.session_start,
            "last_updated": self.last_updated,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "WorkingMemory":
        """Create from dictionary."""
        return cls(
            current_subtask_id=data["current_subtask_id"],
            phase=data.get("phase", "pre_implementation"),
            implementation_approach=data.get("implementation_approach", ""),
            assumptions=[
                Assumption.from_dict(a) for a in data.get("assumptions", [])
            ],
            decision_log=[
                Decision.from_dict(d) for d in data.get("decision_log", [])
            ],
            intermediate_results=[
                IntermediateResult.from_dict(r)
                for r in data.get("intermediate_results", [])
            ],
            reflection_warnings=data.get("reflection_warnings", []),
            checkpoint_history=[
                Checkpoint.from_dict(c) for c in data.get("checkpoint_history", [])
            ],
            files_modified_count=data.get("files_modified_count", 0),
            session_start=data.get(
                "session_start", datetime.now(timezone.utc).isoformat()
            ),
            last_updated=data.get(
                "last_updated", datetime.now(timezone.utc).isoformat()
            ),
        )

    def save(self, spec_dir: Path) -> bool:
        """
        Save working memory to spec directory.

        Args:
            spec_dir: Spec directory to save to

        Returns:
            True if save was successful
        """
        try:
            memory_dir = spec_dir / "memory"
            memory_dir.mkdir(parents=True, exist_ok=True)

            memory_file = memory_dir / "working_memory.json"
            with open(memory_file, "w") as f:
                json.dump(self.to_dict(), f, indent=2)

            self._spec_dir = spec_dir
            logger.debug(f"Working memory saved to {memory_file}")
            return True

        except Exception as e:
            logger.error(f"Failed to save working memory: {e}")
            return False

    @classmethod
    def load(cls, spec_dir: Path) -> "WorkingMemory | None":
        """
        Load working memory from spec directory.

        Args:
            spec_dir: Spec directory to load from

        Returns:
            WorkingMemory if exists, None otherwise
        """
        memory_file = spec_dir / "memory" / "working_memory.json"

        if not memory_file.exists():
            return None

        try:
            with open(memory_file) as f:
                data = json.load(f)

            memory = cls.from_dict(data)
            memory._spec_dir = spec_dir
            logger.debug(f"Working memory loaded from {memory_file}")
            return memory

        except Exception as e:
            logger.error(f"Failed to load working memory: {e}")
            return None

    @classmethod
    def load_or_create(
        cls,
        spec_dir: Path,
        subtask_id: str,
    ) -> "WorkingMemory":
        """
        Load existing working memory or create new one.

        Args:
            spec_dir: Spec directory
            subtask_id: Current subtask ID

        Returns:
            WorkingMemory instance
        """
        existing = cls.load(spec_dir)

        # If existing memory is for a different subtask, create new
        if existing and existing.current_subtask_id != subtask_id:
            logger.info(
                f"Creating new working memory for subtask {subtask_id} "
                f"(was: {existing.current_subtask_id})"
            )
            existing = None

        if existing:
            return existing

        # Create new working memory
        memory = cls(current_subtask_id=subtask_id)
        memory._spec_dir = spec_dir
        return memory

    def clear(self) -> None:
        """Clear all working memory state (for new subtask)."""
        self.phase = "pre_implementation"
        self.implementation_approach = ""
        self.assumptions = []
        self.decision_log = []
        self.intermediate_results = []
        self.reflection_warnings = []
        self.checkpoint_history = []
        self.files_modified_count = 0
        self.session_start = datetime.now(timezone.utc).isoformat()
        self._update_timestamp()
