"""
Core Data Models for Orchestration
===================================

Data structures for task context, analysis, routing decisions,
and consensus results used by the orchestration system.
"""

from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any


class ComplexityLevel(str, Enum):
    """Task complexity levels for routing decisions."""

    TRIVIAL = "trivial"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class SecurityRisk(str, Enum):
    """Security risk levels for tasks."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class TaskType(str, Enum):
    """Types of tasks that can be orchestrated."""

    SUBTASK = "subtask"
    PHASE = "phase"
    QA_REVIEW = "qa_review"
    QA_FIX = "fix"
    PLANNING = "planning"
    SPEC_CREATION = "spec_creation"


class AgentType(str, Enum):
    """Types of agents available in the system."""

    PLANNER = "planner"
    CODER = "coder"
    QA_REVIEWER = "qa_reviewer"
    QA_FIXER = "qa_fixer"


class VoteType(str, Enum):
    """Vote types for consensus decisions."""

    APPROVE = "approve"
    REJECT = "reject"
    ABSTAIN = "abstain"


# Model IDs for routing
MODEL_HAIKU = "claude-3-5-haiku-latest"
MODEL_SONNET = "claude-sonnet-4-5-20250929"
MODEL_OPUS = "claude-opus-4-5-20251101"


@dataclass
class TaskContext:
    """
    Context information for a task being orchestrated.

    Contains all metadata needed to analyze and route a task
    to the appropriate agent with the right model configuration.
    """

    task_id: str
    task_type: str  # subtask, phase, qa_review, fix
    description: str
    complexity_score: float = 0.0  # 0.0-1.0
    complexity_level: str = ComplexityLevel.MEDIUM.value
    security_risk: str = SecurityRisk.LOW.value
    file_count: int = 0
    previous_attempts: int = 0
    project_capabilities: dict[str, Any] = field(default_factory=dict)

    # Additional context fields
    phase_name: str = ""
    parent_task_id: str | None = None
    spec_dir: str = ""
    project_dir: str = ""
    files_to_modify: list[str] = field(default_factory=list)
    dependencies: list[str] = field(default_factory=list)

    # Timing
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> TaskContext:
        """Create from dictionary."""
        return cls(
            task_id=data.get("task_id", str(uuid.uuid4())),
            task_type=data.get("task_type", TaskType.SUBTASK.value),
            description=data.get("description", ""),
            complexity_score=data.get("complexity_score", 0.0),
            complexity_level=data.get("complexity_level", ComplexityLevel.MEDIUM.value),
            security_risk=data.get("security_risk", SecurityRisk.LOW.value),
            file_count=data.get("file_count", 0),
            previous_attempts=data.get("previous_attempts", 0),
            project_capabilities=data.get("project_capabilities", {}),
            phase_name=data.get("phase_name", ""),
            parent_task_id=data.get("parent_task_id"),
            spec_dir=data.get("spec_dir", ""),
            project_dir=data.get("project_dir", ""),
            files_to_modify=data.get("files_to_modify", []),
            dependencies=data.get("dependencies", []),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class TaskAnalysis:
    """
    Result of analyzing a task for routing decisions.

    Contains complexity assessment, risk evaluation, and
    pattern matching results.
    """

    task_id: str
    complexity_score: float  # 0.0-1.0
    complexity_level: ComplexityLevel
    security_risk: SecurityRisk

    # Risk factors detected
    deletes_files: bool = False
    modifies_database: bool = False
    touches_credentials: bool = False
    modifies_production_config: bool = False
    has_external_api_calls: bool = False

    # Task characteristics
    file_count: int = 0
    estimated_lines_of_change: int = 0
    involves_refactoring: bool = False
    involves_new_feature: bool = False
    involves_bug_fix: bool = False

    # Pattern matching results
    matched_patterns: list[str] = field(default_factory=list)
    detected_frameworks: list[str] = field(default_factory=list)

    # Recommendations
    recommended_model: str = MODEL_SONNET
    recommended_thinking_budget: int | None = None
    requires_human_approval: bool = False
    approval_reason: str | None = None

    # Confidence in analysis
    confidence: float = 0.7

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        data = asdict(self)
        data["complexity_level"] = self.complexity_level.value
        data["security_risk"] = self.security_risk.value
        return data

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> TaskAnalysis:
        """Create from dictionary."""
        return cls(
            task_id=data.get("task_id", ""),
            complexity_score=data.get("complexity_score", 0.5),
            complexity_level=ComplexityLevel(
                data.get("complexity_level", ComplexityLevel.MEDIUM.value)
            ),
            security_risk=SecurityRisk(
                data.get("security_risk", SecurityRisk.LOW.value)
            ),
            deletes_files=data.get("deletes_files", False),
            modifies_database=data.get("modifies_database", False),
            touches_credentials=data.get("touches_credentials", False),
            modifies_production_config=data.get("modifies_production_config", False),
            has_external_api_calls=data.get("has_external_api_calls", False),
            file_count=data.get("file_count", 0),
            estimated_lines_of_change=data.get("estimated_lines_of_change", 0),
            involves_refactoring=data.get("involves_refactoring", False),
            involves_new_feature=data.get("involves_new_feature", False),
            involves_bug_fix=data.get("involves_bug_fix", False),
            matched_patterns=data.get("matched_patterns", []),
            detected_frameworks=data.get("detected_frameworks", []),
            recommended_model=data.get("recommended_model", MODEL_SONNET),
            recommended_thinking_budget=data.get("recommended_thinking_budget"),
            requires_human_approval=data.get("requires_human_approval", False),
            approval_reason=data.get("approval_reason"),
            confidence=data.get("confidence", 0.7),
        )


@dataclass
class RoutingDecision:
    """
    Decision about how to route and execute a task.

    Contains model selection, thinking budget, agent type,
    and consensus requirements.
    """

    model_id: str  # claude-3-5-haiku, claude-sonnet-4-5, claude-opus-4
    thinking_budget: int | None  # Token budget for extended thinking
    agent_type: str  # planner, coder, qa_reviewer, qa_fixer
    use_consensus: bool = False  # Whether to use multi-agent consensus
    consensus_count: int = 3  # Number of agents for consensus
    requires_approval: bool = False  # Whether human approval is needed
    approval_reason: str | None = None  # Why approval is required
    rationale: str = ""  # Explanation for routing decision
    confidence: float = 0.7  # Confidence in the decision (0.0-1.0)

    # Additional routing options
    use_subagents: bool = False  # Whether to spawn subagents
    max_parallel_agents: int = 3  # Maximum parallel agents
    priority: int = 5  # 1-10, higher = more urgent
    timeout_seconds: int = 3600  # Session timeout

    # Cost tracking
    estimated_input_tokens: int = 0
    estimated_output_tokens: int = 0
    estimated_cost_usd: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> RoutingDecision:
        """Create from dictionary."""
        return cls(
            model_id=data.get("model_id", MODEL_SONNET),
            thinking_budget=data.get("thinking_budget"),
            agent_type=data.get("agent_type", AgentType.CODER.value),
            use_consensus=data.get("use_consensus", False),
            consensus_count=data.get("consensus_count", 3),
            requires_approval=data.get("requires_approval", False),
            approval_reason=data.get("approval_reason"),
            rationale=data.get("rationale", ""),
            confidence=data.get("confidence", 0.7),
            use_subagents=data.get("use_subagents", False),
            max_parallel_agents=data.get("max_parallel_agents", 3),
            priority=data.get("priority", 5),
            timeout_seconds=data.get("timeout_seconds", 3600),
            estimated_input_tokens=data.get("estimated_input_tokens", 0),
            estimated_output_tokens=data.get("estimated_output_tokens", 0),
            estimated_cost_usd=data.get("estimated_cost_usd", 0.0),
        )


@dataclass
class ConsensusVote:
    """
    A single agent's vote in a consensus decision.
    """

    agent_id: str
    vote: VoteType
    confidence: float  # 0.0-1.0
    rationale: str = ""
    result_summary: str = ""
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        data = asdict(self)
        data["vote"] = self.vote.value
        return data

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ConsensusVote:
        """Create from dictionary."""
        return cls(
            agent_id=data.get("agent_id", ""),
            vote=VoteType(data.get("vote", VoteType.ABSTAIN.value)),
            confidence=data.get("confidence", 0.5),
            rationale=data.get("rationale", ""),
            result_summary=data.get("result_summary", ""),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class ConsensusOutcome:
    """
    Result of a multi-agent consensus decision.
    """

    task_id: str
    votes: list[ConsensusVote] = field(default_factory=list)
    agreement_score: float = 0.0  # 0.0-1.0 weighted agreement
    consensus_reached: bool = False
    final_decision: str = ""  # approve/reject/defer
    merged_output: str = ""  # Merged result from agreeing agents
    dissenting_views: list[str] = field(default_factory=list)
    fallback_used: bool = False  # True if consensus threshold not met
    fallback_agent_id: str = ""  # Agent used for fallback decision
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "task_id": self.task_id,
            "votes": [v.to_dict() for v in self.votes],
            "agreement_score": self.agreement_score,
            "consensus_reached": self.consensus_reached,
            "final_decision": self.final_decision,
            "merged_output": self.merged_output,
            "dissenting_views": self.dissenting_views,
            "fallback_used": self.fallback_used,
            "fallback_agent_id": self.fallback_agent_id,
            "timestamp": self.timestamp,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ConsensusOutcome:
        """Create from dictionary."""
        votes = [
            ConsensusVote.from_dict(v) for v in data.get("votes", [])
        ]
        return cls(
            task_id=data.get("task_id", ""),
            votes=votes,
            agreement_score=data.get("agreement_score", 0.0),
            consensus_reached=data.get("consensus_reached", False),
            final_decision=data.get("final_decision", ""),
            merged_output=data.get("merged_output", ""),
            dissenting_views=data.get("dissenting_views", []),
            fallback_used=data.get("fallback_used", False),
            fallback_agent_id=data.get("fallback_agent_id", ""),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
        )


@dataclass
class ExecutionResult:
    """
    Result of executing a task through the orchestrator.
    """

    task_id: str
    success: bool
    status: str  # complete, continue, error, stuck
    output: str = ""
    error: str | None = None
    routing_decision: RoutingDecision | None = None
    consensus_outcome: ConsensusOutcome | None = None
    duration_ms: int = 0
    tokens_used: int = 0
    cost_usd: float = 0.0
    session_id: str = ""
    timestamp: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "task_id": self.task_id,
            "success": self.success,
            "status": self.status,
            "output": self.output,
            "error": self.error,
            "routing_decision": (
                self.routing_decision.to_dict() if self.routing_decision else None
            ),
            "consensus_outcome": (
                self.consensus_outcome.to_dict() if self.consensus_outcome else None
            ),
            "duration_ms": self.duration_ms,
            "tokens_used": self.tokens_used,
            "cost_usd": self.cost_usd,
            "session_id": self.session_id,
            "timestamp": self.timestamp,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ExecutionResult:
        """Create from dictionary."""
        routing = (
            RoutingDecision.from_dict(data["routing_decision"])
            if data.get("routing_decision")
            else None
        )
        consensus = (
            ConsensusOutcome.from_dict(data["consensus_outcome"])
            if data.get("consensus_outcome")
            else None
        )
        return cls(
            task_id=data.get("task_id", ""),
            success=data.get("success", False),
            status=data.get("status", "error"),
            output=data.get("output", ""),
            error=data.get("error"),
            routing_decision=routing,
            consensus_outcome=consensus,
            duration_ms=data.get("duration_ms", 0),
            tokens_used=data.get("tokens_used", 0),
            cost_usd=data.get("cost_usd", 0.0),
            session_id=data.get("session_id", ""),
            timestamp=data.get(
                "timestamp", datetime.now(timezone.utc).isoformat()
            ),
        )
