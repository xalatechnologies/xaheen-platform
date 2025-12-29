"""
Dynamic Router Module
=====================

Routes tasks to appropriate models and agents based on analysis.
"""

from __future__ import annotations

import logging
from typing import Any

from .config import OrchestrationConfig, get_orchestration_config
from .models import (
    MODEL_HAIKU,
    MODEL_OPUS,
    MODEL_SONNET,
    AgentType,
    ComplexityLevel,
    RoutingDecision,
    SecurityRisk,
    TaskAnalysis,
    TaskContext,
)

logger = logging.getLogger(__name__)


# Model selection rules by complexity
MODEL_BY_COMPLEXITY: dict[ComplexityLevel, str] = {
    ComplexityLevel.TRIVIAL: MODEL_HAIKU,
    ComplexityLevel.LOW: MODEL_SONNET,
    ComplexityLevel.MEDIUM: MODEL_SONNET,
    ComplexityLevel.HIGH: MODEL_OPUS,
    ComplexityLevel.CRITICAL: MODEL_OPUS,
}

# Thinking budget by complexity (tokens)
THINKING_BY_COMPLEXITY: dict[ComplexityLevel, int | None] = {
    ComplexityLevel.TRIVIAL: None,  # No extended thinking for trivial tasks
    ComplexityLevel.LOW: 1024,
    ComplexityLevel.MEDIUM: 4096,
    ComplexityLevel.HIGH: 16384,
    ComplexityLevel.CRITICAL: 65536,
}

# Consensus requirements by complexity/risk
CONSENSUS_REQUIRED: dict[str, bool] = {
    "complexity_critical": True,
    "security_critical": True,
    "security_high_with_deletion": True,
}


