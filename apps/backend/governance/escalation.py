"""
Escalation Handler
==================

Manages escalation of tasks and checkpoints to appropriate levels.
Provides notification, pause, and block functionality for governance.
"""

from __future__ import annotations

import fcntl
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Protocol

from .config import EscalationPolicyConfig, GovernanceConfig
from .models import (
    Escalation,
    EscalationConfig,
    EscalationLevel,
    GovernanceContext,
)

logger = logging.getLogger(__name__)


# Escalation storage filename
ESCALATIONS_FILE = "escalations.json"

# Maximum escalations to keep in storage
MAX_ESCALATIONS = 500


class NotificationSender(Protocol):
    """Protocol for sending escalation notifications."""

    def send(
        self,
        escalation: Escalation,
        config: EscalationConfig,
    ) -> bool:
        """
        Send notification for an escalation.

        Args:
            escalation: The escalation to notify about
            config: Configuration for the escalation level

        Returns:
            True if notification was sent successfully
        """
        ...


class LogNotificationSender:
    """Default notification sender that logs to the standard logger."""

    def send(
        self,
        escalation: Escalation,
        config: EscalationConfig,
    ) -> bool:
        """Log the escalation notification."""
        level_map = {
            EscalationLevel.NOTIFY.value: logging.INFO,
            EscalationLevel.ALERT.value: logging.WARNING,
            EscalationLevel.PAUSE.value: logging.ERROR,
            EscalationLevel.BLOCK.value: logging.CRITICAL,
        }

        log_level = level_map.get(escalation.level, logging.WARNING)
        logger.log(
            log_level,
            f"[Escalation {escalation.id}] Level: {escalation.level}, "
            f"Reason: {escalation.reason}, Task: {escalation.task_id}",
        )
        return True


class WebhookNotificationSender:
    """Notification sender that sends to a webhook URL."""

    def __init__(self, webhook_url: str) -> None:
        """
        Initialize the webhook sender.

        Args:
            webhook_url: URL to send notifications to
        """
        self.webhook_url = webhook_url

    def send(
        self,
        escalation: Escalation,
        config: EscalationConfig,
    ) -> bool:
        """Send escalation to webhook."""
        try:
            import urllib.request

            data = json.dumps({
                "type": "escalation",
                "escalation": escalation.to_dict(),
                "config": config.to_dict(),
            }).encode("utf-8")

            request = urllib.request.Request(
                self.webhook_url,
                data=data,
                headers={"Content-Type": "application/json"},
            )

            with urllib.request.urlopen(request, timeout=10) as response:
                return response.status == 200

        except Exception as e:
            logger.error(f"Failed to send webhook notification: {e}")
            return False


