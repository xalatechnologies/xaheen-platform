"""
Governance Data Models
======================

Core data structures for human-in-the-loop checkpoints and escalation.
Provides typed dataclasses for checkpoints, escalation levels, and approval requests.
"""

from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any


class CheckpointStatus(str, Enum):
    """Status of a checkpoint."""

    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    ESCALATED = "escalated"
    TIMEOUT = "timeout"
    CANCELLED = "cancelled"


class CheckpointType(str, Enum):
    """Types of checkpoints that can be created."""

    APPROVAL = "approval"  # Requires explicit approval
    REVIEW = "review"  # Requires human review
    CONFIRMATION = "confirmation"  # Requires confirmation to proceed
    NOTIFICATION = "notification"  # Informational, no action required


class EscalationLevel(str, Enum):
    """Escalation severity levels."""

    NOTIFY = "notify"  # UI badge only
    ALERT = "alert"  # Log warning, optional notification
    PAUSE = "pause"  # Stop execution, wait for input
    BLOCK = "block"  # Permanently block until resolved


class Urgency(str, Enum):
    """Urgency levels for approval requests."""

    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    CRITICAL = "critical"


class GovernanceAction(str, Enum):
    """Actions that governance policies can trigger."""

    CHECKPOINT = "checkpoint"
    ESCALATE = "escalate"
    BLOCK = "block"
    ALLOW = "allow"


@dataclass
class Checkpoint:
    """
    Represents a human-in-the-loop checkpoint.

    Checkpoints are created when the system needs human approval,
    review, or confirmation before proceeding.

    Attributes:
        id: Unique checkpoint identifier
        type: Type of checkpoint (approval, review, confirmation, notification)
        trigger: What triggered this checkpoint
        context: Additional context for the checkpoint
        status: Current status (pending, approved, rejected, escalated, timeout)
        created_at: ISO timestamp of creation
        resolved_at: ISO timestamp of resolution (if resolved)
        resolved_by: Who resolved the checkpoint
        feedback: Human feedback provided during resolution
        timeout_minutes: How long before the checkpoint times out
        task_id: Related task ID
        spec_id: Related spec ID
        urgency: Urgency level for the checkpoint
        metadata: Additional metadata
    """

    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    type: str = CheckpointType.APPROVAL.value
    trigger: str = ""
    context: dict[str, Any] = field(default_factory=dict)
    status: str = CheckpointStatus.PENDING.value
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    resolved_at: str | None = None
    resolved_by: str | None = None
    feedback: str | None = None
    timeout_minutes: int = 60
    task_id: str = ""
    spec_id: str = ""
    urgency: str = Urgency.NORMAL.value
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Checkpoint:
        """Create from dictionary."""
        return cls(
            id=data.get("id", str(uuid.uuid4())),
            type=data.get("type", CheckpointType.APPROVAL.value),
            trigger=data.get("trigger", ""),
            context=data.get("context", {}),
            status=data.get("status", CheckpointStatus.PENDING.value),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
            resolved_at=data.get("resolved_at"),
            resolved_by=data.get("resolved_by"),
            feedback=data.get("feedback"),
            timeout_minutes=data.get("timeout_minutes", 60),
            task_id=data.get("task_id", ""),
            spec_id=data.get("spec_id", ""),
            urgency=data.get("urgency", Urgency.NORMAL.value),
            metadata=data.get("metadata", {}),
        )

    def is_pending(self) -> bool:
        """Check if checkpoint is still pending."""
        return self.status == CheckpointStatus.PENDING.value

    def is_resolved(self) -> bool:
        """Check if checkpoint has been resolved."""
        return self.status in [
            CheckpointStatus.APPROVED.value,
            CheckpointStatus.REJECTED.value,
        ]

    def is_timed_out(self) -> bool:
        """Check if checkpoint has timed out."""
        if self.status != CheckpointStatus.PENDING.value:
            return False

        created = datetime.fromisoformat(self.created_at.replace("Z", "+00:00"))
        now = datetime.now(timezone.utc)
        elapsed_minutes = (now - created).total_seconds() / 60

        return elapsed_minutes >= self.timeout_minutes

    def resolve(
        self,
        status: CheckpointStatus | str,
        resolved_by: str,
        feedback: str | None = None,
    ) -> None:
        """Resolve the checkpoint."""
        if isinstance(status, CheckpointStatus):
            status = status.value

        self.status = status
        self.resolved_by = resolved_by
        self.resolved_at = datetime.now(timezone.utc).isoformat()
        self.feedback = feedback


@dataclass
class EscalationConfig:
    """
    Configuration for an escalation level.

    Attributes:
        level: Escalation level (notify, alert, pause, block)
        actions: List of actions to take
        notification_channels: List of notification channels to use
        auto_resolve_minutes: Auto-resolve after N minutes (0 = disabled)
        require_human: Whether human input is required
    """

    level: str = EscalationLevel.NOTIFY.value
    actions: list[str] = field(default_factory=list)
    notification_channels: list[str] = field(default_factory=list)
    auto_resolve_minutes: int = 0
    require_human: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> EscalationConfig:
        """Create from dictionary."""
        return cls(
            level=data.get("level", EscalationLevel.NOTIFY.value),
            actions=data.get("actions", []),
            notification_channels=data.get("notification_channels", []),
            auto_resolve_minutes=data.get("auto_resolve_minutes", 0),
            require_human=data.get("require_human", False),
        )


