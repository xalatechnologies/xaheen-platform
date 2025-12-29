"""
Consensus Manager Module
========================

Multi-agent consensus for high-stakes decisions.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

from .config import ConsensusConfig, OrchestrationConfig, get_orchestration_config
from .models import (
    AgentType,
    ConsensusOutcome,
    ConsensusVote,
    ExecutionResult,
    RoutingDecision,
    TaskContext,
    VoteType,
)

logger = logging.getLogger(__name__)


class ConsensusManager:
    """
    Manages multi-agent consensus for high-stakes decisions.

    Spawns multiple agents to evaluate a task, collects votes,
    calculates agreement, and merges outputs.
    """

    def __init__(
        self,
        config: OrchestrationConfig | None = None,
        agent_executor: Callable[
            [TaskContext, RoutingDecision, str], ExecutionResult
        ]
        | None = None,
    ):
        """
        Initialize the consensus manager.

        Args:
            config: Orchestration configuration
            agent_executor: Async function to execute an agent
                           Signature: (context, routing, agent_id) -> ExecutionResult
        """
        self.config = config or get_orchestration_config()
        self._agent_executor = agent_executor
        self._consensus_config = self.config.consensus

    def set_agent_executor(
        self,
        executor: Callable[[TaskContext, RoutingDecision, str], ExecutionResult],
    ) -> None:
        """Set the agent executor function."""
        self._agent_executor = executor

    async def run_consensus(
        self,
        task: dict[str, Any],
        context: TaskContext,
        routing: RoutingDecision,
        agent_count: int | None = None,
    ) -> ConsensusOutcome:
        """
        Run multi-agent consensus on a task.

        Args:
            task: Task data
            context: Task context
            routing: Base routing decision (agents may modify)
            agent_count: Number of agents (defaults to config)

        Returns:
            ConsensusOutcome with votes, agreement, and merged output
        """
        if not self._agent_executor:
            raise ValueError("Agent executor not set. Call set_agent_executor first.")

        num_agents = agent_count or self._consensus_config.agent_count
        logger.info(
            f"Starting consensus with {num_agents} agents for task {context.task_id}"
        )

        # Generate unique agent IDs
        agent_ids = [f"agent-{i+1}-{uuid.uuid4().hex[:8]}" for i in range(num_agents)]

        # Run agents in parallel
        tasks = [
            self._run_single_agent(task, context, routing, agent_id)
            for agent_id in agent_ids
        ]

        # Gather results with timeout
        try:
            results = await asyncio.wait_for(
                asyncio.gather(*tasks, return_exceptions=True),
                timeout=self._consensus_config.timeout_seconds * num_agents,
            )
        except asyncio.TimeoutError:
            logger.warning("Consensus timed out, using partial results")
            results = []

        # Process results into votes
        votes = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                logger.error(f"Agent {agent_ids[i]} failed: {result}")
                votes.append(
                    ConsensusVote(
                        agent_id=agent_ids[i],
                        vote=VoteType.ABSTAIN,
                        confidence=0.0,
                        rationale=f"Agent failed: {str(result)}",
                    )
                )
            elif isinstance(result, ExecutionResult):
                vote = self._extract_vote(result, agent_ids[i])
                votes.append(vote)
            else:
                votes.append(
                    ConsensusVote(
                        agent_id=agent_ids[i],
                        vote=VoteType.ABSTAIN,
                        confidence=0.0,
                        rationale="Unknown result type",
                    )
                )

        # Calculate agreement
        agreement_score = self._calculate_agreement(votes)
        consensus_reached = agreement_score >= self._consensus_config.threshold

        # Determine final decision
        final_decision, merged_output = self._determine_final_decision(
            votes, consensus_reached
        )

        # Collect dissenting views
        dissenting_views = self._collect_dissenting_views(votes, final_decision)

        # Check if fallback was used
        fallback_used = not consensus_reached
        fallback_agent_id = ""
        if fallback_used:
            # Use highest confidence result
            best_vote = max(votes, key=lambda v: v.confidence)
            fallback_agent_id = best_vote.agent_id
            merged_output = best_vote.result_summary

        return ConsensusOutcome(
            task_id=context.task_id,
            votes=votes,
            agreement_score=agreement_score,
            consensus_reached=consensus_reached,
            final_decision=final_decision,
            merged_output=merged_output,
            dissenting_views=dissenting_views,
            fallback_used=fallback_used,
            fallback_agent_id=fallback_agent_id,
        )

    async def _run_single_agent(
        self,
        task: dict[str, Any],
        context: TaskContext,
        routing: RoutingDecision,
        agent_id: str,
    ) -> ExecutionResult:
        """Run a single agent and return its result."""
        try:
            # Execute agent via the provided executor
            result = await asyncio.to_thread(
                self._agent_executor, context, routing, agent_id
            )
            return result
        except Exception as e:
            logger.error(f"Agent {agent_id} execution failed: {e}")
            return ExecutionResult(
                task_id=context.task_id,
                success=False,
                status="error",
                error=str(e),
                session_id=agent_id,
            )

    def _extract_vote(
        self,
        result: ExecutionResult,
        agent_id: str,
    ) -> ConsensusVote:
        """Extract a vote from an execution result."""
        if not result.success:
            return ConsensusVote(
                agent_id=agent_id,
                vote=VoteType.ABSTAIN,
                confidence=0.0,
                rationale=f"Execution failed: {result.error or 'unknown error'}",
            )

        # Determine vote type based on result
        vote_type = VoteType.APPROVE
        if result.status == "error":
            vote_type = VoteType.REJECT
        elif result.status in ("continue", "stuck"):
            vote_type = VoteType.ABSTAIN

        # Extract confidence from routing decision if available
        confidence = 0.7  # Default
        if result.routing_decision:
            confidence = result.routing_decision.confidence

        return ConsensusVote(
            agent_id=agent_id,
            vote=vote_type,
            confidence=confidence,
            rationale=result.output[:500] if result.output else "",
            result_summary=result.output,
        )

    def _calculate_agreement(self, votes: list[ConsensusVote]) -> float:
        """
        Calculate weighted agreement score.

        Uses confidence-weighted voting where each vote contributes
        proportionally to its confidence level.
        """
        if not votes:
            return 0.0

        # Filter out abstentions and low-confidence votes
        valid_votes = [
            v
            for v in votes
            if v.vote != VoteType.ABSTAIN
            and v.confidence >= self._consensus_config.min_confidence
        ]

        if not valid_votes:
            return 0.0

        # Count weighted votes
        if self._consensus_config.use_weighted_voting:
            approve_weight = sum(
                v.confidence for v in valid_votes if v.vote == VoteType.APPROVE
            )
            reject_weight = sum(
                v.confidence for v in valid_votes if v.vote == VoteType.REJECT
            )
            total_weight = approve_weight + reject_weight

            if total_weight == 0:
                return 0.0

            # Agreement is the proportion of the majority vote type
            majority_weight = max(approve_weight, reject_weight)
            return majority_weight / total_weight
        else:
            # Simple majority
            approve_count = sum(
                1 for v in valid_votes if v.vote == VoteType.APPROVE
            )
            reject_count = sum(
                1 for v in valid_votes if v.vote == VoteType.REJECT
            )
            total = approve_count + reject_count

            if total == 0:
                return 0.0

            majority_count = max(approve_count, reject_count)
            return majority_count / total

    def _determine_final_decision(
        self,
        votes: list[ConsensusVote],
        consensus_reached: bool,
    ) -> tuple[str, str]:
        """
        Determine the final decision and merged output.

        Returns:
            Tuple of (decision, merged_output)
        """
        if not votes:
            return "defer", ""

        # Count votes by type
        approve_votes = [v for v in votes if v.vote == VoteType.APPROVE]
        reject_votes = [v for v in votes if v.vote == VoteType.REJECT]

        # Determine majority decision
        if len(approve_votes) > len(reject_votes):
            decision = "approve"
            agreeing_votes = approve_votes
        elif len(reject_votes) > len(approve_votes):
            decision = "reject"
            agreeing_votes = reject_votes
        else:
            # Tie - use weighted confidence
            approve_confidence = sum(v.confidence for v in approve_votes)
            reject_confidence = sum(v.confidence for v in reject_votes)

            if approve_confidence >= reject_confidence:
                decision = "approve"
                agreeing_votes = approve_votes
            else:
                decision = "reject"
                agreeing_votes = reject_votes

        # Merge outputs from agreeing agents
        merged_output = self._merge_outputs(agreeing_votes)

        return decision, merged_output

    def _merge_outputs(self, votes: list[ConsensusVote]) -> str:
        """
        Merge outputs from agreeing agents.

        Prioritizes outputs by confidence level.
        """
        if not votes:
            return ""

        # Sort by confidence (highest first)
        sorted_votes = sorted(votes, key=lambda v: v.confidence, reverse=True)

        # Use the highest confidence output as the base
        best_output = sorted_votes[0].result_summary

        # For now, just return the best output
        # TODO: Implement intelligent merging of compatible outputs
        return best_output

    def _collect_dissenting_views(
        self,
        votes: list[ConsensusVote],
        final_decision: str,
    ) -> list[str]:
        """Collect rationales from dissenting votes."""
        dissenting = []

        for vote in votes:
            # Determine if this vote dissents from final decision
            is_dissenting = (
                (final_decision == "approve" and vote.vote == VoteType.REJECT)
                or (final_decision == "reject" and vote.vote == VoteType.APPROVE)
            )

            if is_dissenting and vote.rationale:
                dissenting.append(
                    f"[{vote.agent_id}] {vote.rationale}"
                )

        return dissenting

    def requires_consensus(
        self,
        context: TaskContext,
        routing: RoutingDecision,
    ) -> bool:
        """
        Check if a task requires consensus based on context and routing.

        Args:
            context: Task context
            routing: Routing decision

        Returns:
            True if consensus is required
        """
        # Check routing decision
        if routing.use_consensus:
            return True

        # Check configuration
        if not self._consensus_config.enabled:
            return False

        # High-risk operations
        if routing.requires_approval:
            return True

        return False


class ConsensusBuilder:
    """
    Builder pattern for creating consensus configurations.

    Provides a fluent API for customizing consensus behavior.
    """

    def __init__(self):
        """Initialize with default configuration."""
        self._config = ConsensusConfig()

    def with_threshold(self, threshold: float) -> ConsensusBuilder:
        """Set the agreement threshold."""
        self._config.threshold = threshold
        return self

    def with_agent_count(self, count: int) -> ConsensusBuilder:
        """Set the number of agents."""
        self._config.agent_count = count
        return self

    def with_min_confidence(self, confidence: float) -> ConsensusBuilder:
        """Set minimum confidence for counting votes."""
        self._config.min_confidence = confidence
        return self

    def with_timeout(self, seconds: int) -> ConsensusBuilder:
        """Set per-agent timeout."""
        self._config.timeout_seconds = seconds
        return self

    def with_weighted_voting(self, enabled: bool) -> ConsensusBuilder:
        """Enable or disable weighted voting."""
        self._config.use_weighted_voting = enabled
        return self

    def build(self) -> ConsensusConfig:
        """Build the configuration."""
        return self._config


def create_consensus_manager(
    config: OrchestrationConfig | None = None,
) -> ConsensusManager:
    """
    Factory function to create a ConsensusManager.

    Args:
        config: Optional orchestration configuration

    Returns:
        Configured ConsensusManager
    """
    return ConsensusManager(config=config)
