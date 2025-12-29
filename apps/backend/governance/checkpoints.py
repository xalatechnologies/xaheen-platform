"""
Checkpoint Manager
==================

Manages human-in-the-loop checkpoints for the governance module.
Handles checkpoint creation, storage, approval waiting, and timeout handling.
"""

from __future__ import annotations

import asyncio
import fcntl
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Protocol

from .config import GovernanceConfig
from .models import (
    Checkpoint,
    CheckpointStatus,
    CheckpointType,
    EscalationLevel,
    GovernanceAction,
    GovernanceContext,
    Urgency,
)
from .policies import GovernancePolicy, PolicyRegistry, create_default_registry

logger = logging.getLogger(__name__)


# Checkpoint storage filename
CHECKPOINTS_FILE = "checkpoints.json"

# Maximum checkpoints to keep in storage
MAX_CHECKPOINTS = 1000


class Notifier(Protocol):
    """Protocol for checkpoint notification handlers."""

    def notify(
        self,
        checkpoint: Checkpoint,
        message: str,
        channels: list[str],
    ) -> None:
        """Send notification about a checkpoint."""
        ...


class DefaultNotifier:
    """Default notifier that logs to the standard logger."""

    def notify(
        self,
        checkpoint: Checkpoint,
        message: str,
        channels: list[str],
    ) -> None:
        """Log notification message."""
        level = logging.WARNING if checkpoint.urgency in ["high", "critical"] else logging.INFO
        logger.log(level, f"[Checkpoint {checkpoint.id}] {message}")


