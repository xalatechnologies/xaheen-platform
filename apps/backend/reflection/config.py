"""
Reflection Configuration
========================

Per-agent configuration for the reflection system.
Each agent type (planner, coder, qa_reviewer, qa_fixer) has different
reflection needs and thresholds.
"""

import os
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any


class ReflectionPhase(str, Enum):
    """Phases of the reflection loop."""

    PRE_IMPLEMENTATION = "pre_implementation"
    IMPLEMENTATION = "implementation"
    VERIFICATION = "verification"


class AgentType(str, Enum):
    """Agent types with distinct reflection configurations."""

    PLANNER = "planner"
    CODER = "coder"
    QA_REVIEWER = "qa_reviewer"
    QA_FIXER = "qa_fixer"


@dataclass
class AgentReflectionConfig:
    """
    Reflection configuration for a specific agent type.

    Attributes:
        enabled: Whether reflection is enabled for this agent
        pre_implementation_enabled: Run checks before starting work
        mid_execution_enabled: Run periodic checkpoints during work
        post_execution_enabled: Run self-critique after completion
        checkpoint_interval_writes: Create checkpoint every N file writes
        max_assumptions_before_validation: Force validation after N assumptions
        confidence_threshold: Minimum confidence to proceed (0.0-1.0)
        regression_check_enabled: Check for historical regressions
        pattern_validation_enabled: Validate against project patterns
        security_check_enabled: Run security rule checks
    """

    enabled: bool = True
    pre_implementation_enabled: bool = True
    mid_execution_enabled: bool = True
    post_execution_enabled: bool = True
    checkpoint_interval_writes: int = 5
    max_assumptions_before_validation: int = 3
    confidence_threshold: float = 0.7
    regression_check_enabled: bool = True
    pattern_validation_enabled: bool = True
    security_check_enabled: bool = True


# Default configurations per agent type
DEFAULT_AGENT_CONFIGS: dict[AgentType, AgentReflectionConfig] = {
    AgentType.PLANNER: AgentReflectionConfig(
        enabled=True,
        pre_implementation_enabled=True,
        mid_execution_enabled=False,  # Planner doesn't modify files
        post_execution_enabled=True,
        checkpoint_interval_writes=0,  # Not applicable
        max_assumptions_before_validation=5,
        confidence_threshold=0.8,  # Higher threshold for planning
        regression_check_enabled=True,
        pattern_validation_enabled=True,
        security_check_enabled=False,  # Not needed for planning
    ),
    AgentType.CODER: AgentReflectionConfig(
        enabled=True,
        pre_implementation_enabled=True,
        mid_execution_enabled=True,
        post_execution_enabled=True,
        checkpoint_interval_writes=5,
        max_assumptions_before_validation=3,
        confidence_threshold=0.7,
        regression_check_enabled=True,
        pattern_validation_enabled=True,
        security_check_enabled=True,
    ),
    AgentType.QA_REVIEWER: AgentReflectionConfig(
        enabled=True,
        pre_implementation_enabled=True,
        mid_execution_enabled=False,  # Mostly read-only
        post_execution_enabled=True,
        checkpoint_interval_writes=0,
        max_assumptions_before_validation=2,  # Lower for QA
        confidence_threshold=0.85,  # Higher threshold for QA
        regression_check_enabled=True,
        pattern_validation_enabled=True,
        security_check_enabled=True,
    ),
    AgentType.QA_FIXER: AgentReflectionConfig(
        enabled=True,
        pre_implementation_enabled=True,
        mid_execution_enabled=True,
        post_execution_enabled=True,
        checkpoint_interval_writes=3,  # More frequent for fixes
        max_assumptions_before_validation=2,
        confidence_threshold=0.75,
        regression_check_enabled=True,
        pattern_validation_enabled=True,
        security_check_enabled=True,
    ),
}


@dataclass
class RegressionConfig:
    """
    Configuration for regression memory system.

    Attributes:
        enabled: Whether regression checking is enabled
        supabase_url: Supabase project URL
        supabase_key: Supabase anon key
        similarity_threshold: Minimum similarity for vector search (0.0-1.0)
        max_results: Maximum regression matches to return
        openai_api_key: OpenAI key for embeddings (optional)
    """

    enabled: bool = True
    supabase_url: str = ""
    supabase_key: str = ""
    similarity_threshold: float = 0.7
    max_results: int = 5
    openai_api_key: str = ""

    @classmethod
    def from_env(cls) -> "RegressionConfig":
        """Create configuration from environment variables."""
        return cls(
            enabled=os.getenv("REFLECTION_REGRESSION_ENABLED", "true").lower()
            == "true",
            supabase_url=os.getenv("SUPABASE_URL", ""),
            supabase_key=os.getenv("SUPABASE_ANON_KEY", ""),
            similarity_threshold=float(
                os.getenv("REFLECTION_SIMILARITY_THRESHOLD", "0.7")
            ),
            max_results=int(os.getenv("REFLECTION_MAX_REGRESSION_RESULTS", "5")),
            openai_api_key=os.getenv("OPENAI_API_KEY", ""),
        )

    def is_available(self) -> bool:
        """Check if regression memory is available."""
        return bool(self.enabled and self.supabase_url and self.supabase_key)


