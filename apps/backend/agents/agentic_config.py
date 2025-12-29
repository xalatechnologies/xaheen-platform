"""
Agentic Configuration
=====================

Unified configuration for all agentic patterns:
- Events (event-driven architecture)
- Reflection (self-validation loops)
- Audit (decision logging and trails)
- Orchestration (dynamic routing)
- Governance (human checkpoints)

Usage:
    from agents.agentic_config import AgenticConfig

    # Load from environment
    config = AgenticConfig.from_env()

    # Load from task_metadata.json (with schema validation)
    config = AgenticConfig.from_task_metadata(spec_dir)

    # Custom configuration
    config = AgenticConfig(
        events_enabled=True,
        reflection_enabled=True,
        self_critique_mode="high_risk_only",
    )

    # Validate a configuration dict against the schema
    errors = validate_agentic_config(config_dict)

Schema:
    The agentic configuration schema is defined in:
    apps/backend/schemas/agentic_config_schema.json

    It can be embedded in task_metadata.json under the "agentic" key.
"""

from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

try:
    import jsonschema
    from jsonschema import Draft7Validator, ValidationError

    JSONSCHEMA_AVAILABLE = True
except ImportError:
    JSONSCHEMA_AVAILABLE = False
    Draft7Validator = None  # type: ignore
    ValidationError = Exception  # type: ignore

logger = logging.getLogger(__name__)


# Schema file path (relative to this module)
SCHEMA_FILE = Path(__file__).parent.parent / "schemas" / "agentic_config_schema.json"


@lru_cache(maxsize=1)
def load_agentic_schema() -> dict[str, Any] | None:
    """
    Load the agentic configuration JSON schema.

    Returns:
        Parsed JSON schema or None if not found/invalid.
    """
    if not SCHEMA_FILE.exists():
        logger.warning(f"Agentic config schema not found: {SCHEMA_FILE}")
        return None

    try:
        with open(SCHEMA_FILE) as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError) as e:
        logger.warning(f"Failed to load agentic config schema: {e}")
        return None


def validate_agentic_config(config: dict[str, Any]) -> list[str]:
    """
    Validate an agentic configuration dictionary against the schema.

    Args:
        config: Configuration dictionary to validate

    Returns:
        List of validation error messages (empty if valid)
    """
    if not JSONSCHEMA_AVAILABLE:
        logger.debug("jsonschema not available, skipping validation")
        return []

    schema = load_agentic_schema()
    if schema is None:
        return []

    try:
        validator = Draft7Validator(schema)
        errors = list(validator.iter_errors(config))
        return [
            f"{'.'.join(str(p) for p in e.absolute_path)}: {e.message}"
            if e.absolute_path
            else e.message
            for e in errors
        ]
    except Exception as e:
        logger.warning(f"Schema validation error: {e}")
        return [str(e)]


def get_schema_defaults() -> dict[str, Any]:
    """
    Extract default values from the schema.

    Returns:
        Dictionary of default values structured like the schema.
    """
    schema = load_agentic_schema()
    if schema is None:
        return {}

    def extract_defaults(properties: dict[str, Any]) -> dict[str, Any]:
        """Recursively extract defaults from schema properties."""
        result = {}
        for key, prop in properties.items():
            if prop.get("type") == "object" and "properties" in prop:
                nested = extract_defaults(prop["properties"])
                if nested:
                    result[key] = nested
            elif "default" in prop:
                result[key] = prop["default"]
        return result

    if "properties" in schema:
        return extract_defaults(schema["properties"])
    return {}


