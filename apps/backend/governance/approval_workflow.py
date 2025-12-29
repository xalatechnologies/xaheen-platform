"""
Approval Workflow
=================

Manages the approval workflow for checkpoints.
Handles creating approval requests, processing responses,
and integrating with the UI and event system.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

from .checkpoints import CheckpointManager
from .config import GovernanceConfig
from .escalation import EscalationHandler
from .models import (
    ApprovalRequest,
    ApprovalResponse,
    Checkpoint,
    CheckpointStatus,
    CheckpointType,
    EscalationLevel,
    Urgency,
)

logger = logging.getLogger(__name__)


class ApprovalWorkflow:
    """
    Manages the approval workflow for governance checkpoints.

    Coordinates between checkpoint management, escalation handling,
    and UI/event integration.
    """

    def __init__(
        self,
        spec_dir: Path,
        config: GovernanceConfig | None = None,
        checkpoint_manager: CheckpointManager | None = None,
        escalation_handler: EscalationHandler | None = None,
    ) -> None:
        """
        Initialize the approval workflow.

        Args:
            spec_dir: Directory for storing workflow data
            config: Governance configuration
            checkpoint_manager: Checkpoint manager instance
            escalation_handler: Escalation handler instance
        """
        self.spec_dir = Path(spec_dir)
        self.config = config or GovernanceConfig()

        self.checkpoint_manager = checkpoint_manager or CheckpointManager(
            spec_dir=self.spec_dir,
            config=self.config,
        )

        self.escalation_handler = escalation_handler or EscalationHandler(
            spec_dir=self.spec_dir,
            config=self.config,
        )

        # Callbacks for approval events
        self._on_approval_requested: list[Callable[[ApprovalRequest], None]] = []
        self._on_approval_processed: list[Callable[[ApprovalResponse], None]] = []

        # Pending async approvals (checkpoint_id -> Future)
        self._pending_futures: dict[str, asyncio.Future[ApprovalResponse]] = {}

    def create_approval_request(
        self,
        checkpoint: Checkpoint,
        description: str | None = None,
        context_summary: str | None = None,
        options: list[str] | None = None,
    ) -> ApprovalRequest:
        """
        Create an approval request from a checkpoint.

        Args:
            checkpoint: The checkpoint requiring approval
            description: Human-readable description
            context_summary: Summary of context for the user
            options: Available response options

        Returns:
            The created approval request
        """
        # Build description from checkpoint if not provided
        if not description:
            description = f"Approval required: {checkpoint.trigger}"
            if checkpoint.context.get("task"):
                description = f"{description}\nTask: {checkpoint.context['task']}"

        # Build context summary if not provided
        if not context_summary:
            context_summary = self._build_context_summary(checkpoint)

        # Calculate expiration
        expires_at = None
        if checkpoint.timeout_minutes > 0:
            expires = datetime.now(timezone.utc) + timedelta(
                minutes=checkpoint.timeout_minutes
            )
            expires_at = expires.isoformat()

        request = ApprovalRequest(
            checkpoint_id=checkpoint.id,
            task_id=checkpoint.task_id,
            description=description,
            urgency=checkpoint.urgency,
            options=options or ["approve", "reject", "defer"],
            context_summary=context_summary,
            expires_at=expires_at,
            metadata={
                "checkpoint_type": checkpoint.type,
                "trigger": checkpoint.trigger,
            },
        )

        # Invoke callbacks
        for callback in self._on_approval_requested:
            try:
                callback(request)
            except Exception as e:
                logger.warning(f"Approval request callback failed: {e}")

        return request

    def _build_context_summary(self, checkpoint: Checkpoint) -> str:
        """
        Build a context summary from checkpoint data.

        Args:
            checkpoint: The checkpoint

        Returns:
            Human-readable context summary
        """
        parts = []

        # Add trigger reason
        if checkpoint.trigger:
            parts.append(f"Trigger: {checkpoint.trigger}")

        # Add task info
        if checkpoint.context.get("task"):
            parts.append(f"Task: {checkpoint.context['task']}")

        # Add reason
        if checkpoint.context.get("reason"):
            parts.append(f"Reason: {checkpoint.context['reason']}")

        # Add policy info
        if checkpoint.context.get("policy"):
            policy = checkpoint.context["policy"]
            parts.append(f"Policy: {policy.get('name', 'unknown')}")

        # Add governance context
        if checkpoint.context.get("governance_context"):
            gov_ctx = checkpoint.context["governance_context"]
            if gov_ctx.get("risk_level"):
                parts.append(f"Risk Level: {gov_ctx['risk_level']}")
            if gov_ctx.get("confidence"):
                parts.append(f"Confidence: {gov_ctx['confidence']:.0%}")
            if gov_ctx.get("affected_files"):
                files = gov_ctx["affected_files"][:3]
                parts.append(f"Affected Files: {', '.join(files)}")
            if gov_ctx.get("security_implications"):
                implications = gov_ctx["security_implications"][:3]
                parts.append(f"Security: {', '.join(implications)}")

        return "\n".join(parts)

    def process_response(
        self,
        checkpoint_id: str,
        approved: bool,
        feedback: str | None = None,
        responded_by: str = "user",
        conditions: list[str] | None = None,
    ) -> ApprovalResponse:
        """
        Process a response to an approval request.

        Args:
            checkpoint_id: The checkpoint ID
            approved: Whether approved
            feedback: Optional feedback
            responded_by: Who responded
            conditions: Conditions attached to approval

        Returns:
            The approval response
        """
        # Determine action
        action = "approve" if approved else "reject"

        response = ApprovalResponse(
            checkpoint_id=checkpoint_id,
            approved=approved,
            action=action,
            feedback=feedback,
            responded_by=responded_by,
            conditions=conditions or [],
        )

        # Update checkpoint
        status = CheckpointStatus.APPROVED if approved else CheckpointStatus.REJECTED
        self.checkpoint_manager.resolve_checkpoint(
            checkpoint_id=checkpoint_id,
            status=status,
            resolved_by=responded_by,
            feedback=feedback,
        )

        # Invoke callbacks
        for callback in self._on_approval_processed:
            try:
                callback(response)
            except Exception as e:
                logger.warning(f"Approval processed callback failed: {e}")

        # Complete any pending future
        if checkpoint_id in self._pending_futures:
            future = self._pending_futures.pop(checkpoint_id)
            if not future.done():
                future.set_result(response)

        return response

    def defer_response(
        self,
        checkpoint_id: str,
        reason: str,
        responded_by: str = "user",
        escalate_to: EscalationLevel | str | None = None,
    ) -> ApprovalResponse:
        """
        Defer an approval request.

        Args:
            checkpoint_id: The checkpoint ID
            reason: Reason for deferral
            responded_by: Who deferred
            escalate_to: Optional level to escalate to

        Returns:
            The approval response
        """
        response = ApprovalResponse(
            checkpoint_id=checkpoint_id,
            approved=False,
            action="defer",
            feedback=reason,
            responded_by=responded_by,
        )

        # Escalate if requested
        if escalate_to:
            checkpoint = self.checkpoint_manager.get_checkpoint(checkpoint_id)
            if checkpoint:
                if isinstance(escalate_to, EscalationLevel):
                    escalate_to = escalate_to.value

                self.escalation_handler.escalate(
                    task_id=checkpoint.task_id,
                    reason=f"Deferred: {reason}",
                    level=escalate_to,
                    checkpoint_id=checkpoint_id,
                )

                self.checkpoint_manager.escalate(
                    checkpoint_id=checkpoint_id,
                    level=escalate_to,
                    reason=reason,
                )

        # Invoke callbacks
        for callback in self._on_approval_processed:
            try:
                callback(response)
            except Exception as e:
                logger.warning(f"Approval processed callback failed: {e}")

        return response

    def get_pending_approvals(
        self,
        spec_id: str | None = None,
        task_id: str | None = None,
    ) -> list[ApprovalRequest]:
        """
        Get all pending approval requests.

        Args:
            spec_id: Optional filter by spec ID
            task_id: Optional filter by task ID

        Returns:
            List of pending approval requests
        """
        checkpoints = self.checkpoint_manager.get_pending_checkpoints(
            task_id=task_id,
            spec_id=spec_id,
        )

        requests = []
        for checkpoint in checkpoints:
            # Only include approval and review checkpoints
            if checkpoint.type not in [
                CheckpointType.APPROVAL.value,
                CheckpointType.REVIEW.value,
                CheckpointType.CONFIRMATION.value,
            ]:
                continue

            request = self.create_approval_request(checkpoint)
            requests.append(request)

        # Sort by urgency and creation time
        urgency_order = {
            Urgency.CRITICAL.value: 0,
            Urgency.HIGH.value: 1,
            Urgency.NORMAL.value: 2,
            Urgency.LOW.value: 3,
        }

        requests.sort(
            key=lambda r: (urgency_order.get(r.urgency, 2), r.created_at)
        )

        return requests

    def get_approval_count(
        self,
        spec_id: str | None = None,
    ) -> dict[str, int]:
        """
        Get counts of pending approvals by urgency.

        Args:
            spec_id: Optional filter by spec ID

        Returns:
            Dictionary of urgency -> count
        """
        requests = self.get_pending_approvals(spec_id=spec_id)

        counts = {
            "total": len(requests),
            Urgency.CRITICAL.value: 0,
            Urgency.HIGH.value: 0,
            Urgency.NORMAL.value: 0,
            Urgency.LOW.value: 0,
        }

        for request in requests:
            if request.urgency in counts:
                counts[request.urgency] += 1

        return counts

    async def wait_for_approval_async(
        self,
        checkpoint: Checkpoint | str,
        timeout: int | None = None,
    ) -> ApprovalResponse:
        """
        Wait asynchronously for approval (non-blocking).

        This method returns a future that will complete when
        the approval is processed.

        Args:
            checkpoint: Checkpoint or checkpoint ID
            timeout: Timeout in seconds

        Returns:
            The approval response

        Raises:
            TimeoutError: If approval times out
            ValueError: If checkpoint not found
        """
        if isinstance(checkpoint, str):
            checkpoint_obj = self.checkpoint_manager.get_checkpoint(checkpoint)
            if not checkpoint_obj:
                raise ValueError(f"Checkpoint {checkpoint} not found")
            checkpoint_id = checkpoint
        else:
            checkpoint_id = checkpoint.id
            checkpoint_obj = checkpoint

        # Check if already resolved
        current = self.checkpoint_manager.get_checkpoint(checkpoint_id)
        if current and current.is_resolved():
            return ApprovalResponse(
                checkpoint_id=checkpoint_id,
                approved=current.status == CheckpointStatus.APPROVED.value,
                action="approve" if current.status == CheckpointStatus.APPROVED.value else "reject",
                feedback=current.feedback,
                responded_by=current.resolved_by or "unknown",
            )

        # Create future for async waiting
        loop = asyncio.get_event_loop()
        future: asyncio.Future[ApprovalResponse] = loop.create_future()
        self._pending_futures[checkpoint_id] = future

        # Wait with timeout
        timeout_seconds = timeout or (checkpoint_obj.timeout_minutes * 60)
        try:
            return await asyncio.wait_for(future, timeout=timeout_seconds)
        except asyncio.TimeoutError:
            # Clean up future
            self._pending_futures.pop(checkpoint_id, None)

            # Mark checkpoint as timed out
            self.checkpoint_manager.resolve_checkpoint(
                checkpoint_id=checkpoint_id,
                status=CheckpointStatus.TIMEOUT,
                resolved_by="system",
                feedback="Approval request timed out",
            )

            raise TimeoutError(f"Approval request {checkpoint_id} timed out")

    def request_and_wait(
        self,
        task: str,
        reason: str,
        context: dict[str, object] | None = None,
        urgency: Urgency | str = Urgency.NORMAL,
        timeout: int | None = None,
    ) -> tuple[bool, str | None]:
        """
        Request approval and wait synchronously.

        Convenience method that creates a checkpoint and waits for resolution.

        Args:
            task: Task description
            reason: Why approval is needed
            context: Additional context
            urgency: Urgency level
            timeout: Timeout in seconds

        Returns:
            Tuple of (approved, feedback)
        """
        if isinstance(urgency, Urgency):
            urgency_str = urgency.value
        else:
            urgency_str = urgency

        checkpoint = self.checkpoint_manager.create_checkpoint(
            checkpoint_type=CheckpointType.APPROVAL,
            trigger=reason,
            context={"task": task, **(context or {})},
            urgency=urgency_str,
            timeout_minutes=(timeout // 60) if timeout else None,
        )

        try:
            resolved = self.checkpoint_manager.wait_for_approval(
                checkpoint=checkpoint,
                timeout=timeout,
            )
            approved = resolved.status == CheckpointStatus.APPROVED.value
            return approved, resolved.feedback

        except TimeoutError:
            return False, "Approval request timed out"

    async def request_and_wait_async(
        self,
        task: str,
        reason: str,
        context: dict[str, object] | None = None,
        urgency: Urgency | str = Urgency.NORMAL,
        timeout: int | None = None,
    ) -> tuple[bool, str | None]:
        """
        Request approval and wait asynchronously.

        Async version of request_and_wait.

        Args:
            task: Task description
            reason: Why approval is needed
            context: Additional context
            urgency: Urgency level
            timeout: Timeout in seconds

        Returns:
            Tuple of (approved, feedback)
        """
        if isinstance(urgency, Urgency):
            urgency_str = urgency.value
        else:
            urgency_str = urgency

        checkpoint = self.checkpoint_manager.create_checkpoint(
            checkpoint_type=CheckpointType.APPROVAL,
            trigger=reason,
            context={"task": task, **(context or {})},
            urgency=urgency_str,
            timeout_minutes=(timeout // 60) if timeout else None,
        )

        try:
            response = await self.wait_for_approval_async(
                checkpoint=checkpoint,
                timeout=timeout,
            )
            return response.approved, response.feedback

        except TimeoutError:
            return False, "Approval request timed out"

    def on_approval_requested(
        self,
        callback: Callable[[ApprovalRequest], None],
    ) -> None:
        """Register callback for approval requests."""
        self._on_approval_requested.append(callback)

    def on_approval_processed(
        self,
        callback: Callable[[ApprovalResponse], None],
    ) -> None:
        """Register callback for processed approvals."""
        self._on_approval_processed.append(callback)

    def cancel_pending_approvals(
        self,
        task_id: str | None = None,
        spec_id: str | None = None,
    ) -> int:
        """
        Cancel all pending approvals.

        Args:
            task_id: Optional filter by task ID
            spec_id: Optional filter by spec ID

        Returns:
            Number of approvals cancelled
        """
        checkpoints = self.checkpoint_manager.get_pending_checkpoints(
            task_id=task_id,
            spec_id=spec_id,
        )

        cancelled = 0
        for checkpoint in checkpoints:
            try:
                self.checkpoint_manager.cancel(checkpoint.id)
                cancelled += 1

                # Complete any pending future with cancellation
                if checkpoint.id in self._pending_futures:
                    future = self._pending_futures.pop(checkpoint.id)
                    if not future.done():
                        future.cancel()

            except Exception as e:
                logger.warning(f"Failed to cancel checkpoint {checkpoint.id}: {e}")

        return cancelled