class EscalationHandler:
    """
    Handles escalation of tasks and checkpoints.

    Manages escalation lifecycle, notifications, and persistence.
    """

    def __init__(
        self,
        spec_dir: Path,
        config: GovernanceConfig | None = None,
        policy_config: EscalationPolicyConfig | None = None,
    ) -> None:
        """
        Initialize the escalation handler.

        Args:
            spec_dir: Directory for storing escalation data
            config: Governance configuration
            policy_config: Escalation policy configuration
        """
        self.spec_dir = Path(spec_dir)
        self.config = config or GovernanceConfig()
        self.policy_config = policy_config or EscalationPolicyConfig()

        # Ensure directory exists
        self.spec_dir.mkdir(parents=True, exist_ok=True)

        # In-memory cache of escalations
        self._escalations: dict[str, Escalation] = {}

        # Notification senders by channel
        self._senders: dict[str, NotificationSender] = {
            "log": LogNotificationSender(),
        }

        # Callbacks for escalation events
        self._on_escalation_created: list[Callable[[Escalation], None]] = []
        self._on_escalation_resolved: list[Callable[[Escalation], None]] = []

        # Load existing escalations
        self._load_escalations()

    @property
    def storage_path(self) -> Path:
        """Get the path to the escalations storage file."""
        return self.spec_dir / ESCALATIONS_FILE

    def register_sender(self, channel: str, sender: NotificationSender) -> None:
        """
        Register a notification sender for a channel.

        Args:
            channel: Channel name
            sender: Notification sender implementation
        """
        self._senders[channel] = sender

    def _load_escalations(self) -> None:
        """Load escalations from storage."""
        if not self.storage_path.exists():
            return

        try:
            with open(self.storage_path, "r") as f:
                data = json.load(f)

            for esc_data in data.get("escalations", []):
                escalation = Escalation.from_dict(esc_data)
                self._escalations[escalation.id] = escalation

        except (json.JSONDecodeError, OSError) as e:
            logger.warning(f"Failed to load escalations: {e}")

    def _save_escalations(self) -> None:
        """Save escalations to storage with file locking."""
        # Limit stored escalations
        if len(self._escalations) > MAX_ESCALATIONS:
            sorted_escalations = sorted(
                self._escalations.values(),
                key=lambda e: e.created_at,
                reverse=True,
            )
            self._escalations = {
                e.id: e for e in sorted_escalations[:MAX_ESCALATIONS]
            }

        data = {
            "version": 1,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "escalations": [e.to_dict() for e in self._escalations.values()],
        }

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
            logger.error(f"Failed to save escalations: {e}")
            if temp_path.exists():
                temp_path.unlink()
            raise

    def escalate(
        self,
        task_id: str,
        reason: str,
        level: EscalationLevel | str,
        context: GovernanceContext | None = None,
        checkpoint_id: str | None = None,
        metadata: dict[str, object] | None = None,
    ) -> Escalation:
        """
        Escalate a task to the specified level.

        Args:
            task_id: Task identifier
            reason: Reason for escalation
            level: Escalation level
            context: Governance context
            checkpoint_id: Related checkpoint ID
            metadata: Additional metadata

        Returns:
            The created escalation
        """
        if isinstance(level, EscalationLevel):
            level = level.value

        escalation_context = {}
        if context:
            escalation_context = context.to_dict()

        escalation = Escalation(
            level=level,
            task_id=task_id,
            reason=reason,
            context=escalation_context,
            checkpoint_id=checkpoint_id,
            metadata=metadata or {},
        )

        self._escalations[escalation.id] = escalation
        self._save_escalations()

        # Get level configuration
        level_config = self.policy_config.get_level_config(level)

        # Execute actions for this level
        self._execute_actions(escalation, level_config)

        # Send notifications
        self._send_notification(escalation, level_config)

        # Invoke callbacks
        for callback in self._on_escalation_created:
            try:
                callback(escalation)
            except Exception as e:
                logger.warning(f"Escalation callback failed: {e}")

        return escalation

    def _execute_actions(
        self,
        escalation: Escalation,
        config: EscalationConfig,
    ) -> None:
        """
        Execute actions for an escalation level.

        Args:
            escalation: The escalation
            config: Level configuration
        """
        for action in config.actions:
            try:
                if action == "log":
                    self._action_log(escalation)
                elif action == "ui_badge":
                    self._action_ui_badge(escalation)
                elif action == "notify":
                    pass  # Handled by _send_notification
                elif action == "pause_execution":
                    self._action_pause(escalation)
                elif action == "block_execution":
                    self._action_block(escalation)
                else:
                    logger.warning(f"Unknown escalation action: {action}")

            except Exception as e:
                logger.error(f"Failed to execute escalation action {action}: {e}")

    def _action_log(self, escalation: Escalation) -> None:
        """Log the escalation."""
        logger.warning(
            f"Escalation [{escalation.level}]: {escalation.reason} "
            f"(task: {escalation.task_id})"
        )

    def _action_ui_badge(self, escalation: Escalation) -> None:
        """Create UI badge for escalation (stores metadata for UI to read)."""
        escalation.metadata["ui_badge"] = True
        escalation.metadata["ui_badge_level"] = escalation.level
        self._save_escalations()

    def _action_pause(self, escalation: Escalation) -> None:
        """Mark escalation as requiring pause."""
        escalation.metadata["requires_pause"] = True
        escalation.metadata["paused_at"] = datetime.now(timezone.utc).isoformat()
        self._save_escalations()

    def _action_block(self, escalation: Escalation) -> None:
        """Mark escalation as blocking."""
        escalation.metadata["is_blocking"] = True
        escalation.metadata["blocked_at"] = datetime.now(timezone.utc).isoformat()
        self._save_escalations()

    def _send_notification(
        self,
        escalation: Escalation,
        config: EscalationConfig,
    ) -> None:
        """
        Send notifications for an escalation.

        Args:
            escalation: The escalation
            config: Level configuration
        """
        if not self.config.notifications.enabled:
            return

        for channel in config.notification_channels:
            sender = self._senders.get(channel)
            if sender:
                try:
                    sender.send(escalation, config)
                except Exception as e:
                    logger.error(f"Failed to send notification via {channel}: {e}")
            else:
                logger.warning(f"No sender registered for channel: {channel}")

    def acknowledge(
        self,
        escalation_id: str,
        acknowledged_by: str,
    ) -> Escalation:
        """
        Acknowledge an escalation.

        Args:
            escalation_id: Escalation ID
            acknowledged_by: Who acknowledged

        Returns:
            The acknowledged escalation
        """
        escalation = self._escalations.get(escalation_id)
        if not escalation:
            raise ValueError(f"Escalation {escalation_id} not found")

        escalation.acknowledge(acknowledged_by)
        self._save_escalations()

        return escalation

    def resolve(
        self,
        escalation_id: str,
        resolved_by: str,
        resolution: str,
    ) -> Escalation:
        """
        Resolve an escalation.

        Args:
            escalation_id: Escalation ID
            resolved_by: Who resolved
            resolution: Resolution details

        Returns:
            The resolved escalation
        """
        escalation = self._escalations.get(escalation_id)
        if not escalation:
            raise ValueError(f"Escalation {escalation_id} not found")

        escalation.resolve(resolved_by, resolution)

        # Clear blocking/pause flags
        escalation.metadata.pop("requires_pause", None)
        escalation.metadata.pop("is_blocking", None)

        self._save_escalations()

        # Invoke callbacks
        for callback in self._on_escalation_resolved:
            try:
                callback(escalation)
            except Exception as e:
                logger.warning(f"Escalation resolved callback failed: {e}")

        return escalation

    def get_escalation(self, escalation_id: str) -> Escalation | None:
        """Get an escalation by ID."""
        return self._escalations.get(escalation_id)

    def get_pending_escalations(
        self,
        task_id: str | None = None,
        level: str | None = None,
    ) -> list[Escalation]:
        """
        Get all pending (unresolved) escalations.

        Args:
            task_id: Optional filter by task ID
            level: Optional filter by level

        Returns:
            List of pending escalations
        """
        pending = []
        for escalation in self._escalations.values():
            if escalation.status == "resolved":
                continue

            if task_id and escalation.task_id != task_id:
                continue

            if level and escalation.level != level:
                continue

            pending.append(escalation)

        return sorted(pending, key=lambda e: e.created_at)

    def get_blocking_escalations(self) -> list[Escalation]:
        """
        Get all escalations that are currently blocking.

        Returns:
            List of blocking escalations
        """
        return [
            e for e in self._escalations.values()
            if e.is_blocking() and e.status != "resolved"
        ]

    def is_blocked(self, task_id: str) -> bool:
        """
        Check if a task is blocked by an escalation.

        Args:
            task_id: Task identifier

        Returns:
            True if task is blocked
        """
        for escalation in self._escalations.values():
            if escalation.task_id == task_id and escalation.is_blocking():
                if escalation.status != "resolved":
                    return True
        return False

    def get_all_escalations(
        self,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Escalation]:
        """
        Get all escalations with pagination.

        Args:
            limit: Maximum number to return
            offset: Number to skip

        Returns:
            List of escalations
        """
        sorted_escalations = sorted(
            self._escalations.values(),
            key=lambda e: e.created_at,
            reverse=True,
        )
        return sorted_escalations[offset : offset + limit]

    def on_escalation_created(
        self,
        callback: Callable[[Escalation], None],
    ) -> None:
        """Register callback for escalation creation."""
        self._on_escalation_created.append(callback)

    def on_escalation_resolved(
        self,
        callback: Callable[[Escalation], None],
    ) -> None:
        """Register callback for escalation resolution."""
        self._on_escalation_resolved.append(callback)

    def auto_escalate(
        self,
        escalation_id: str,
    ) -> Escalation | None:
        """
        Automatically escalate to the next level if configured.

        Args:
            escalation_id: Escalation to auto-escalate

        Returns:
            New escalation at higher level, or None if not applicable
        """
        escalation = self._escalations.get(escalation_id)
        if not escalation:
            return None

        # Check if auto-escalation is enabled
        if self.policy_config.auto_escalate_after_minutes <= 0:
            return None

        # Check if enough time has passed
        created = datetime.fromisoformat(
            escalation.created_at.replace("Z", "+00:00")
        )
        now = datetime.now(timezone.utc)
        elapsed_minutes = (now - created).total_seconds() / 60

        if elapsed_minutes < self.policy_config.auto_escalate_after_minutes:
            return None

        # Determine next level
        level_order = [
            EscalationLevel.NOTIFY.value,
            EscalationLevel.ALERT.value,
            EscalationLevel.PAUSE.value,
            EscalationLevel.BLOCK.value,
        ]

        try:
            current_index = level_order.index(escalation.level)
            if current_index >= len(level_order) - 1:
                return None  # Already at highest level

            next_level = level_order[current_index + 1]

        except ValueError:
            return None

        # Create new escalation at higher level
        return self.escalate(
            task_id=escalation.task_id,
            reason=f"Auto-escalated from {escalation.level}: {escalation.reason}",
            level=next_level,
            checkpoint_id=escalation.checkpoint_id,
            metadata={
                "auto_escalated": True,
                "previous_escalation_id": escalation.id,
            },
        )

    def cleanup_old_escalations(self, days: int = 30) -> int:
        """
        Remove escalations older than specified days.

        Args:
            days: Age threshold in days

        Returns:
            Number of escalations removed
        """
        now = datetime.now(timezone.utc)
        removed = 0

        for escalation_id, escalation in list(self._escalations.items()):
            created = datetime.fromisoformat(
                escalation.created_at.replace("Z", "+00:00")
            )
            age_days = (now - created).days

            if age_days > days and escalation.status == "resolved":
                del self._escalations[escalation_id]
                removed += 1

        if removed > 0:
            self._save_escalations()

        return removed