@dataclass
class Escalation:
    """
    Represents an escalation event.

    Escalations are created when something needs attention beyond
    the normal automation flow.

    Attributes:
        id: Unique escalation identifier
        level: Escalation level (notify, alert, pause, block)
        task_id: Related task ID
        reason: Why the escalation was triggered
        context: Additional context
        status: Current status (pending, acknowledged, resolved)
        created_at: ISO timestamp of creation
        resolved_at: ISO timestamp of resolution
        resolved_by: Who resolved the escalation
        resolution: Resolution details
        checkpoint_id: Related checkpoint ID (if any)
        metadata: Additional metadata
    """

    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    level: str = EscalationLevel.NOTIFY.value
    task_id: str = ""
    reason: str = ""
    context: dict[str, Any] = field(default_factory=dict)
    status: str = "pending"  # pending, acknowledged, resolved
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    resolved_at: str | None = None
    resolved_by: str | None = None
    resolution: str | None = None
    checkpoint_id: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Escalation:
        """Create from dictionary."""
        return cls(
            id=data.get("id", str(uuid.uuid4())),
            level=data.get("level", EscalationLevel.NOTIFY.value),
            task_id=data.get("task_id", ""),
            reason=data.get("reason", ""),
            context=data.get("context", {}),
            status=data.get("status", "pending"),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
            resolved_at=data.get("resolved_at"),
            resolved_by=data.get("resolved_by"),
            resolution=data.get("resolution"),
            checkpoint_id=data.get("checkpoint_id"),
            metadata=data.get("metadata", {}),
        )

    def is_blocking(self) -> bool:
        """Check if this escalation blocks execution."""
        return self.level in [
            EscalationLevel.PAUSE.value,
            EscalationLevel.BLOCK.value,
        ]

    def acknowledge(self, by: str) -> None:
        """Mark escalation as acknowledged."""
        self.status = "acknowledged"
        self.metadata["acknowledged_by"] = by
        self.metadata["acknowledged_at"] = datetime.now(timezone.utc).isoformat()

    def resolve(self, by: str, resolution: str) -> None:
        """Resolve the escalation."""
        self.status = "resolved"
        self.resolved_by = by
        self.resolved_at = datetime.now(timezone.utc).isoformat()
        self.resolution = resolution


@dataclass
class ApprovalRequest:
    """
    Represents a request for human approval.

    Approval requests are created from checkpoints and presented
    to the user for action.

    Attributes:
        checkpoint_id: ID of the checkpoint requiring approval
        task_id: Related task ID
        description: Human-readable description of what needs approval
        urgency: Urgency level (low, normal, high, critical)
        options: Available response options
        context_summary: Summary of the context for the user
        created_at: ISO timestamp of creation
        expires_at: ISO timestamp of expiration
        metadata: Additional metadata
    """

    checkpoint_id: str = ""
    task_id: str = ""
    description: str = ""
    urgency: str = Urgency.NORMAL.value
    options: list[str] = field(default_factory=lambda: ["approve", "reject", "defer"])
    context_summary: str = ""
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    expires_at: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ApprovalRequest:
        """Create from dictionary."""
        return cls(
            checkpoint_id=data.get("checkpoint_id", ""),
            task_id=data.get("task_id", ""),
            description=data.get("description", ""),
            urgency=data.get("urgency", Urgency.NORMAL.value),
            options=data.get("options", ["approve", "reject", "defer"]),
            context_summary=data.get("context_summary", ""),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
            expires_at=data.get("expires_at"),
            metadata=data.get("metadata", {}),
        )

    def is_expired(self) -> bool:
        """Check if the request has expired."""
        if not self.expires_at:
            return False

        expires = datetime.fromisoformat(self.expires_at.replace("Z", "+00:00"))
        return datetime.now(timezone.utc) > expires


@dataclass
class ApprovalResponse:
    """
    Response to an approval request.

    Attributes:
        checkpoint_id: ID of the checkpoint being responded to
        approved: Whether the request was approved
        action: The action taken (approve, reject, defer)
        feedback: Optional feedback from the user
        responded_by: Who responded
        responded_at: When the response was given
        conditions: Any conditions attached to the approval
    """

    checkpoint_id: str = ""
    approved: bool = False
    action: str = "reject"
    feedback: str | None = None
    responded_by: str = "user"
    responded_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    conditions: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ApprovalResponse:
        """Create from dictionary."""
        return cls(
            checkpoint_id=data.get("checkpoint_id", ""),
            approved=data.get("approved", False),
            action=data.get("action", "reject"),
            feedback=data.get("feedback"),
            responded_by=data.get("responded_by", "user"),
            responded_at=data.get(
                "responded_at", datetime.now(timezone.utc).isoformat()
            ),
            conditions=data.get("conditions", []),
        )


@dataclass
class GovernanceContext:
    """
    Context passed to governance policies for evaluation.

    Attributes:
        task_id: Task identifier
        task_description: Description of the task
        agent_type: Type of agent performing the task
        confidence: Agent's confidence level (0.0-1.0)
        risk_level: Detected risk level
        affected_files: Files that will be affected
        external_apis: External APIs being called
        security_implications: Security-related concerns
        production_impact: Whether production is affected
        metadata: Additional metadata
    """

    task_id: str = ""
    task_description: str = ""
    agent_type: str = ""
    confidence: float = 1.0
    risk_level: str = "low"  # low, medium, high, critical
    affected_files: list[str] = field(default_factory=list)
    external_apis: list[str] = field(default_factory=list)
    security_implications: list[str] = field(default_factory=list)
    production_impact: bool = False
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> GovernanceContext:
        """Create from dictionary."""
        return cls(
            task_id=data.get("task_id", ""),
            task_description=data.get("task_description", ""),
            agent_type=data.get("agent_type", ""),
            confidence=data.get("confidence", 1.0),
            risk_level=data.get("risk_level", "low"),
            affected_files=data.get("affected_files", []),
            external_apis=data.get("external_apis", []),
            security_implications=data.get("security_implications", []),
            production_impact=data.get("production_impact", False),
            metadata=data.get("metadata", {}),
        )
