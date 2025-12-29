"""
Data models for audit logging.

Provides typed dataclasses for decision records, tool usage records,
and related audit trail data structures.
"""

from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any


class DecisionType(str, Enum):
    """Types of decisions that can be logged."""

    ROUTING = "routing"  # Task routing decisions
    CONSENSUS = "consensus"  # Multi-agent consensus outcomes
    APPROVAL = "approval"  # Human or automated approvals
    ESCALATION = "escalation"  # Escalation to human or higher authority
    REFLECTION = "reflection"  # Self-reflection/correction outcomes
    PLANNING = "planning"  # Planning phase decisions
    IMPLEMENTATION = "implementation"  # Implementation choices
    VALIDATION = "validation"  # Validation/QA decisions
    RECOVERY = "recovery"  # Error recovery decisions
    TOOL_SELECTION = "tool_selection"  # Tool selection decisions


class OutcomeStatus(str, Enum):
    """Status of a decision outcome."""

    PENDING = "pending"
    SUCCESS = "success"
    FAILURE = "failure"
    PARTIAL = "partial"
    SKIPPED = "skipped"
    TIMEOUT = "timeout"


@dataclass
class ToolCall:
    """Represents a single tool call within a decision."""

    name: str
    input: dict[str, Any]
    output_preview: str  # Truncated to 500 chars
    success: bool
    duration_ms: int
    timestamp: str
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary, excluding None values."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ToolCall:
        """Create from dictionary."""
        return cls(
            name=data.get("name", ""),
            input=data.get("input", {}),
            output_preview=data.get("output_preview", ""),
            success=data.get("success", False),
            duration_ms=data.get("duration_ms", 0),
            timestamp=data.get("timestamp", ""),
            error=data.get("error"),
        )


@dataclass
class DecisionRecord:
    """
    A comprehensive record of a decision made by the system.

    Captures all context needed to understand and audit the decision,
    including inputs, rationale, tool usage, and outcomes.
    """

    # Core identifiers
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    decision_type: str = DecisionType.IMPLEMENTATION.value

    # Task context
    task_id: str = ""
    session_id: str = ""
    parent_decision_id: str | None = None

    # Decision inputs
    input_data: dict[str, Any] = field(default_factory=dict)
    context: dict[str, Any] = field(default_factory=dict)

    # Decision outputs
    decision: str = ""  # The actual decision made
    rationale: str = ""  # Why this decision was made
    confidence: float = 0.0  # 0.0 to 1.0 confidence score

    # Execution details
    model_used: str = ""
    agent_type: str = ""
    tool_calls: list[dict[str, Any]] = field(default_factory=list)

    # Outcome
    outcome: str = OutcomeStatus.PENDING.value
    outcome_details: dict[str, Any] = field(default_factory=dict)
    duration_ms: int = 0

    # Metadata
    tags: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> DecisionRecord:
        """Create from dictionary."""
        return cls(
            id=data.get("id", str(uuid.uuid4())),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
            decision_type=data.get(
                "decision_type", DecisionType.IMPLEMENTATION.value
            ),
            task_id=data.get("task_id", ""),
            session_id=data.get("session_id", ""),
            parent_decision_id=data.get("parent_decision_id"),
            input_data=data.get("input_data", {}),
            context=data.get("context", {}),
            decision=data.get("decision", ""),
            rationale=data.get("rationale", ""),
            confidence=data.get("confidence", 0.0),
            model_used=data.get("model_used", ""),
            agent_type=data.get("agent_type", ""),
            tool_calls=data.get("tool_calls", []),
            outcome=data.get("outcome", OutcomeStatus.PENDING.value),
            outcome_details=data.get("outcome_details", {}),
            duration_ms=data.get("duration_ms", 0),
            tags=data.get("tags", []),
            metadata=data.get("metadata", {}),
        )

    def set_outcome(
        self,
        status: OutcomeStatus,
        details: dict[str, Any] | None = None,
    ) -> None:
        """Update the outcome of this decision."""
        self.outcome = status.value
        if details:
            self.outcome_details = details

    def add_tool_call(self, tool_call: ToolCall) -> None:
        """Add a tool call to this decision."""
        self.tool_calls.append(tool_call.to_dict())


