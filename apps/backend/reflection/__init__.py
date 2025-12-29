"""
Agent Reflection Module
========================

Self-validation and working memory system for XAHEEN autonomous agents.
Enables agents (Planner, Coder, QA Reviewer, QA Fixer) to:

1. **Pre-Implementation Reflection**: Check for regressions and validate approach
2. **Mid-Execution Checkpoints**: Periodic self-validation during implementation
3. **Post-Execution Critique**: Self-assessment against acceptance criteria

Key Components:
- WorkingMemory: Transient state for current session with checkpointing
- ReflectionLoops: Pre/Mid/Post implementation validation
- RegressionMemory: Query historical failures from Supabase task_insights

Usage:
    from reflection import (
        WorkingMemory,
        ReflectionConfig,
        PreImplementationReflection,
        MidExecutionReflection,
        PostExecutionReflection,
        RegressionMemory,
    )

    # Create working memory for current subtask
    memory = WorkingMemory(
        current_subtask_id="subtask-001",
        phase="pre_implementation",
    )

    # Run pre-implementation checks
    pre_check = PreImplementationReflection(config, regression_memory)
    result = await pre_check.validate(context)

    if result.can_proceed:
        # Inject warnings into agent prompt
        if result.prompt_injection:
            prompt += result.prompt_injection

    # Save checkpoint during implementation
    memory.create_checkpoint("completed initial setup")
    memory.save(spec_dir)

    # Post-execution self-critique
    post_check = PostExecutionReflection(config)
    verdict = await post_check.validate(context)
"""

from pathlib import Path

# Configuration
from .config import (
    AgentReflectionConfig,
    ReflectionConfig,
    ReflectionPhase,
)

# Working Memory
from .working_memory import (
    Assumption,
    Checkpoint,
    Decision,
    IntermediateResult,
    WorkingMemory,
)

# Reflection Loops
from .loops import (
    MidExecutionReflection,
    PostExecutionReflection,
    PreImplementationReflection,
    ReflectionContext,
    ReflectionLoop,
    ReflectionResult,
    ValidationIssue,
    Verdict,
)

# Regression Memory
from .regression import (
    FailureRecord,
    RegressionMemory,
)

__all__ = [
    # Config
    "ReflectionConfig",
    "AgentReflectionConfig",
    "ReflectionPhase",
    # Working Memory
    "WorkingMemory",
    "Assumption",
    "Decision",
    "IntermediateResult",
    "Checkpoint",
    # Base types
    "ReflectionLoop",
    "ReflectionContext",
    "ReflectionResult",
    "ValidationIssue",
    "Verdict",
    # Loops
    "PreImplementationReflection",
    "MidExecutionReflection",
    "PostExecutionReflection",
    # Regression
    "RegressionMemory",
    "FailureRecord",
]


def get_reflection_config(project_dir: Path) -> ReflectionConfig:
    """
    Get the reflection configuration for a project.

    Args:
        project_dir: Project root directory

    Returns:
        ReflectionConfig with per-agent settings
    """
    return ReflectionConfig.from_env(project_dir)


def get_working_memory(spec_dir: Path) -> WorkingMemory | None:
    """
    Load existing working memory from spec directory.

    Args:
        spec_dir: Spec directory containing memory/working_memory.json

    Returns:
        WorkingMemory if exists, None otherwise
    """
    return WorkingMemory.load(spec_dir)