class DynamicRouter:
    """
    Routes tasks to appropriate models and agents.

    Determines:
    - Model selection (haiku, sonnet, opus)
    - Thinking budget allocation
    - Consensus requirements
    - Agent type assignment
    - Approval requirements
    """

    def __init__(self, config: OrchestrationConfig | None = None):
        """
        Initialize the router.

        Args:
            config: Orchestration configuration (uses global if not provided)
        """
        self.config = config or get_orchestration_config()

    def determine_routing(
        self,
        analysis: TaskAnalysis,
        context: TaskContext | None = None,
    ) -> RoutingDecision:
        """
        Determine routing based on task analysis.

        Args:
            analysis: Task analysis results
            context: Optional task context for additional info

        Returns:
            RoutingDecision with model, thinking, and agent configuration
        """
        # Start with base routing from complexity
        model_id = self._select_model(analysis)
        thinking_budget = self._select_thinking_budget(analysis)

        # Apply overrides for security risks
        model_id, thinking_budget = self._apply_security_overrides(
            model_id, thinking_budget, analysis
        )

        # Apply cost optimization if enabled
        if self.config.cost_optimization:
            model_id, thinking_budget = self._apply_cost_optimization(
                model_id, thinking_budget, analysis
            )

        # Determine agent type
        agent_type = self._determine_agent_type(analysis, context)

        # Determine consensus requirements
        use_consensus, consensus_count = self._determine_consensus(analysis)

        # Check approval requirements
        requires_approval = analysis.requires_human_approval
        approval_reason = analysis.approval_reason

        # Build rationale
        rationale = self._build_rationale(
            model_id, thinking_budget, agent_type, analysis
        )

        # Calculate confidence
        confidence = self._calculate_routing_confidence(analysis)

        return RoutingDecision(
            model_id=model_id,
            thinking_budget=thinking_budget,
            agent_type=agent_type,
            use_consensus=use_consensus,
            consensus_count=consensus_count,
            requires_approval=requires_approval,
            approval_reason=approval_reason,
            rationale=rationale,
            confidence=confidence,
            use_subagents=self._should_use_subagents(analysis),
            max_parallel_agents=self.config.max_parallel_agents,
            priority=self._calculate_priority(analysis),
            timeout_seconds=self.config.agent_timeout_seconds,
        )

    def _select_model(self, analysis: TaskAnalysis) -> str:
        """Select model based on complexity level."""
        if not self.config.enable_dynamic_routing:
            return self.config.default_model

        return MODEL_BY_COMPLEXITY.get(
            analysis.complexity_level, MODEL_SONNET
        )

    def _select_thinking_budget(self, analysis: TaskAnalysis) -> int | None:
        """Select thinking budget based on complexity."""
        if not self.config.enable_dynamic_routing:
            return self.config.get_thinking_budget(
                analysis.complexity_level.value
            )

        return THINKING_BY_COMPLEXITY.get(
            analysis.complexity_level, 4096
        )

    def _apply_security_overrides(
        self,
        model_id: str,
        thinking_budget: int | None,
        analysis: TaskAnalysis,
    ) -> tuple[str, int | None]:
        """
        Apply security-based routing overrides.

        High-risk tasks get upgraded to more capable models.
        """
        if analysis.security_risk == SecurityRisk.CRITICAL:
            # Critical security: always use Opus with max thinking
            return MODEL_OPUS, 65536

        if analysis.security_risk == SecurityRisk.HIGH:
            # High security: upgrade to at least Sonnet with high thinking
            if model_id == MODEL_HAIKU:
                model_id = MODEL_SONNET
            if (thinking_budget or 0) < 16384:
                thinking_budget = 16384

        if analysis.modifies_database or analysis.deletes_files:
            # Destructive operations: ensure adequate thinking
            if (thinking_budget or 0) < 4096:
                thinking_budget = 4096

        return model_id, thinking_budget

    def _apply_cost_optimization(
        self,
        model_id: str,
        thinking_budget: int | None,
        analysis: TaskAnalysis,
    ) -> tuple[str, int | None]:
        """
        Apply cost optimizations where safe.

        Downgrades models for simple tasks when confidence is high.
        """
        if not self.config.cost.enabled:
            return model_id, thinking_budget

        # Don't optimize high-risk or complex tasks
        if analysis.security_risk in (SecurityRisk.HIGH, SecurityRisk.CRITICAL):
            return model_id, thinking_budget

        if analysis.complexity_level in (
            ComplexityLevel.HIGH,
            ComplexityLevel.CRITICAL,
        ):
            return model_id, thinking_budget

        # Downgrade trivial tasks with high confidence
        if (
            self.config.cost.downgrade_on_simple_tasks
            and analysis.complexity_level == ComplexityLevel.TRIVIAL
            and analysis.confidence > 0.8
        ):
            model_id = MODEL_HAIKU
            thinking_budget = None

        # Reduce thinking for low complexity tasks
        if (
            analysis.complexity_level == ComplexityLevel.LOW
            and analysis.confidence > 0.7
            and (thinking_budget or 0) > 1024
        ):
            thinking_budget = 1024

        return model_id, thinking_budget

    def _determine_agent_type(
        self,
        analysis: TaskAnalysis,
        context: TaskContext | None,
    ) -> str:
        """Determine the appropriate agent type."""
        if context and context.task_type:
            # Map task type to agent type
            type_mapping = {
                "planning": AgentType.PLANNER.value,
                "subtask": AgentType.CODER.value,
                "qa_review": AgentType.QA_REVIEWER.value,
                "fix": AgentType.QA_FIXER.value,
            }
            return type_mapping.get(context.task_type, AgentType.CODER.value)

        # Default based on analysis
        if analysis.involves_bug_fix:
            return AgentType.CODER.value

        if analysis.involves_refactoring or analysis.involves_new_feature:
            return AgentType.CODER.value

        return AgentType.CODER.value

    def _determine_consensus(
        self,
        analysis: TaskAnalysis,
    ) -> tuple[bool, int]:
        """Determine if consensus is required and agent count."""
        if not self.config.consensus.enabled:
            return False, 0

        use_consensus = False

        # Critical complexity requires consensus
        if analysis.complexity_level == ComplexityLevel.CRITICAL:
            use_consensus = True

        # Critical security risk requires consensus
        if analysis.security_risk == SecurityRisk.CRITICAL:
            use_consensus = True

        # High risk with deletions requires consensus
        if (
            analysis.security_risk == SecurityRisk.HIGH
            and analysis.deletes_files
        ):
            use_consensus = True

        consensus_count = (
            self.config.consensus.agent_count if use_consensus else 0
        )

        return use_consensus, consensus_count

    def _should_use_subagents(self, analysis: TaskAnalysis) -> bool:
        """Determine if subagents should be used for parallel work."""
        if not self.config.enable_subagents:
            return False

        # Large file counts benefit from subagents
        if analysis.file_count > 5:
            return True

        # High complexity might benefit
        if analysis.complexity_level in (
            ComplexityLevel.HIGH,
            ComplexityLevel.CRITICAL,
        ):
            return True

        return False

    def _calculate_priority(self, analysis: TaskAnalysis) -> int:
        """Calculate task priority (1-10, higher = more urgent)."""
        priority = 5  # Default

        # Security increases priority
        if analysis.security_risk == SecurityRisk.CRITICAL:
            priority = 10
        elif analysis.security_risk == SecurityRisk.HIGH:
            priority = 8

        # Bug fixes are higher priority
        if analysis.involves_bug_fix:
            priority = max(priority, 7)

        # Critical complexity needs attention
        if analysis.complexity_level == ComplexityLevel.CRITICAL:
            priority = max(priority, 8)

        return priority

    def _build_rationale(
        self,
        model_id: str,
        thinking_budget: int | None,
        agent_type: str,
        analysis: TaskAnalysis,
    ) -> str:
        """Build human-readable rationale for routing decision."""
        parts = []

        # Model selection rationale
        model_name = {
            MODEL_HAIKU: "Haiku (fast, cost-effective)",
            MODEL_SONNET: "Sonnet (balanced)",
            MODEL_OPUS: "Opus (highest capability)",
        }.get(model_id, model_id)

        parts.append(
            f"Model: {model_name} for {analysis.complexity_level.value} complexity"
        )

        # Thinking budget rationale
        if thinking_budget:
            parts.append(f"Thinking: {thinking_budget:,} tokens")
        else:
            parts.append("Thinking: disabled (trivial task)")

        # Security considerations
        if analysis.security_risk != SecurityRisk.LOW:
            parts.append(f"Security: {analysis.security_risk.value} risk")

        # Risk factors
        risks = []
        if analysis.deletes_files:
            risks.append("file deletion")
        if analysis.modifies_database:
            risks.append("database changes")
        if analysis.touches_credentials:
            risks.append("credentials")
        if risks:
            parts.append(f"Risks: {', '.join(risks)}")

        return "; ".join(parts)

    def _calculate_routing_confidence(self, analysis: TaskAnalysis) -> float:
        """Calculate confidence in routing decision."""
        # Start with analysis confidence
        confidence = analysis.confidence

        # High pattern matches increase confidence
        if len(analysis.matched_patterns) > 2:
            confidence += 0.1

        # Framework detection increases confidence
        if analysis.detected_frameworks:
            confidence += 0.05

        # Security analysis increases confidence
        if analysis.security_risk != SecurityRisk.LOW:
            confidence += 0.05

        return min(0.95, confidence)

    def route_for_qa_review(
        self,
        context: TaskContext,
    ) -> RoutingDecision:
        """
        Get routing decision for QA review tasks.

        QA review uses a fixed configuration optimized for validation.
        """
        return RoutingDecision(
            model_id=self.config.qa_model,
            thinking_budget=16384,  # High thinking for thorough review
            agent_type=AgentType.QA_REVIEWER.value,
            use_consensus=False,
            consensus_count=0,
            requires_approval=False,
            approval_reason=None,
            rationale="QA review: using standard QA model with high thinking budget",
            confidence=0.9,
            use_subagents=False,
            max_parallel_agents=1,
            priority=7,
            timeout_seconds=self.config.agent_timeout_seconds,
        )

    def route_for_qa_fix(
        self,
        context: TaskContext,
    ) -> RoutingDecision:
        """
        Get routing decision for QA fix tasks.

        QA fixes use a configuration similar to coding but focused on fixes.
        """
        return RoutingDecision(
            model_id=self.config.coding_model,
            thinking_budget=4096,  # Medium thinking for fixes
            agent_type=AgentType.QA_FIXER.value,
            use_consensus=False,
            consensus_count=0,
            requires_approval=False,
            approval_reason=None,
            rationale="QA fix: using coding model with medium thinking for targeted fixes",
            confidence=0.85,
            use_subagents=False,
            max_parallel_agents=1,
            priority=8,  # Fixes are higher priority
            timeout_seconds=self.config.agent_timeout_seconds,
        )

    def route_for_planning(
        self,
        context: TaskContext,
    ) -> RoutingDecision:
        """
        Get routing decision for planning tasks.

        Planning uses Opus with high thinking for strategic decisions.
        """
        return RoutingDecision(
            model_id=self.config.planning_model,
            thinking_budget=16384,  # High thinking for planning
            agent_type=AgentType.PLANNER.value,
            use_consensus=False,
            consensus_count=0,
            requires_approval=False,
            approval_reason=None,
            rationale="Planning: using planning model with high thinking for strategic decisions",
            confidence=0.9,
            use_subagents=False,
            max_parallel_agents=1,
            priority=6,
            timeout_seconds=self.config.agent_timeout_seconds,
        )
