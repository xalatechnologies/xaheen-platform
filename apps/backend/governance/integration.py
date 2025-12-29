"""
Governance Integration
======================

Integration layer connecting governance module with events and audit systems.
Provides event emission for governance actions and audit logging.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import TYPE_CHECKING

from .approval_workflow import ApprovalWorkflow
from .checkpoints import CheckpointManager
from .config import GovernanceConfig
from .escalation import EscalationHandler
from .models import (
    ApprovalRequest,
    ApprovalResponse,
    Checkpoint,
    CheckpointStatus,
    Escalation,
    EscalationLevel,
    GovernanceContext,
)

if TYPE_CHECKING:
    from events import EventBus
    from audit import DecisionLogger

logger = logging.getLogger(__name__)


class GovernanceEventEmitter:
    """
    Emits governance events to the event bus.

    Integrates with the XAHEEN event system to emit
    HUMAN_APPROVAL_REQUESTED, HUMAN_APPROVAL_GRANTED, etc.
    """

    def __init__(
        self,
        event_bus: EventBus,
        project_id: str,
        spec_id: str | None = None,
    ) -> None:
        """
        Initialize the event emitter.

        Args:
            event_bus: Event bus instance
            project_id: Project identifier
            spec_id: Optional spec identifier
        """
        self.event_bus = event_bus
        self.project_id = project_id
        self.spec_id = spec_id

    async def emit_checkpoint_created(self, checkpoint: Checkpoint) -> str:
        """Emit event when checkpoint is created."""
        return await self.event_bus.emit(
            event_type="human:approval:requested",
            source="governance",
            project_id=self.project_id,
            payload={
                "checkpoint_id": checkpoint.id,
                "checkpoint_type": checkpoint.type,
                "trigger": checkpoint.trigger,
                "urgency": checkpoint.urgency,
                "task_id": checkpoint.task_id,
            },
            spec_id=self.spec_id or checkpoint.spec_id,
        )

    async def emit_checkpoint_resolved(self, checkpoint: Checkpoint) -> str:
        """Emit event when checkpoint is resolved."""
        event_type = (
            "human:approval:granted"
            if checkpoint.status == CheckpointStatus.APPROVED.value
            else "human:approval:denied"
        )

        return await self.event_bus.emit(
            event_type=event_type,
            source="governance",
            project_id=self.project_id,
            payload={
                "checkpoint_id": checkpoint.id,
                "status": checkpoint.status,
                "resolved_by": checkpoint.resolved_by,
                "feedback": checkpoint.feedback,
                "task_id": checkpoint.task_id,
            },
            spec_id=self.spec_id or checkpoint.spec_id,
        )

    async def emit_escalation_created(self, escalation: Escalation) -> str:
        """Emit event when escalation is created."""
        return await self.event_bus.emit(
            event_type="human:intervention:requested",
            source="governance",
            project_id=self.project_id,
            payload={
                "escalation_id": escalation.id,
                "level": escalation.level,
                "reason": escalation.reason,
                "task_id": escalation.task_id,
                "is_blocking": escalation.is_blocking(),
            },
            spec_id=self.spec_id,
        )

    async def emit_escalation_resolved(self, escalation: Escalation) -> str:
        """Emit event when escalation is resolved."""
        return await self.event_bus.emit(
            event_type="human:intervention:responded",
            source="governance",
            project_id=self.project_id,
            payload={
                "escalation_id": escalation.id,
                "resolved_by": escalation.resolved_by,
                "resolution": escalation.resolution,
                "task_id": escalation.task_id,
            },
            spec_id=self.spec_id,
        )

    async def emit_feedback_provided(
        self,
        checkpoint_id: str,
        feedback: str,
        provided_by: str,
    ) -> str:
        """Emit event when human feedback is provided."""
        return await self.event_bus.emit(
            event_type="human:feedback:provided",
            source="governance",
            project_id=self.project_id,
            payload={
                "checkpoint_id": checkpoint_id,
                "feedback": feedback,
                "provided_by": provided_by,
            },
            spec_id=self.spec_id,
        )


class GovernanceAuditLogger:
    """
    Logs governance decisions to the audit system.

    Integrates with DecisionLogger to record all approval
    and escalation decisions.
    """

    def __init__(
        self,
        decision_logger: DecisionLogger,
    ) -> None:
        """
        Initialize the audit logger.

        Args:
            decision_logger: Decision logger instance
        """
        self.decision_logger = decision_logger

    def log_checkpoint_created(
        self,
        checkpoint: Checkpoint,
        context: GovernanceContext | None = None,
    ) -> str:
        """Log checkpoint creation decision."""
        return self.decision_logger.log_decision(
            decision_type="approval",
            task_id=checkpoint.task_id,
            decision=f"Checkpoint created: {checkpoint.type}",
            rationale=checkpoint.trigger,
            confidence=1.0,
            input_data={
                "checkpoint_id": checkpoint.id,
                "checkpoint_type": checkpoint.type,
                "trigger": checkpoint.trigger,
            },
            context=context.to_dict() if context else {},
            outcome="pending",
            tags=["governance", "checkpoint", checkpoint.type],
        ).id

    def log_approval_decision(
        self,
        checkpoint: Checkpoint,
        response: ApprovalResponse,
    ) -> str:
        """Log approval decision."""
        return self.decision_logger.log_approval(
            checkpoint=checkpoint.id,
            approved=response.approved,
            approved_by=response.responded_by,
            feedback=response.feedback or "",
            conditions=response.conditions,
            task_id=checkpoint.task_id,
        )

    def log_escalation_decision(
        self,
        escalation: Escalation,
        context: GovernanceContext | None = None,
    ) -> str:
        """Log escalation decision."""
        return self.decision_logger.log_escalation(
            task_id=escalation.task_id,
            reason=escalation.reason,
            escalate_to=escalation.level,
            context=context.to_dict() if context else {},
        )


class IntegratedGovernance:
    """
    Integrated governance system with events and audit support.

    Provides a unified interface for governance operations with
    automatic event emission and audit logging.
    """

    def __init__(
        self,
        spec_dir: Path,
        config: GovernanceConfig | None = None,
        event_bus: EventBus | None = None,
        decision_logger: DecisionLogger | None = None,
        project_id: str = "",
        spec_id: str | None = None,
    ) -> None:
        """
        Initialize integrated governance.

        Args:
            spec_dir: Directory for governance data
            config: Governance configuration
            event_bus: Optional event bus for event emission
            decision_logger: Optional decision logger for audit
            project_id: Project identifier
            spec_id: Spec identifier
        """
        self.spec_dir = Path(spec_dir)
        self.config = config or GovernanceConfig()
        self.project_id = project_id
        self.spec_id = spec_id

        # Core components
        self.checkpoint_manager = CheckpointManager(
            spec_dir=self.spec_dir,
            config=self.config,
        )

        self.escalation_handler = EscalationHandler(
            spec_dir=self.spec_dir,
            config=self.config,
        )

        self.workflow = ApprovalWorkflow(
            spec_dir=self.spec_dir,
            config=self.config,
            checkpoint_manager=self.checkpoint_manager,
            escalation_handler=self.escalation_handler,
        )

        # Integration components
        self._event_emitter: GovernanceEventEmitter | None = None
        self._audit_logger: GovernanceAuditLogger | None = None

        if event_bus:
            self._event_emitter = GovernanceEventEmitter(
                event_bus=event_bus,
                project_id=project_id,
                spec_id=spec_id,
            )

        if decision_logger:
            self._audit_logger = GovernanceAuditLogger(
                decision_logger=decision_logger,
            )

        # Register callbacks for event emission
        self._register_callbacks()

    def _register_callbacks(self) -> None:
        """Register callbacks for automatic event emission and audit logging."""
        # Checkpoint callbacks
        def on_checkpoint_created(checkpoint: Checkpoint) -> None:
            if self._audit_logger:
                self._audit_logger.log_checkpoint_created(checkpoint)

        def on_checkpoint_resolved(checkpoint: Checkpoint) -> None:
            # Audit logging is handled in process_response
            pass

        self.checkpoint_manager.on_checkpoint_created(on_checkpoint_created)
        self.checkpoint_manager.on_checkpoint_resolved(on_checkpoint_resolved)

        # Escalation callbacks
        def on_escalation_created(escalation: Escalation) -> None:
            if self._audit_logger:
                self._audit_logger.log_escalation_decision(escalation)

        self.escalation_handler.on_escalation_created(on_escalation_created)

    def should_checkpoint(
        self,
        task: str,
        context: GovernanceContext,
    ) -> tuple[bool, str]:
        """
        Check if a checkpoint is needed.

        Args:
            task: Task description
            context: Governance context

        Returns:
            Tuple of (should_checkpoint, reason)
        """
        should_check, policy, reason = self.checkpoint_manager.should_checkpoint(
            task, context
        )
        return should_check, reason

    async def request_approval(
        self,
        task: str,
        reason: str,
        context: GovernanceContext | None = None,
    ) -> Checkpoint:
        """
        Request human approval.

        Args:
            task: Task description
            reason: Reason for approval
            context: Governance context

        Returns:
            The created checkpoint
        """
        checkpoint = self.checkpoint_manager.request_approval(
            task=task,
            routing={},
            reason=reason,
            context=context,
        )

        # Emit event
        if self._event_emitter:
            await self._event_emitter.emit_checkpoint_created(checkpoint)

        return checkpoint

    async def process_approval_response(
        self,
        checkpoint_id: str,
        approved: bool,
        feedback: str | None = None,
        responded_by: str = "user",
    ) -> ApprovalResponse:
        """
        Process an approval response.

        Args:
            checkpoint_id: Checkpoint ID
            approved: Whether approved
            feedback: Optional feedback
            responded_by: Who responded

        Returns:
            The approval response
        """
        response = self.workflow.process_response(
            checkpoint_id=checkpoint_id,
            approved=approved,
            feedback=feedback,
            responded_by=responded_by,
        )

        # Get checkpoint for event emission
        checkpoint = self.checkpoint_manager.get_checkpoint(checkpoint_id)

        if checkpoint:
            # Emit event
            if self._event_emitter:
                await self._event_emitter.emit_checkpoint_resolved(checkpoint)

            # Audit log
            if self._audit_logger:
                self._audit_logger.log_approval_decision(checkpoint, response)

        return response

    async def escalate(
        self,
        task_id: str,
        reason: str,
        level: EscalationLevel | str,
        context: GovernanceContext | None = None,
    ) -> Escalation:
        """
        Escalate a task.

        Args:
            task_id: Task identifier
            reason: Reason for escalation
            level: Escalation level
            context: Governance context

        Returns:
            The created escalation
        """
        escalation = self.escalation_handler.escalate(
            task_id=task_id,
            reason=reason,
            level=level,
            context=context,
        )

        # Emit event
        if self._event_emitter:
            await self._event_emitter.emit_escalation_created(escalation)

        return escalation

    def get_pending_approvals(self) -> list[ApprovalRequest]:
        """Get all pending approval requests."""
        return self.workflow.get_pending_approvals(spec_id=self.spec_id)

    def get_blocking_escalations(self) -> list[Escalation]:
        """Get all blocking escalations."""
        return self.escalation_handler.get_blocking_escalations()

    def is_blocked(self, task_id: str) -> bool:
        """Check if a task is blocked."""
        return self.escalation_handler.is_blocked(task_id)


def create_integrated_governance(
    spec_dir: Path,
    config: GovernanceConfig | None = None,
    project_id: str = "",
    spec_id: str | None = None,
) -> IntegratedGovernance:
    """
    Create an integrated governance instance.

    This factory function creates governance with optional
    event bus and audit logger integration.

    Args:
        spec_dir: Directory for governance data
        config: Governance configuration
        project_id: Project identifier
        spec_id: Spec identifier

    Returns:
        IntegratedGovernance instance
    """
    # Try to get event bus
    event_bus = None
    try:
        from events import get_event_bus
        event_bus = get_event_bus()
    except ImportError:
        logger.debug("Events module not available")

    # Try to get decision logger
    decision_logger = None
    try:
        from audit import get_decision_logger
        decision_logger = get_decision_logger(
            spec_dir=spec_dir,
            project_id=project_id,
        )
    except ImportError:
        logger.debug("Audit module not available")

    return IntegratedGovernance(
        spec_dir=spec_dir,
        config=config,
        event_bus=event_bus,
        decision_logger=decision_logger,
        project_id=project_id,
        spec_id=spec_id,
    )