@dataclass
class ToolUsageRecord:
    """
    Detailed record of a single tool usage.

    Linked to a decision record but provides more granular detail
    about the specific tool invocation.
    """

    # Identifiers
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    decision_id: str = ""

    # Tool details
    tool_name: str = ""
    tool_input: dict[str, Any] = field(default_factory=dict)
    tool_output_preview: str = ""  # Truncated to 500 chars
    tool_output_full: str | None = None  # Full output (optional, for local storage)

    # Execution
    success: bool = True
    error_message: str | None = None
    duration_ms: int = 0
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    # Context
    phase: str = ""  # planning, coding, validation
    subtask_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary, excluding None values."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ToolUsageRecord:
        """Create from dictionary."""
        return cls(
            id=data.get("id", str(uuid.uuid4())),
            decision_id=data.get("decision_id", ""),
            tool_name=data.get("tool_name", ""),
            tool_input=data.get("tool_input", {}),
            tool_output_preview=data.get("tool_output_preview", ""),
            tool_output_full=data.get("tool_output_full"),
            success=data.get("success", True),
            error_message=data.get("error_message"),
            duration_ms=data.get("duration_ms", 0),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
            phase=data.get("phase", ""),
            subtask_id=data.get("subtask_id"),
        )

    @staticmethod
    def truncate_output(output: str, max_length: int = 500) -> str:
        """Truncate output to max length with ellipsis."""
        if len(output) <= max_length:
            return output
        return output[: max_length - 3] + "..."


@dataclass
class ConsensusResult:
    """Result of a multi-agent consensus decision."""

    decision_id: str = ""
    participants: list[str] = field(default_factory=list)  # Agent IDs
    individual_results: list[dict[str, Any]] = field(default_factory=list)
    consensus_decision: str = ""
    consensus_rationale: str = ""
    agreement_level: float = 0.0  # 0.0 to 1.0
    dissenting_views: list[str] = field(default_factory=list)
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ConsensusResult:
        """Create from dictionary."""
        return cls(
            decision_id=data.get("decision_id", ""),
            participants=data.get("participants", []),
            individual_results=data.get("individual_results", []),
            consensus_decision=data.get("consensus_decision", ""),
            consensus_rationale=data.get("consensus_rationale", ""),
            agreement_level=data.get("agreement_level", 0.0),
            dissenting_views=data.get("dissenting_views", []),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class ApprovalRecord:
    """Record of an approval decision (human or automated)."""

    decision_id: str = ""
    checkpoint: str = ""  # The checkpoint being approved
    approved: bool = True
    approved_by: str = ""  # "human" or agent ID
    feedback: str = ""
    conditions: list[str] = field(default_factory=list)  # Any conditional requirements
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ApprovalRecord:
        """Create from dictionary."""
        return cls(
            decision_id=data.get("decision_id", ""),
            checkpoint=data.get("checkpoint", ""),
            approved=data.get("approved", True),
            approved_by=data.get("approved_by", ""),
            feedback=data.get("feedback", ""),
            conditions=data.get("conditions", []),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class ReflectionResult:
    """Result of a reflection/self-critique loop."""

    decision_id: str = ""
    subtask_id: str = ""
    loop_type: str = ""  # "qa_loop", "self_critique", "error_recovery"
    iteration: int = 1
    assessment: str = ""  # What was found
    corrections: list[str] = field(default_factory=list)  # Actions taken
    improvement_score: float = 0.0  # 0.0 to 1.0
    resolved: bool = False
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ReflectionResult:
        """Create from dictionary."""
        return cls(
            decision_id=data.get("decision_id", ""),
            subtask_id=data.get("subtask_id", ""),
            loop_type=data.get("loop_type", ""),
            iteration=data.get("iteration", 1),
            assessment=data.get("assessment", ""),
            corrections=data.get("corrections", []),
            improvement_score=data.get("improvement_score", 0.0),
            resolved=data.get("resolved", False),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class AuditQuery:
    """Query parameters for filtering audit records."""

    task_id: str | None = None
    session_id: str | None = None
    decision_types: list[str] | None = None
    agent_types: list[str] | None = None
    outcomes: list[str] | None = None
    start_time: str | None = None
    end_time: str | None = None
    tags: list[str] | None = None
    limit: int = 100
    offset: int = 0

    def to_filter_dict(self) -> dict[str, Any]:
        """Convert to filter dictionary for queries."""
        filters = {}
        if self.task_id:
            filters["task_id"] = self.task_id
        if self.session_id:
            filters["session_id"] = self.session_id
        if self.decision_types:
            filters["decision_type"] = self.decision_types
        if self.agent_types:
            filters["agent_type"] = self.agent_types
        if self.outcomes:
            filters["outcome"] = self.outcomes
        if self.start_time:
            filters["start_time"] = self.start_time
        if self.end_time:
            filters["end_time"] = self.end_time
        if self.tags:
            filters["tags"] = self.tags
        return filters
