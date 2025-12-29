"""
Orchestration Package
=====================

Multi-agent coordination and dynamic routing for the XAHEEN framework.

This package provides:
- Task analysis and complexity scoring
- Dynamic model routing based on task characteristics
- Multi-agent consensus for high-stakes decisions
- Agent pool management and lifecycle
- Full orchestration with audit logging

Usage:
    from orchestration import (
        Orchestrator,
        create_orchestrator,
        TaskContext,
        RoutingDecision,
    )

    # Create orchestrator
    orchestrator = create_orchestrator(
        project_dir=Path("/path/to/project"),
        spec_dir=Path("/path/to/spec"),
    )

    # Set up agent executor
    orchestrator.set_agent_session_executor(my_agent_executor)

    # Execute a task
    result = await orchestrator.execute_task(task, context)

    # Or use one-shot function
    from orchestration import orchestrate_task

    result = await orchestrate_task(
        project_dir=project_dir,
        spec_dir=spec_dir,
        task=task,
        context=context,
        agent_executor=my_executor,
    )

Module Structure:
    - models.py: Core data structures (TaskContext, RoutingDecision, etc.)
    - config.py: Configuration dataclasses
    - task_analyzer.py: Task complexity analysis
    - router.py: Dynamic model routing
    - consensus.py: Multi-agent consensus
    - agent_pool.py: Agent lifecycle management
    - orchestrator.py: Main orchestration logic
"""

# Configuration
from .config import (
    ConsensusConfig,
    CostOptimizationConfig,
    ModelConfig,
    OrchestrationConfig,
    SecurityConfig,
    ThinkingBudgetConfig,
    get_orchestration_config,
    reset_orchestration_config,
    set_orchestration_config,
)

# Core models
from .models import (
    MODEL_HAIKU,
    MODEL_OPUS,
    MODEL_SONNET,
    AgentType,
    ComplexityLevel,
    ConsensusOutcome,
    ConsensusVote,
    ExecutionResult,
    RoutingDecision,
    SecurityRisk,
    TaskAnalysis,
    TaskContext,
    TaskType,
    VoteType,
)

# Task analysis
from .task_analyzer import TaskAnalyzer

# Routing
from .router import DynamicRouter

# Consensus
from .consensus import (
    ConsensusBuilder,
    ConsensusManager,
    create_consensus_manager,
)

# Agent pool
from .agent_pool import (
    AgentFactory,
    AgentInstance,
    AgentPool,
    AgentPoolStats,
    AgentStatus,
    create_agent_pool,
)

# Main orchestrator
from .orchestrator import (
    ApprovalRequired,
    Orchestrator,
    create_orchestrator,
    orchestrate_task,
)

__all__ = [
    # Configuration
    "OrchestrationConfig",
    "ConsensusConfig",
    "SecurityConfig",
    "CostOptimizationConfig",
    "ThinkingBudgetConfig",
    "ModelConfig",
    "get_orchestration_config",
    "set_orchestration_config",
    "reset_orchestration_config",
    # Models
    "TaskContext",
    "TaskAnalysis",
    "RoutingDecision",
    "ConsensusVote",
    "ConsensusOutcome",
    "ExecutionResult",
    # Enums
    "ComplexityLevel",
    "SecurityRisk",
    "TaskType",
    "AgentType",
    "VoteType",
    # Constants
    "MODEL_HAIKU",
    "MODEL_SONNET",
    "MODEL_OPUS",
    # Task analysis
    "TaskAnalyzer",
    # Routing
    "DynamicRouter",
    # Consensus
    "ConsensusManager",
    "ConsensusBuilder",
    "create_consensus_manager",
    # Agent pool
    "AgentPool",
    "AgentInstance",
    "AgentFactory",
    "AgentPoolStats",
    "AgentStatus",
    "create_agent_pool",
    # Orchestrator
    "Orchestrator",
    "ApprovalRequired",
    "create_orchestrator",
    "orchestrate_task",
]

__version__ = "1.0.0"