@dataclass
class ReflectionConfig:
    """
    Main reflection configuration with per-agent settings.

    Attributes:
        enabled: Global enable/disable for reflection
        agent_configs: Per-agent type configurations
        regression: Regression memory configuration
        working_memory_dir: Directory name for working memory (relative to spec_dir)
        auto_checkpoint: Automatically checkpoint on phase transitions
        verbose: Enable verbose logging
    """

    enabled: bool = True
    agent_configs: dict[AgentType, AgentReflectionConfig] = field(
        default_factory=lambda: DEFAULT_AGENT_CONFIGS.copy()
    )
    regression: RegressionConfig = field(default_factory=RegressionConfig)
    working_memory_dir: str = "memory"
    auto_checkpoint: bool = True
    verbose: bool = False

    @classmethod
    def from_env(cls, project_dir: Path | None = None) -> "ReflectionConfig":
        """
        Create configuration from environment variables.

        Args:
            project_dir: Project directory (for future project-specific config)

        Returns:
            ReflectionConfig instance
        """
        enabled = os.getenv("REFLECTION_ENABLED", "true").lower() == "true"
        verbose = os.getenv("REFLECTION_VERBOSE", "false").lower() == "true"
        auto_checkpoint = (
            os.getenv("REFLECTION_AUTO_CHECKPOINT", "true").lower() == "true"
        )

        # Load agent-specific overrides from environment
        agent_configs = DEFAULT_AGENT_CONFIGS.copy()

        for agent_type in AgentType:
            env_prefix = f"REFLECTION_{agent_type.value.upper()}_"

            # Check for agent-specific overrides
            if os.getenv(f"{env_prefix}ENABLED"):
                config = agent_configs[agent_type]
                agent_configs[agent_type] = AgentReflectionConfig(
                    enabled=os.getenv(f"{env_prefix}ENABLED", "true").lower() == "true",
                    pre_implementation_enabled=os.getenv(
                        f"{env_prefix}PRE_ENABLED", str(config.pre_implementation_enabled)
                    ).lower() == "true",
                    mid_execution_enabled=os.getenv(
                        f"{env_prefix}MID_ENABLED", str(config.mid_execution_enabled)
                    ).lower() == "true",
                    post_execution_enabled=os.getenv(
                        f"{env_prefix}POST_ENABLED", str(config.post_execution_enabled)
                    ).lower() == "true",
                    checkpoint_interval_writes=int(
                        os.getenv(
                            f"{env_prefix}CHECKPOINT_INTERVAL",
                            str(config.checkpoint_interval_writes),
                        )
                    ),
                    max_assumptions_before_validation=int(
                        os.getenv(
                            f"{env_prefix}MAX_ASSUMPTIONS",
                            str(config.max_assumptions_before_validation),
                        )
                    ),
                    confidence_threshold=float(
                        os.getenv(
                            f"{env_prefix}CONFIDENCE_THRESHOLD",
                            str(config.confidence_threshold),
                        )
                    ),
                    regression_check_enabled=os.getenv(
                        f"{env_prefix}REGRESSION_ENABLED",
                        str(config.regression_check_enabled),
                    ).lower() == "true",
                    pattern_validation_enabled=os.getenv(
                        f"{env_prefix}PATTERN_ENABLED",
                        str(config.pattern_validation_enabled),
                    ).lower() == "true",
                    security_check_enabled=os.getenv(
                        f"{env_prefix}SECURITY_ENABLED",
                        str(config.security_check_enabled),
                    ).lower() == "true",
                )

        return cls(
            enabled=enabled,
            agent_configs=agent_configs,
            regression=RegressionConfig.from_env(),
            auto_checkpoint=auto_checkpoint,
            verbose=verbose,
        )

    def get_agent_config(self, agent_type: str | AgentType) -> AgentReflectionConfig:
        """
        Get configuration for a specific agent type.

        Args:
            agent_type: Agent type string or enum

        Returns:
            AgentReflectionConfig for the agent
        """
        if isinstance(agent_type, str):
            try:
                agent_type = AgentType(agent_type)
            except ValueError:
                # Default to coder config for unknown agents
                agent_type = AgentType.CODER

        return self.agent_configs.get(
            agent_type, DEFAULT_AGENT_CONFIGS[AgentType.CODER]
        )

    def is_phase_enabled(
        self, agent_type: str | AgentType, phase: ReflectionPhase
    ) -> bool:
        """
        Check if a reflection phase is enabled for an agent.

        Args:
            agent_type: Agent type
            phase: Reflection phase to check

        Returns:
            True if the phase is enabled
        """
        if not self.enabled:
            return False

        config = self.get_agent_config(agent_type)
        if not config.enabled:
            return False

        phase_map = {
            ReflectionPhase.PRE_IMPLEMENTATION: config.pre_implementation_enabled,
            ReflectionPhase.IMPLEMENTATION: config.mid_execution_enabled,
            ReflectionPhase.VERIFICATION: config.post_execution_enabled,
        }

        return phase_map.get(phase, False)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            "enabled": self.enabled,
            "agent_configs": {
                agent_type.value: {
                    "enabled": config.enabled,
                    "pre_implementation_enabled": config.pre_implementation_enabled,
                    "mid_execution_enabled": config.mid_execution_enabled,
                    "post_execution_enabled": config.post_execution_enabled,
                    "checkpoint_interval_writes": config.checkpoint_interval_writes,
                    "max_assumptions_before_validation": config.max_assumptions_before_validation,
                    "confidence_threshold": config.confidence_threshold,
                    "regression_check_enabled": config.regression_check_enabled,
                    "pattern_validation_enabled": config.pattern_validation_enabled,
                    "security_check_enabled": config.security_check_enabled,
                }
                for agent_type, config in self.agent_configs.items()
            },
            "regression": {
                "enabled": self.regression.enabled,
                "similarity_threshold": self.regression.similarity_threshold,
                "max_results": self.regression.max_results,
            },
            "working_memory_dir": self.working_memory_dir,
            "auto_checkpoint": self.auto_checkpoint,
            "verbose": self.verbose,
        }
