"""
Orchestration Configuration
===========================

Configuration dataclasses for the orchestration system.
"""

from __future__ import annotations

import os
from dataclasses import asdict, dataclass, field
from typing import Any

from .models import MODEL_HAIKU, MODEL_OPUS, MODEL_SONNET


@dataclass
class ModelConfig:
    """Configuration for a specific model."""

    model_id: str
    max_tokens: int = 8192
    cost_per_1k_input: float = 0.0
    cost_per_1k_output: float = 0.0
    supports_thinking: bool = True


# Default model configurations
DEFAULT_MODEL_CONFIGS: dict[str, ModelConfig] = {
    "haiku": ModelConfig(
        model_id=MODEL_HAIKU,
        max_tokens=8192,
        cost_per_1k_input=0.00025,
        cost_per_1k_output=0.00125,
        supports_thinking=True,
    ),
    "sonnet": ModelConfig(
        model_id=MODEL_SONNET,
        max_tokens=8192,
        cost_per_1k_input=0.003,
        cost_per_1k_output=0.015,
        supports_thinking=True,
    ),
    "opus": ModelConfig(
        model_id=MODEL_OPUS,
        max_tokens=8192,
        cost_per_1k_input=0.015,
        cost_per_1k_output=0.075,
        supports_thinking=True,
    ),
}


@dataclass
class ThinkingBudgetConfig:
    """Configuration for thinking budgets by complexity level."""

    trivial: int | None = None  # No extended thinking
    low: int = 1024
    medium: int = 4096
    high: int = 16384
    critical: int = 65536


@dataclass
class ConsensusConfig:
    """Configuration for multi-agent consensus."""

    enabled: bool = True
    threshold: float = 0.7  # Agreement threshold (0.0-1.0)
    agent_count: int = 3  # Number of agents for consensus
    min_confidence: float = 0.5  # Minimum confidence to count vote
    timeout_seconds: int = 300  # Per-agent timeout
    use_weighted_voting: bool = True  # Weight votes by confidence


@dataclass
class SecurityConfig:
    """Configuration for security-related routing decisions."""

    require_approval_for_deletions: bool = True
    require_approval_for_credentials: bool = True
    require_approval_for_production: bool = True
    require_approval_for_database: bool = True
    max_files_without_approval: int = 10
    blocked_patterns: list[str] = field(
        default_factory=lambda: [
            "*.env",
            "*credentials*",
            "*secrets*",
            "*password*",
        ]
    )


@dataclass
class CostOptimizationConfig:
    """Configuration for cost optimization."""

    enabled: bool = True
    max_cost_per_task: float = 1.0  # USD
    prefer_cheaper_models: bool = True
    downgrade_on_simple_tasks: bool = True
    cache_analysis_results: bool = True


@dataclass
class OrchestrationConfig:
    """
    Main configuration for the orchestration system.

    Controls dynamic routing, consensus, cost optimization,
    and agent pool settings.
    """

    # Core settings
    enable_dynamic_routing: bool = True
    cost_optimization: bool = True

    # Consensus settings
    consensus_threshold: float = 0.7
    consensus_agent_count: int = 3

    # Agent pool settings
    max_parallel_agents: int = 3
    agent_timeout_seconds: int = 3600  # 1 hour default

    # Model preferences
    default_model: str = MODEL_SONNET
    planning_model: str = MODEL_OPUS
    coding_model: str = MODEL_SONNET
    qa_model: str = MODEL_SONNET

    # Thinking budgets
    thinking_budgets: ThinkingBudgetConfig = field(
        default_factory=ThinkingBudgetConfig
    )

    # Consensus configuration
    consensus: ConsensusConfig = field(default_factory=ConsensusConfig)

    # Security configuration
    security: SecurityConfig = field(default_factory=SecurityConfig)

    # Cost optimization
    cost: CostOptimizationConfig = field(default_factory=CostOptimizationConfig)

    # Feature flags
    enable_subagents: bool = True
    enable_recovery: bool = True
    enable_audit_logging: bool = True

    # Retry configuration
    max_retries: int = 3
    retry_delay_seconds: float = 1.0

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> OrchestrationConfig:
        """Create from dictionary."""
        # Handle nested configs
        thinking = ThinkingBudgetConfig(**data.pop("thinking_budgets", {}))
        consensus = ConsensusConfig(**data.pop("consensus", {}))
        security = SecurityConfig(**data.pop("security", {}))
        cost = CostOptimizationConfig(**data.pop("cost", {}))

        return cls(
            thinking_budgets=thinking,
            consensus=consensus,
            security=security,
            cost=cost,
            **data,
        )

    @classmethod
    def from_env(cls) -> OrchestrationConfig:
        """
        Create configuration from environment variables.

        Environment variables:
            ORCHESTRATION_ENABLE_DYNAMIC_ROUTING: Enable dynamic routing (true/false)
            ORCHESTRATION_COST_OPTIMIZATION: Enable cost optimization (true/false)
            ORCHESTRATION_CONSENSUS_THRESHOLD: Consensus agreement threshold (0.0-1.0)
            ORCHESTRATION_CONSENSUS_AGENT_COUNT: Number of agents for consensus (int)
            ORCHESTRATION_MAX_PARALLEL_AGENTS: Maximum parallel agents (int)
            ORCHESTRATION_DEFAULT_MODEL: Default model ID
        """
        return cls(
            enable_dynamic_routing=os.getenv(
                "ORCHESTRATION_ENABLE_DYNAMIC_ROUTING", "true"
            ).lower()
            == "true",
            cost_optimization=os.getenv(
                "ORCHESTRATION_COST_OPTIMIZATION", "true"
            ).lower()
            == "true",
            consensus_threshold=float(
                os.getenv("ORCHESTRATION_CONSENSUS_THRESHOLD", "0.7")
            ),
            consensus_agent_count=int(
                os.getenv("ORCHESTRATION_CONSENSUS_AGENT_COUNT", "3")
            ),
            max_parallel_agents=int(
                os.getenv("ORCHESTRATION_MAX_PARALLEL_AGENTS", "3")
            ),
            default_model=os.getenv("ORCHESTRATION_DEFAULT_MODEL", MODEL_SONNET),
        )

    def get_thinking_budget(self, complexity_level: str) -> int | None:
        """Get thinking budget for a complexity level."""
        return getattr(self.thinking_budgets, complexity_level, 4096)

    def get_model_config(self, model_name: str) -> ModelConfig:
        """Get configuration for a model by name."""
        return DEFAULT_MODEL_CONFIGS.get(
            model_name, DEFAULT_MODEL_CONFIGS["sonnet"]
        )


# Singleton configuration instance
_config: OrchestrationConfig | None = None


def get_orchestration_config() -> OrchestrationConfig:
    """Get the global orchestration configuration."""
    global _config
    if _config is None:
        _config = OrchestrationConfig.from_env()
    return _config


def set_orchestration_config(config: OrchestrationConfig) -> None:
    """Set the global orchestration configuration."""
    global _config
    _config = config


def reset_orchestration_config() -> None:
    """Reset the global configuration (for testing)."""
    global _config
    _config = None