def merge_with_defaults(
    config: dict[str, Any],
    defaults: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Merge a configuration dictionary with schema defaults.

    User-provided values take precedence over defaults.

    Args:
        config: User-provided configuration
        defaults: Default values (if None, extracted from schema)

    Returns:
        Merged configuration with defaults filled in
    """
    if defaults is None:
        defaults = get_schema_defaults()

    result = {}

    # Start with defaults
    for key, default_value in defaults.items():
        if isinstance(default_value, dict):
            # Nested object - merge recursively
            user_value = config.get(key, {})
            if isinstance(user_value, dict):
                result[key] = merge_with_defaults(user_value, default_value)
            else:
                result[key] = user_value
        else:
            # Scalar value - use user's or default
            result[key] = config.get(key, default_value)

    # Add any extra keys from user config not in defaults
    for key in config:
        if key not in result:
            result[key] = config[key]

    return result


# Type aliases for configuration modes
SelfCritiqueMode = Literal["disabled", "high_risk_only", "always"]
CheckpointMode = Literal["disabled", "manual", "auto", "strict"]
AuditLevel = Literal["minimal", "standard", "detailed", "verbose"]
EventTransport = Literal["local", "supabase", "both"]


@dataclass
class EventsConfig:
    """Configuration for event-driven architecture."""

    enabled: bool = True
    transport: EventTransport = "supabase"
    emit_subtask_events: bool = True
    emit_session_events: bool = True
    emit_tool_events: bool = False  # Can be noisy
    connect_timeout_seconds: float = 5.0

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> EventsConfig:
        """Create from dictionary."""
        return cls(
            enabled=data.get("enabled", True),
            transport=data.get("transport", "supabase"),
            emit_subtask_events=data.get("emit_subtask_events", True),
            emit_session_events=data.get("emit_session_events", True),
            emit_tool_events=data.get("emit_tool_events", False),
            connect_timeout_seconds=data.get("connect_timeout_seconds", 5.0),
        )


@dataclass
class ReflectionLoopConfig:
    """Configuration for reflection loops."""

    enabled: bool = True
    pre_implementation_enabled: bool = True
    mid_execution_enabled: bool = True
    post_execution_enabled: bool = True
    self_critique_mode: SelfCritiqueMode = "high_risk_only"
    max_revision_attempts: int = 3
    confidence_threshold: float = 0.7
    regression_check_enabled: bool = True
    pattern_validation_enabled: bool = True
    security_check_enabled: bool = True

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ReflectionLoopConfig:
        """Create from dictionary."""
        return cls(
            enabled=data.get("enabled", True),
            pre_implementation_enabled=data.get("pre_implementation_enabled", True),
            mid_execution_enabled=data.get("mid_execution_enabled", True),
            post_execution_enabled=data.get("post_execution_enabled", True),
            self_critique_mode=data.get("self_critique_mode", "high_risk_only"),
            max_revision_attempts=data.get("max_revision_attempts", 3),
            confidence_threshold=data.get("confidence_threshold", 0.7),
            regression_check_enabled=data.get("regression_check_enabled", True),
            pattern_validation_enabled=data.get("pattern_validation_enabled", True),
            security_check_enabled=data.get("security_check_enabled", True),
        )


@dataclass
class OrchestrationPatternConfig:
    """Configuration for orchestration patterns."""

    enabled: bool = True
    dynamic_routing: bool = True
    cost_optimization: bool = True
    consensus_enabled: bool = False
    consensus_threshold: float = 0.7
    consensus_agent_count: int = 3
    max_parallel_agents: int = 3
    agent_timeout_seconds: int = 3600

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> OrchestrationPatternConfig:
        """Create from dictionary."""
        return cls(
            enabled=data.get("enabled", True),
            dynamic_routing=data.get("dynamic_routing", True),
            cost_optimization=data.get("cost_optimization", True),
            consensus_enabled=data.get("consensus_enabled", False),
            consensus_threshold=data.get("consensus_threshold", 0.7),
            consensus_agent_count=data.get("consensus_agent_count", 3),
            max_parallel_agents=data.get("max_parallel_agents", 3),
            agent_timeout_seconds=data.get("agent_timeout_seconds", 3600),
        )


@dataclass
class GovernancePatternConfig:
    """Configuration for governance patterns."""

    enabled: bool = True
    checkpoint_mode: CheckpointMode = "auto"
    checkpoint_timeout_minutes: int = 60
    require_approval_for_high_risk: bool = True
    require_approval_for_deletions: bool = True
    require_approval_for_credentials: bool = True
    require_approval_for_production: bool = True
    max_files_without_approval: int = 10

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> GovernancePatternConfig:
        """Create from dictionary."""
        return cls(
            enabled=data.get("enabled", True),
            checkpoint_mode=data.get("checkpoint_mode", "auto"),
            checkpoint_timeout_minutes=data.get("checkpoint_timeout_minutes", 60),
            require_approval_for_high_risk=data.get(
                "require_approval_for_high_risk", True
            ),
            require_approval_for_deletions=data.get(
                "require_approval_for_deletions", True
            ),
            require_approval_for_credentials=data.get(
                "require_approval_for_credentials", True
            ),
            require_approval_for_production=data.get(
                "require_approval_for_production", True
            ),
            max_files_without_approval=data.get("max_files_without_approval", 10),
        )


@dataclass
class AuditPatternConfig:
    """Configuration for audit patterns."""

    enabled: bool = True
    level: AuditLevel = "detailed"
    log_routing_decisions: bool = True
    log_tool_usage: bool = True
    log_reflection_results: bool = True
    log_consensus_outcomes: bool = True
    log_approvals: bool = True
    supabase_sync_enabled: bool = True

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AuditPatternConfig:
        """Create from dictionary."""
        return cls(
            enabled=data.get("enabled", True),
            level=data.get("level", "detailed"),
            log_routing_decisions=data.get("log_routing_decisions", True),
            log_tool_usage=data.get("log_tool_usage", True),
            log_reflection_results=data.get("log_reflection_results", True),
            log_consensus_outcomes=data.get("log_consensus_outcomes", True),
            log_approvals=data.get("log_approvals", True),
            supabase_sync_enabled=data.get("supabase_sync_enabled", True),
        )


@dataclass
class AgenticConfig:
    """
    Unified configuration for all agentic patterns.

    Brings together:
    - Events (event-driven architecture)
    - Reflection (pre/mid/post loops, self-critique)
    - Audit (decision logging)
    - Orchestration (dynamic routing, consensus)
    - Governance (human checkpoints)

    Each pattern can be individually enabled/disabled and configured.
    """

    # Events configuration
    events: EventsConfig = field(default_factory=EventsConfig)

    # Reflection configuration
    reflection: ReflectionLoopConfig = field(default_factory=ReflectionLoopConfig)

    # Orchestration configuration
    orchestration: OrchestrationPatternConfig = field(
        default_factory=OrchestrationPatternConfig
    )

    # Governance configuration
    governance: GovernancePatternConfig = field(default_factory=GovernancePatternConfig)

    # Audit configuration
    audit: AuditPatternConfig = field(default_factory=AuditPatternConfig)

    # Global settings
    verbose: bool = False
    dry_run: bool = False

    # Quick-access aliases for common patterns
    @property
    def events_enabled(self) -> bool:
        """Check if events are enabled."""
        return self.events.enabled

    @property
    def reflection_enabled(self) -> bool:
        """Check if reflection is enabled."""
        return self.reflection.enabled

    @property
    def orchestration_enabled(self) -> bool:
        """Check if orchestration is enabled."""
        return self.orchestration.enabled

    @property
    def governance_enabled(self) -> bool:
        """Check if governance is enabled."""
        return self.governance.enabled

    @property
    def audit_enabled(self) -> bool:
        """Check if audit is enabled."""
        return self.audit.enabled

    @property
    def self_critique_mode(self) -> SelfCritiqueMode:
        """Get self-critique mode."""
        return self.reflection.self_critique_mode

    @property
    def checkpoint_mode(self) -> CheckpointMode:
        """Get checkpoint mode."""
        return self.governance.checkpoint_mode

    @classmethod
    def from_env(cls) -> AgenticConfig:
        """
        Load configuration from environment variables.

        Environment variables:
            AGENTIC_EVENTS_ENABLED: Enable event bus (true/false)
            AGENTIC_EVENT_TRANSPORT: Event transport (local/supabase/both)
            AGENTIC_REFLECTION_ENABLED: Enable reflection loops (true/false)
            AGENTIC_SELF_CRITIQUE_MODE: Self-critique mode (disabled/high_risk_only/always)
            AGENTIC_MAX_REVISION_ATTEMPTS: Maximum revision attempts (int)
            AGENTIC_ORCHESTRATION_ENABLED: Enable orchestration (true/false)
            AGENTIC_DYNAMIC_ROUTING: Enable dynamic routing (true/false)
            AGENTIC_COST_OPTIMIZATION: Enable cost optimization (true/false)
            AGENTIC_CONSENSUS_ENABLED: Enable consensus (true/false)
            AGENTIC_CONSENSUS_THRESHOLD: Consensus threshold (0.0-1.0)
            AGENTIC_GOVERNANCE_ENABLED: Enable governance (true/false)
            AGENTIC_CHECKPOINT_MODE: Checkpoint mode (disabled/manual/auto/strict)
            AGENTIC_CHECKPOINT_TIMEOUT: Checkpoint timeout in minutes (int)
            AGENTIC_AUDIT_ENABLED: Enable audit logging (true/false)
            AGENTIC_AUDIT_LEVEL: Audit level (minimal/standard/detailed/verbose)
            AGENTIC_VERBOSE: Enable verbose mode (true/false)
            AGENTIC_DRY_RUN: Enable dry run mode (true/false)

        Returns:
            AgenticConfig instance
        """

        def get_bool(key: str, default: bool = True) -> bool:
            return os.getenv(key, str(default)).lower() == "true"

        def get_int(key: str, default: int) -> int:
            try:
                return int(os.getenv(key, str(default)))
            except ValueError:
                return default

        def get_float(key: str, default: float) -> float:
            try:
                return float(os.getenv(key, str(default)))
            except ValueError:
                return default

        return cls(
            events=EventsConfig(
                enabled=get_bool("AGENTIC_EVENTS_ENABLED", True),
                transport=os.getenv("AGENTIC_EVENT_TRANSPORT", "supabase"),  # type: ignore
                emit_subtask_events=get_bool("AGENTIC_EMIT_SUBTASK_EVENTS", True),
                emit_session_events=get_bool("AGENTIC_EMIT_SESSION_EVENTS", True),
                emit_tool_events=get_bool("AGENTIC_EMIT_TOOL_EVENTS", False),
            ),
            reflection=ReflectionLoopConfig(
                enabled=get_bool("AGENTIC_REFLECTION_ENABLED", True),
                pre_implementation_enabled=get_bool("AGENTIC_PRE_REFLECTION_ENABLED", True),
                mid_execution_enabled=get_bool("AGENTIC_MID_REFLECTION_ENABLED", True),
                post_execution_enabled=get_bool("AGENTIC_POST_REFLECTION_ENABLED", True),
                self_critique_mode=os.getenv("AGENTIC_SELF_CRITIQUE_MODE", "high_risk_only"),  # type: ignore
                max_revision_attempts=get_int("AGENTIC_MAX_REVISION_ATTEMPTS", 3),
                confidence_threshold=get_float("AGENTIC_CONFIDENCE_THRESHOLD", 0.7),
                regression_check_enabled=get_bool("AGENTIC_REGRESSION_CHECK_ENABLED", True),
                pattern_validation_enabled=get_bool("AGENTIC_PATTERN_VALIDATION_ENABLED", True),
                security_check_enabled=get_bool("AGENTIC_SECURITY_CHECK_ENABLED", True),
            ),
            orchestration=OrchestrationPatternConfig(
                enabled=get_bool("AGENTIC_ORCHESTRATION_ENABLED", True),
                dynamic_routing=get_bool("AGENTIC_DYNAMIC_ROUTING", True),
                cost_optimization=get_bool("AGENTIC_COST_OPTIMIZATION", True),
                consensus_enabled=get_bool("AGENTIC_CONSENSUS_ENABLED", False),
                consensus_threshold=get_float("AGENTIC_CONSENSUS_THRESHOLD", 0.7),
                consensus_agent_count=get_int("AGENTIC_CONSENSUS_AGENT_COUNT", 3),
                max_parallel_agents=get_int("AGENTIC_MAX_PARALLEL_AGENTS", 3),
                agent_timeout_seconds=get_int("AGENTIC_AGENT_TIMEOUT_SECONDS", 3600),
            ),
            governance=GovernancePatternConfig(
                enabled=get_bool("AGENTIC_GOVERNANCE_ENABLED", True),
                checkpoint_mode=os.getenv("AGENTIC_CHECKPOINT_MODE", "auto"),  # type: ignore
                checkpoint_timeout_minutes=get_int("AGENTIC_CHECKPOINT_TIMEOUT", 60),
                require_approval_for_high_risk=get_bool("AGENTIC_REQUIRE_APPROVAL_HIGH_RISK", True),
                require_approval_for_deletions=get_bool("AGENTIC_REQUIRE_APPROVAL_DELETIONS", True),
                require_approval_for_credentials=get_bool("AGENTIC_REQUIRE_APPROVAL_CREDENTIALS", True),
                require_approval_for_production=get_bool("AGENTIC_REQUIRE_APPROVAL_PRODUCTION", True),
                max_files_without_approval=get_int("AGENTIC_MAX_FILES_NO_APPROVAL", 10),
            ),
            audit=AuditPatternConfig(
                enabled=get_bool("AGENTIC_AUDIT_ENABLED", True),
                level=os.getenv("AGENTIC_AUDIT_LEVEL", "detailed"),  # type: ignore
                log_routing_decisions=get_bool("AGENTIC_LOG_ROUTING", True),
                log_tool_usage=get_bool("AGENTIC_LOG_TOOLS", True),
                log_reflection_results=get_bool("AGENTIC_LOG_REFLECTION", True),
                log_consensus_outcomes=get_bool("AGENTIC_LOG_CONSENSUS", True),
                log_approvals=get_bool("AGENTIC_LOG_APPROVALS", True),
                supabase_sync_enabled=get_bool("AGENTIC_SUPABASE_SYNC", True),
            ),
            verbose=get_bool("AGENTIC_VERBOSE", False),
            dry_run=get_bool("AGENTIC_DRY_RUN", False),
        )

    @classmethod
    def from_task_metadata(
        cls,
        spec_dir: Path,
        validate: bool = True,
        strict: bool = False,
    ) -> AgenticConfig:
        """
        Load configuration from task_metadata.json if present.

        Falls back to environment variables for missing values.
        Validates against the JSON schema if available.

        Args:
            spec_dir: Spec directory containing task_metadata.json
            validate: Whether to validate against the schema (default: True)
            strict: If True, raise ValueError on validation errors (default: False)

        Returns:
            AgenticConfig instance

        Raises:
            ValueError: If strict=True and validation fails
        """
        # Start with environment defaults
        config = cls.from_env()

        # Try to load task_metadata.json
        metadata_path = Path(spec_dir) / "task_metadata.json"
        if not metadata_path.exists():
            return config

        try:
            with open(metadata_path, "r") as f:
                metadata = json.load(f)

            # Look for agentic configuration in metadata
            agentic_config = metadata.get("agentic", metadata.get("agentic_config", {}))
            if not agentic_config:
                return config

            # Validate against schema if requested
            if validate:
                errors = validate_agentic_config(agentic_config)
                if errors:
                    error_msg = f"Agentic config validation errors: {'; '.join(errors)}"
                    if strict:
                        raise ValueError(error_msg)
                    else:
                        logger.warning(error_msg)

            # Merge with schema defaults to ensure all fields have values
            agentic_config = merge_with_defaults(agentic_config)

            # Override with task-specific settings
            if "events" in agentic_config:
                config.events = EventsConfig.from_dict(agentic_config["events"])

            if "reflection" in agentic_config:
                config.reflection = ReflectionLoopConfig.from_dict(
                    agentic_config["reflection"]
                )

            if "orchestration" in agentic_config:
                config.orchestration = OrchestrationPatternConfig.from_dict(
                    agentic_config["orchestration"]
                )

            if "governance" in agentic_config:
                config.governance = GovernancePatternConfig.from_dict(
                    agentic_config["governance"]
                )

            if "audit" in agentic_config:
                config.audit = AuditPatternConfig.from_dict(agentic_config["audit"])

            # Global settings
            config.verbose = agentic_config.get("verbose", config.verbose)
            config.dry_run = agentic_config.get("dry_run", config.dry_run)

            logger.debug(f"Loaded agentic config from {metadata_path}")

        except (json.JSONDecodeError, OSError) as e:
            logger.warning(f"Failed to load task_metadata.json: {e}")

        return config

    @classmethod
    def from_dict(
        cls,
        data: dict[str, Any],
        validate: bool = True,
        strict: bool = False,
    ) -> AgenticConfig:
        """
        Create configuration from a dictionary.

        Useful for programmatic configuration or testing.

        Args:
            data: Configuration dictionary
            validate: Whether to validate against the schema (default: True)
            strict: If True, raise ValueError on validation errors (default: False)

        Returns:
            AgenticConfig instance

        Raises:
            ValueError: If strict=True and validation fails
        """
        # Validate against schema if requested
        if validate:
            errors = validate_agentic_config(data)
            if errors:
                error_msg = f"Agentic config validation errors: {'; '.join(errors)}"
                if strict:
                    raise ValueError(error_msg)
                else:
                    logger.warning(error_msg)

        # Merge with schema defaults
        merged = merge_with_defaults(data)

        return cls(
            events=EventsConfig.from_dict(merged.get("events", {})),
            reflection=ReflectionLoopConfig.from_dict(merged.get("reflection", {})),
            orchestration=OrchestrationPatternConfig.from_dict(
                merged.get("orchestration", {})
            ),
            governance=GovernancePatternConfig.from_dict(merged.get("governance", {})),
            audit=AuditPatternConfig.from_dict(merged.get("audit", {})),
            verbose=merged.get("verbose", False),
            dry_run=merged.get("dry_run", False),
        )

    @classmethod
    def disabled(cls) -> AgenticConfig:
        """
        Create a configuration with all agentic patterns disabled.

        Useful for testing or when running in legacy mode.

        Returns:
            AgenticConfig with all patterns disabled
        """
        return cls(
            events=EventsConfig(enabled=False),
            reflection=ReflectionLoopConfig(enabled=False),
            orchestration=OrchestrationPatternConfig(enabled=False),
            governance=GovernancePatternConfig(enabled=False),
            audit=AuditPatternConfig(enabled=False),
        )

    @classmethod
    def minimal(cls) -> AgenticConfig:
        """
        Create a minimal configuration with only essential patterns.

        Enables: events, audit (minimal level)
        Disables: reflection, orchestration, governance

        Returns:
            AgenticConfig with minimal patterns enabled
        """
        return cls(
            events=EventsConfig(enabled=True, emit_tool_events=False),
            reflection=ReflectionLoopConfig(enabled=False),
            orchestration=OrchestrationPatternConfig(enabled=False),
            governance=GovernancePatternConfig(enabled=False),
            audit=AuditPatternConfig(enabled=True, level="minimal"),
        )

    @classmethod
    def full(cls) -> AgenticConfig:
        """
        Create a full configuration with all patterns enabled.

        All patterns enabled with detailed logging.

        Returns:
            AgenticConfig with all patterns enabled
        """
        return cls(
            events=EventsConfig(enabled=True, emit_tool_events=True),
            reflection=ReflectionLoopConfig(
                enabled=True,
                self_critique_mode="always",
            ),
            orchestration=OrchestrationPatternConfig(
                enabled=True,
                dynamic_routing=True,
                consensus_enabled=True,
            ),
            governance=GovernancePatternConfig(
                enabled=True,
                checkpoint_mode="strict",
            ),
            audit=AuditPatternConfig(enabled=True, level="verbose"),
            verbose=True,
        )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            "events": {
                "enabled": self.events.enabled,
                "transport": self.events.transport,
                "emit_subtask_events": self.events.emit_subtask_events,
                "emit_session_events": self.events.emit_session_events,
                "emit_tool_events": self.events.emit_tool_events,
            },
            "reflection": {
                "enabled": self.reflection.enabled,
                "pre_implementation_enabled": self.reflection.pre_implementation_enabled,
                "mid_execution_enabled": self.reflection.mid_execution_enabled,
                "post_execution_enabled": self.reflection.post_execution_enabled,
                "self_critique_mode": self.reflection.self_critique_mode,
                "max_revision_attempts": self.reflection.max_revision_attempts,
                "confidence_threshold": self.reflection.confidence_threshold,
            },
            "orchestration": {
                "enabled": self.orchestration.enabled,
                "dynamic_routing": self.orchestration.dynamic_routing,
                "cost_optimization": self.orchestration.cost_optimization,
                "consensus_enabled": self.orchestration.consensus_enabled,
                "consensus_threshold": self.orchestration.consensus_threshold,
            },
            "governance": {
                "enabled": self.governance.enabled,
                "checkpoint_mode": self.governance.checkpoint_mode,
                "checkpoint_timeout_minutes": self.governance.checkpoint_timeout_minutes,
            },
            "audit": {
                "enabled": self.audit.enabled,
                "level": self.audit.level,
                "supabase_sync_enabled": self.audit.supabase_sync_enabled,
            },
            "verbose": self.verbose,
            "dry_run": self.dry_run,
        }

    def should_use_self_critique(self, is_high_risk: bool) -> bool:
        """
        Determine if self-critique should run based on config and risk.

        Args:
            is_high_risk: Whether the current task is high-risk

        Returns:
            True if self-critique should run
        """
        if not self.reflection.enabled:
            return False

        mode = self.reflection.self_critique_mode
        if mode == "disabled":
            return False
        elif mode == "always":
            return True
        elif mode == "high_risk_only":
            return is_high_risk

        return False

    def should_require_checkpoint(
        self,
        is_high_risk: bool = False,
        affects_production: bool = False,
        modifies_credentials: bool = False,
        has_deletions: bool = False,
        file_count: int = 0,
    ) -> tuple[bool, str]:
        """
        Determine if a governance checkpoint is required.

        Args:
            is_high_risk: Whether the task is high-risk
            affects_production: Whether the task affects production
            modifies_credentials: Whether the task modifies credentials
            has_deletions: Whether the task has deletions
            file_count: Number of files being modified

        Returns:
            Tuple of (should_checkpoint, reason)
        """
        if not self.governance.enabled:
            return False, ""

        mode = self.governance.checkpoint_mode
        if mode == "disabled":
            return False, ""

        if mode == "manual":
            return False, ""  # Manual mode requires explicit request

        # Auto and strict modes check conditions
        if is_high_risk and self.governance.require_approval_for_high_risk:
            return True, "High-risk operation requires approval"

        if affects_production and self.governance.require_approval_for_production:
            return True, "Production changes require approval"

        if modifies_credentials and self.governance.require_approval_for_credentials:
            return True, "Credential modifications require approval"

        if has_deletions and self.governance.require_approval_for_deletions:
            return True, "Deletions require approval"

        if file_count > self.governance.max_files_without_approval:
            return True, f"Modifying {file_count} files exceeds limit"

        # Strict mode is more aggressive
        if mode == "strict":
            if file_count > 5:
                return True, "Strict mode: many files being modified"

        return False, ""


# Factory functions
def get_default_config() -> AgenticConfig:
    """Get the default agentic configuration from environment."""
    return AgenticConfig.from_env()


def get_config_for_spec(
    spec_dir: Path,
    validate: bool = True,
    strict: bool = False,
) -> AgenticConfig:
    """
    Get configuration for a specific spec, loading from task_metadata if available.

    Args:
        spec_dir: Path to the spec directory
        validate: Whether to validate against the schema (default: True)
        strict: If True, raise ValueError on validation errors (default: False)

    Returns:
        AgenticConfig instance
    """
    return AgenticConfig.from_task_metadata(spec_dir, validate=validate, strict=strict)


def get_schema_path() -> Path:
    """Get the path to the agentic configuration JSON schema."""
    return SCHEMA_FILE


# Public exports
__all__ = [
    # Configuration classes
    "AgenticConfig",
    "EventsConfig",
    "ReflectionLoopConfig",
    "OrchestrationPatternConfig",
    "GovernancePatternConfig",
    "AuditPatternConfig",
    # Type aliases
    "SelfCritiqueMode",
    "CheckpointMode",
    "AuditLevel",
    "EventTransport",
    # Factory functions
    "get_default_config",
    "get_config_for_spec",
    # Schema utilities
    "load_agentic_schema",
    "validate_agentic_config",
    "get_schema_defaults",
    "merge_with_defaults",
    "get_schema_path",
    "JSONSCHEMA_AVAILABLE",
]