class CheckpointManager:
    """
    Manages checkpoint lifecycle and storage.

    Handles creating checkpoints, waiting for approval,
    and persisting checkpoint state to disk.
    """

    def __init__(
        self,
        spec_dir: Path,
        config: GovernanceConfig | None = None,
        notifier: Notifier | None = None,
        policy_registry: PolicyRegistry | None = None,
    ) -> None:
        """
        Initialize the checkpoint manager.

        Args:
            spec_dir: Directory for storing checkpoint data
            config: Governance configuration
            notifier: Notification handler
            policy_registry: Registry of governance policies
        """
        self.spec_dir = Path(spec_dir)
        self.config = config or GovernanceConfig()
        self.notifier = notifier or DefaultNotifier()
        self.policy_registry = policy_registry or create_default_registry()

        # Ensure directory exists
        self.spec_dir.mkdir(parents=True, exist_ok=True)

        # In-memory cache of checkpoints
        self._checkpoints: dict[str, Checkpoint] = {}

        # Callbacks for checkpoint events
        self._on_checkpoint_created: list[Callable[[Checkpoint], None]] = []
        self._on_checkpoint_resolved: list[Callable[[Checkpoint], None]] = []

        # Load existing checkpoints
        self._load_checkpoints()

    @property
    def storage_path(self) -> Path:
        """Get the path to the checkpoints storage file."""
        return self.spec_dir / CHECKPOINTS_FILE

    def _load_checkpoints(self) -> None:
        """Load checkpoints from storage."""
        if not self.storage_path.exists():
            return

        try:
            with open(self.storage_path, "r") as f:
                data = json.load(f)

            for cp_data in data.get("checkpoints", []):
                checkpoint = Checkpoint.from_dict(cp_data)
                self._checkpoints[checkpoint.id] = checkpoint

        except (json.JSONDecodeError, OSError) as e:
            logger.warning(f"Failed to load checkpoints: {e}")

    def _save_checkpoints(self) -> None:
        """Save checkpoints to storage with file locking."""
        # Limit stored checkpoints
        if len(self._checkpoints) > MAX_CHECKPOINTS:
            # Keep only the most recent checkpoints
            sorted_checkpoints = sorted(
                self._checkpoints.values(),
                key=lambda c: c.created_at,
                reverse=True,
            )
            self._checkpoints = {
                c.id: c for c in sorted_checkpoints[:MAX_CHECKPOINTS]
            }

        data = {
            "version": 1,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "checkpoints": [c.to_dict() for c in self._checkpoints.values()],
        }

        # Write with file locking for concurrent access safety
        temp_path = self.storage_path.with_suffix(".tmp")
        try:
            with open(temp_path, "w") as f:
                fcntl.flock(f.fileno(), fcntl.LOCK_EX)
                try:
                    json.dump(data, f, indent=2)
                finally:
                    fcntl.flock(f.fileno(), fcntl.LOCK_UN)

            temp_path.replace(self.storage_path)

        except OSError as e:
            logger.error(f"Failed to save checkpoints: {e}")
            if temp_path.exists():
                temp_path.unlink()
            raise

    def _load_checkpoint(self, checkpoint_id: str) -> Checkpoint | None:
        """
        Load a specific checkpoint from storage.

        Args:
            checkpoint_id: The checkpoint ID

        Returns:
            The checkpoint or None if not found
        """
        # Check in-memory cache first
        if checkpoint_id in self._checkpoints:
            return self._checkpoints[checkpoint_id]

        # Reload from storage
        self._load_checkpoints()
        return self._checkpoints.get(checkpoint_id)

    def _save_checkpoint(self, checkpoint: Checkpoint) -> None:
        """
        Save a specific checkpoint.

        Args:
            checkpoint: The checkpoint to save
        """
        self._checkpoints[checkpoint.id] = checkpoint
        self._save_checkpoints()

    def should_checkpoint(
        self,
        task: str,
        context: GovernanceContext,
    ) -> tuple[bool, GovernancePolicy | None, str]:
        """
        Determine if a checkpoint is needed for the given task.

        Args:
            task: Task description
            context: Governance context

        Returns:
            Tuple of (should_checkpoint, triggering_policy, reason)
        """
        if not self.config.is_enabled():
            return False, None, ""

        if self.config.is_manual_mode():
            # In manual mode, checkpoints are explicitly requested
            return False, None, ""

        # Evaluate policies
        policy, action = self.policy_registry.get_highest_action(task, context)

        if action == GovernanceAction.ALLOW:
            return False, None, ""

        if policy:
            reason = policy.get_reason(task, context)
            return True, policy, reason

        return False, None, ""

    def create_checkpoint(
        self,
        checkpoint_type: CheckpointType | str,
        trigger: str,
        context: dict[str, Any],
        task_id: str = "",
        spec_id: str = "",
        urgency: Urgency | str = Urgency.NORMAL,
        timeout_minutes: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> Checkpoint:
        """
        Create a new checkpoint.

        Args:
            checkpoint_type: Type of checkpoint
            trigger: What triggered the checkpoint
            context: Context information
            task_id: Related task ID
            spec_id: Related spec ID
            urgency: Urgency level
            timeout_minutes: Timeout in minutes (uses config default if None)
            metadata: Additional metadata

        Returns:
            The created checkpoint
        """
        if isinstance(checkpoint_type, CheckpointType):
            checkpoint_type = checkpoint_type.value

        if isinstance(urgency, Urgency):
            urgency = urgency.value

        checkpoint = Checkpoint(
            type=checkpoint_type,
            trigger=trigger,
            context=context,
            status=CheckpointStatus.PENDING.value,
            task_id=task_id,
            spec_id=spec_id,
            urgency=urgency,
            timeout_minutes=timeout_minutes or self.config.checkpoint_timeout_minutes,
            metadata=metadata or {},
        )

        self._save_checkpoint(checkpoint)

        # Notify about the checkpoint
        self._notify_checkpoint_created(checkpoint)

        # Invoke callbacks
        for callback in self._on_checkpoint_created:
            try:
                callback(checkpoint)
            except Exception as e:
                logger.warning(f"Checkpoint callback failed: {e}")

        return checkpoint

    def request_approval(
        self,
        task: str,
        routing: dict[str, Any],
        reason: str,
        context: GovernanceContext | None = None,
        policy: GovernancePolicy | None = None,
    ) -> Checkpoint:
        """
        Request human approval for a task.

        Args:
            task: Task description
            routing: Routing information
            reason: Why approval is needed
            context: Governance context
            policy: Triggering policy (if any)

        Returns:
            The created checkpoint
        """
        checkpoint_type = CheckpointType.APPROVAL
        urgency = Urgency.NORMAL

        if policy:
            checkpoint_type = policy.get_checkpoint_type()
            urgency = policy.get_urgency()

        checkpoint_context = {
            "task": task,
            "routing": routing,
            "reason": reason,
        }

        if context:
            checkpoint_context["governance_context"] = context.to_dict()

        if policy:
            checkpoint_context["policy"] = policy.to_dict()

        return self.create_checkpoint(
            checkpoint_type=checkpoint_type,
            trigger=reason,
            context=checkpoint_context,
            task_id=context.task_id if context else "",
            urgency=urgency,
            metadata={"policy_name": policy.name if policy else None},
        )

    def wait_for_approval(
        self,
        checkpoint: Checkpoint | str,
        timeout: int | None = None,
        poll_interval: float = 1.0,
    ) -> Checkpoint:
        """
        Wait synchronously for checkpoint approval.

        Args:
            checkpoint: Checkpoint or checkpoint ID
            timeout: Timeout in seconds (uses checkpoint timeout if None)
            poll_interval: Seconds between status checks

        Returns:
            The resolved checkpoint

        Raises:
            TimeoutError: If approval times out
        """
        if isinstance(checkpoint, str):
            checkpoint = self._load_checkpoint(checkpoint)
            if not checkpoint:
                raise ValueError(f"Checkpoint {checkpoint} not found")

        timeout_seconds = timeout or (checkpoint.timeout_minutes * 60)
        start_time = time.time()

        while True:
            # Reload checkpoint to get latest status
            current = self._load_checkpoint(checkpoint.id)
            if not current:
                raise ValueError(f"Checkpoint {checkpoint.id} not found")

            if current.is_resolved():
                return current

            if current.is_timed_out():
                current.status = CheckpointStatus.TIMEOUT.value
                self._save_checkpoint(current)
                raise TimeoutError(f"Checkpoint {current.id} timed out")

            elapsed = time.time() - start_time
            if elapsed >= timeout_seconds:
                current.status = CheckpointStatus.TIMEOUT.value
                self._save_checkpoint(current)
                raise TimeoutError(f"Wait for checkpoint {current.id} timed out")

            time.sleep(poll_interval)

    async def wait_for_approval_async(
        self,
        checkpoint: Checkpoint | str,
        timeout: int | None = None,
        poll_interval: float = 1.0,
    ) -> Checkpoint:
        """
        Wait asynchronously for checkpoint approval.

        Args:
            checkpoint: Checkpoint or checkpoint ID
            timeout: Timeout in seconds (uses checkpoint timeout if None)
            poll_interval: Seconds between status checks

        Returns:
            The resolved checkpoint

        Raises:
            TimeoutError: If approval times out
        """
        if isinstance(checkpoint, str):
            checkpoint = self._load_checkpoint(checkpoint)
            if not checkpoint:
                raise ValueError(f"Checkpoint {checkpoint} not found")

        timeout_seconds = timeout or (checkpoint.timeout_minutes * 60)
        start_time = time.time()

        while True:
            # Reload checkpoint to get latest status
            current = self._load_checkpoint(checkpoint.id)
            if not current:
                raise ValueError(f"Checkpoint {checkpoint.id} not found")

            if current.is_resolved():
                return current

            if current.is_timed_out():
                current.status = CheckpointStatus.TIMEOUT.value
                self._save_checkpoint(current)
                raise TimeoutError(f"Checkpoint {current.id} timed out")

            elapsed = time.time() - start_time
            if elapsed >= timeout_seconds:
                current.status = CheckpointStatus.TIMEOUT.value
                self._save_checkpoint(current)
                raise TimeoutError(f"Wait for checkpoint {current.id} timed out")

            await asyncio.sleep(poll_interval)

    def resolve_checkpoint(
        self,
        checkpoint_id: str,
        status: CheckpointStatus | str,
        resolved_by: str,
        feedback: str | None = None,
    ) -> Checkpoint:
        """
        Resolve a checkpoint.

        Args:
            checkpoint_id: The checkpoint ID
            status: Resolution status (approved, rejected)
            resolved_by: Who resolved the checkpoint
            feedback: Optional feedback

        Returns:
            The resolved checkpoint

        Raises:
            ValueError: If checkpoint not found
        """
        checkpoint = self._load_checkpoint(checkpoint_id)
        if not checkpoint:
            raise ValueError(f"Checkpoint {checkpoint_id} not found")

        if isinstance(status, CheckpointStatus):
            status = status.value

        checkpoint.resolve(status, resolved_by, feedback)
        self._save_checkpoint(checkpoint)

        # Invoke callbacks
        for callback in self._on_checkpoint_resolved:
            try:
                callback(checkpoint)
            except Exception as e:
                logger.warning(f"Checkpoint resolved callback failed: {e}")

        return checkpoint

    def approve(
        self,
        checkpoint_id: str,
        approved_by: str = "user",
        feedback: str | None = None,
    ) -> Checkpoint:
        """
        Approve a checkpoint.

        Args:
            checkpoint_id: The checkpoint ID
            approved_by: Who approved
            feedback: Optional feedback

        Returns:
            The approved checkpoint
        """
        return self.resolve_checkpoint(
            checkpoint_id,
            CheckpointStatus.APPROVED,
            approved_by,
            feedback,
        )

    def reject(
        self,
        checkpoint_id: str,
        rejected_by: str = "user",
        feedback: str | None = None,
    ) -> Checkpoint:
        """
        Reject a checkpoint.

        Args:
            checkpoint_id: The checkpoint ID
            rejected_by: Who rejected
            feedback: Optional feedback

        Returns:
            The rejected checkpoint
        """
        return self.resolve_checkpoint(
            checkpoint_id,
            CheckpointStatus.REJECTED,
            rejected_by,
            feedback,
        )

    def escalate(
        self,
        checkpoint_id: str,
        level: EscalationLevel | str,
        reason: str,
    ) -> Checkpoint:
        """
        Escalate a checkpoint.

        Args:
            checkpoint_id: The checkpoint ID
            level: Escalation level
            reason: Reason for escalation

        Returns:
            The escalated checkpoint
        """
        checkpoint = self._load_checkpoint(checkpoint_id)
        if not checkpoint:
            raise ValueError(f"Checkpoint {checkpoint_id} not found")

        if isinstance(level, EscalationLevel):
            level = level.value

        checkpoint.status = CheckpointStatus.ESCALATED.value
        checkpoint.metadata["escalation_level"] = level
        checkpoint.metadata["escalation_reason"] = reason
        checkpoint.metadata["escalated_at"] = datetime.now(timezone.utc).isoformat()

        self._save_checkpoint(checkpoint)

        return checkpoint

    def cancel(self, checkpoint_id: str) -> Checkpoint:
        """
        Cancel a checkpoint.

        Args:
            checkpoint_id: The checkpoint ID

        Returns:
            The cancelled checkpoint
        """
        checkpoint = self._load_checkpoint(checkpoint_id)
        if not checkpoint:
            raise ValueError(f"Checkpoint {checkpoint_id} not found")

        checkpoint.status = CheckpointStatus.CANCELLED.value
        checkpoint.resolved_at = datetime.now(timezone.utc).isoformat()
        self._save_checkpoint(checkpoint)

        return checkpoint

    def get_checkpoint(self, checkpoint_id: str) -> Checkpoint | None:
        """Get a checkpoint by ID."""
        return self._load_checkpoint(checkpoint_id)

    def get_pending_checkpoints(
        self,
        task_id: str | None = None,
        spec_id: str | None = None,
    ) -> list[Checkpoint]:
        """
        Get all pending checkpoints.

        Args:
            task_id: Optional filter by task ID
            spec_id: Optional filter by spec ID

        Returns:
            List of pending checkpoints
        """
        self._load_checkpoints()

        pending = []
        for checkpoint in self._checkpoints.values():
            if checkpoint.status != CheckpointStatus.PENDING.value:
                continue

            if task_id and checkpoint.task_id != task_id:
                continue

            if spec_id and checkpoint.spec_id != spec_id:
                continue

            # Check for timeout
            if checkpoint.is_timed_out():
                checkpoint.status = CheckpointStatus.TIMEOUT.value
                self._save_checkpoint(checkpoint)
                continue

            pending.append(checkpoint)

        return sorted(pending, key=lambda c: c.created_at)

    def get_all_checkpoints(
        self,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Checkpoint]:
        """
        Get all checkpoints with pagination.

        Args:
            limit: Maximum number of checkpoints
            offset: Number of checkpoints to skip

        Returns:
            List of checkpoints
        """
        self._load_checkpoints()

        sorted_checkpoints = sorted(
            self._checkpoints.values(),
            key=lambda c: c.created_at,
            reverse=True,
        )

        return sorted_checkpoints[offset : offset + limit]

    def _notify_checkpoint_created(self, checkpoint: Checkpoint) -> None:
        """Send notification for checkpoint creation."""
        if not self.config.notifications.enabled:
            return

        message = f"Checkpoint required: {checkpoint.trigger}"
        channels = self.config.notifications.channels

        self.notifier.notify(checkpoint, message, channels)

    def on_checkpoint_created(
        self,
        callback: Callable[[Checkpoint], None],
    ) -> None:
        """Register callback for checkpoint creation."""
        self._on_checkpoint_created.append(callback)

    def on_checkpoint_resolved(
        self,
        callback: Callable[[Checkpoint], None],
    ) -> None:
        """Register callback for checkpoint resolution."""
        self._on_checkpoint_resolved.append(callback)

    def cleanup_old_checkpoints(self, days: int = 30) -> int:
        """
        Remove checkpoints older than specified days.

        Args:
            days: Age threshold in days

        Returns:
            Number of checkpoints removed
        """
        self._load_checkpoints()

        now = datetime.now(timezone.utc)
        removed = 0

        for checkpoint_id, checkpoint in list(self._checkpoints.items()):
            created = datetime.fromisoformat(
                checkpoint.created_at.replace("Z", "+00:00")
            )
            age_days = (now - created).days

            if age_days > days:
                del self._checkpoints[checkpoint_id]
                removed += 1

        if removed > 0:
            self._save_checkpoints()

        return removed
