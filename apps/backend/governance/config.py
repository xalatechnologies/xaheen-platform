"""
Governance Configuration
========================

Configuration dataclasses and defaults for the governance module.
Provides settings for checkpoint behavior, escalation policies,
and notification channels.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any

from .models import EscalationConfig, EscalationLevel


@dataclass
class NotificationConfig:
    """
    Configuration for notification channels.

    Attributes:
        enabled: Whether notifications are enabled
        channels: List of enabled channel types (ui, log, webhook, email)
        webhook_url: Webhook URL for external notifications
        log_level: Logging level for notifications
    """

    enabled: bool = True
    channels: list[str] = field(default_factory=lambda: ["ui", "log"])
    webhook_url: str | None = None
    log_level: str = "INFO"

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> NotificationConfig:
        """Create from dictionary."""
        return cls(
            enabled=data.get("enabled", True),
            channels=data.get("channels", ["ui", "log"]),
            webhook_url=data.get("webhook_url"),
            log_level=data.get("log_level", "INFO"),
        )


@dataclass
class CheckpointTriggerConfig:
    """
    Configuration for checkpoint triggers.

    Attributes:
        security_risk_levels: Risk levels that trigger checkpoints
        confidence_threshold: Confidence below this triggers checkpoint
        production_changes: Whether production changes require checkpoints
        external_api_calls: Whether external API calls require checkpoints
        file_patterns: File patterns that trigger checkpoints
        command_patterns: Command patterns that trigger checkpoints
    """

    security_risk_levels: list[str] = field(
        default_factory=lambda: ["high", "critical"]
    )
    confidence_threshold: float = 0.6
    production_changes: bool = True
    external_api_calls: bool = True
    file_patterns: list[str] = field(
        default_factory=lambda: [
            "*.env*",
            "*secret*",
            "*credential*",
            "*password*",
            "production.*",
            "prod.*",
        ]
    )
    command_patterns: list[str] = field(
        default_factory=lambda: [
            "rm -rf",
            "DROP TABLE",
            "DELETE FROM",
            "TRUNCATE",
            "deploy",
            "migrate",
        ]
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CheckpointTriggerConfig:
        """Create from dictionary."""
        return cls(
            security_risk_levels=data.get(
                "security_risk_levels", ["high", "critical"]
            ),
            confidence_threshold=data.get("confidence_threshold", 0.6),
            production_changes=data.get("production_changes", True),
            external_api_calls=data.get("external_api_calls", True),
            file_patterns=data.get("file_patterns", []),
            command_patterns=data.get("command_patterns", []),
        )


@dataclass
class EscalationPolicyConfig:
    """
    Configuration for escalation policies.

    Attributes:
        name: Policy name
        levels: Configuration for each escalation level
        default_level: Default escalation level
        auto_escalate_after_minutes: Auto-escalate after N minutes (0 = disabled)
    """

    name: str = "default"
    levels: dict[str, EscalationConfig] = field(default_factory=dict)
    default_level: str = EscalationLevel.NOTIFY.value
    auto_escalate_after_minutes: int = 30

    def __post_init__(self) -> None:
        """Initialize default levels if not provided."""
        if not self.levels:
            self.levels = {
                EscalationLevel.NOTIFY.value: EscalationConfig(
                    level=EscalationLevel.NOTIFY.value,
                    actions=["log", "ui_badge"],
                    notification_channels=["ui"],
                    require_human=False,
                ),
                EscalationLevel.ALERT.value: EscalationConfig(
                    level=EscalationLevel.ALERT.value,
                    actions=["log", "ui_badge", "notify"],
                    notification_channels=["ui", "log"],
                    require_human=False,
                ),
                EscalationLevel.PAUSE.value: EscalationConfig(
                    level=EscalationLevel.PAUSE.value,
                    actions=["log", "ui_badge", "notify", "pause_execution"],
                    notification_channels=["ui", "log"],
                    require_human=True,
                ),
                EscalationLevel.BLOCK.value: EscalationConfig(
                    level=EscalationLevel.BLOCK.value,
                    actions=["log", "ui_badge", "notify", "block_execution"],
                    notification_channels=["ui", "log", "webhook"],
                    require_human=True,
                ),
            }

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "name": self.name,
            "levels": {k: v.to_dict() for k, v in self.levels.items()},
            "default_level": self.default_level,
            "auto_escalate_after_minutes": self.auto_escalate_after_minutes,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> EscalationPolicyConfig:
        """Create from dictionary."""
        levels = {}
        for k, v in data.get("levels", {}).items():
            if isinstance(v, dict):
                levels[k] = EscalationConfig.from_dict(v)
            elif isinstance(v, EscalationConfig):
                levels[k] = v

        return cls(
            name=data.get("name", "default"),
            levels=levels,
            default_level=data.get("default_level", EscalationLevel.NOTIFY.value),
            auto_escalate_after_minutes=data.get("auto_escalate_after_minutes", 30),
        )

    def get_level_config(self, level: str) -> EscalationConfig:
        """Get configuration for a specific escalation level."""
        if level in self.levels:
            return self.levels[level]
        return self.levels.get(
            self.default_level,
            EscalationConfig(level=level),
        )


@dataclass
class GovernanceConfig:
    """
    Main configuration for the governance module.

    Attributes:
        checkpoint_mode: How checkpoints are handled (auto, manual, disabled)
        checkpoint_timeout_minutes: Default timeout for checkpoints
        blocking_checkpoints: Whether checkpoints block execution
        escalation_policy: Name of the escalation policy to use
        triggers: Configuration for checkpoint triggers
        notifications: Configuration for notifications
        policies: List of policy configurations
        audit_all_decisions: Whether to audit all decisions
        store_path: Custom path for storage (None = use spec_dir)
    """

    checkpoint_mode: str = "auto"  # auto, manual, disabled
    checkpoint_timeout_minutes: int = 60
    blocking_checkpoints: bool = True
    escalation_policy: str = "default"
    triggers: CheckpointTriggerConfig = field(
        default_factory=CheckpointTriggerConfig
    )
    notifications: NotificationConfig = field(default_factory=NotificationConfig)
    policies: list[dict[str, Any]] = field(default_factory=list)
    audit_all_decisions: bool = True
    store_path: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "checkpoint_mode": self.checkpoint_mode,
            "checkpoint_timeout_minutes": self.checkpoint_timeout_minutes,
            "blocking_checkpoints": self.blocking_checkpoints,
            "escalation_policy": self.escalation_policy,
            "triggers": self.triggers.to_dict(),
            "notifications": self.notifications.to_dict(),
            "policies": self.policies,
            "audit_all_decisions": self.audit_all_decisions,
            "store_path": self.store_path,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> GovernanceConfig:
        """Create from dictionary."""
        triggers = data.get("triggers", {})
        if isinstance(triggers, dict):
            triggers = CheckpointTriggerConfig.from_dict(triggers)

        notifications = data.get("notifications", {})
        if isinstance(notifications, dict):
            notifications = NotificationConfig.from_dict(notifications)

        return cls(
            checkpoint_mode=data.get("checkpoint_mode", "auto"),
            checkpoint_timeout_minutes=data.get("checkpoint_timeout_minutes", 60),
            blocking_checkpoints=data.get("blocking_checkpoints", True),
            escalation_policy=data.get("escalation_policy", "default"),
            triggers=triggers,
            notifications=notifications,
            policies=data.get("policies", []),
            audit_all_decisions=data.get("audit_all_decisions", True),
            store_path=data.get("store_path"),
        )

    def is_enabled(self) -> bool:
        """Check if governance is enabled."""
        return self.checkpoint_mode != "disabled"

    def is_auto_mode(self) -> bool:
        """Check if automatic checkpointing is enabled."""
        return self.checkpoint_mode == "auto"

    def is_manual_mode(self) -> bool:
        """Check if manual checkpointing is enabled."""
        return self.checkpoint_mode == "manual"


# Default configurations for common scenarios
DEFAULT_CONFIG = GovernanceConfig()

STRICT_CONFIG = GovernanceConfig(
    checkpoint_mode="auto",
    checkpoint_timeout_minutes=30,
    blocking_checkpoints=True,
    triggers=CheckpointTriggerConfig(
        security_risk_levels=["medium", "high", "critical"],
        confidence_threshold=0.7,
        production_changes=True,
        external_api_calls=True,
    ),
)

RELAXED_CONFIG = GovernanceConfig(
    checkpoint_mode="auto",
    checkpoint_timeout_minutes=120,
    blocking_checkpoints=False,
    triggers=CheckpointTriggerConfig(
        security_risk_levels=["critical"],
        confidence_threshold=0.3,
        production_changes=True,
        external_api_calls=False,
    ),
)

DISABLED_CONFIG = GovernanceConfig(checkpoint_mode="disabled")


def get_config_for_environment(env: str) -> GovernanceConfig:
    """
    Get appropriate configuration for an environment.

    Args:
        env: Environment name (production, staging, development, test)

    Returns:
        GovernanceConfig appropriate for the environment
    """
    configs = {
        "production": STRICT_CONFIG,
        "staging": DEFAULT_CONFIG,
        "development": RELAXED_CONFIG,
        "test": DISABLED_CONFIG,
    }
    return configs.get(env.lower(), DEFAULT_CONFIG)
