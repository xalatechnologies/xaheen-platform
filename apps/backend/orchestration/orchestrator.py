"""
Main Orchestrator Module
========================

Central coordination point for multi-agent task execution.
"""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .agent_pool import AgentFactory, AgentPool, AgentStatus, create_agent_pool
from .config import OrchestrationConfig, get_orchestration_config
from .consensus import ConsensusManager, create_consensus_manager
from .models import (
    AgentType,
    ComplexityLevel,
    ConsensusOutcome,
    ExecutionResult,
    RoutingDecision,
    SecurityRisk,
    TaskAnalysis,
    TaskContext,
    TaskType,
)
from .router import DynamicRouter
from .task_analyzer import TaskAnalyzer

logger = logging.getLogger(__name__)


class ApprovalRequired(Exception):
    """Raised when human approval is required before execution."""

    def __init__(self, reason: str, task_id: str):
        self.reason = reason
        self.task_id = task_id
        super().__init__(f"Approval required for task {task_id}: {reason}")


class Orchestrator:
    """
    Main orchestrator for multi-agent task execution.

    Coordinates:
    - Task analysis and routing
    - Agent pool management
    - Consensus for high-stakes decisions
    - Audit logging
    - Error handling and recovery
    """

    def __init__(
        self,
        project_dir: Path,
        spec_dir: Path,
        config: OrchestrationConfig | None = None,
        router: DynamicRouter | None = None,
        audit_logger: Any | None = None,
    ):
        """
        Initialize the orchestrator.

        Args:
            project_dir: Project root directory
            spec_dir: Spec directory
            config: Orchestration configuration
            router: Dynamic router (created if not provided)
            audit_logger: Audit logger instance (from audit module)
        """
        self.project_dir = Path(project_dir)
        self.spec_dir = Path(spec_dir)
        self.config = config or get_orchestration_config()

        # Initialize components
        self._router = router or DynamicRouter(self.config)
        self._analyzer = TaskAnalyzer(self.config)
        self._agent_pool = create_agent_pool(
            self.project_dir, self.spec_dir, self.config
        )
        self._consensus_manager = create_consensus_manager(self.config)

        # Set up consensus agent executor
        self._consensus_manager.set_agent_executor(self._execute_single_agent)

        # Audit logging
        self._audit_logger = audit_logger

        # Session tracking
        self._session_id = f"orch-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"

        # Approval callbacks
        self._approval_callback: Any | None = None

        # Agent session executor (to be set by caller)
        self._agent_session_executor: Any | None = None

    def set_agent_session_executor(self, executor: Any) -> None:
        """
        Set the agent session executor.

        The executor should be an async function with signature:
            async def executor(
                context: TaskContext,
                routing: RoutingDecision,
            ) -> ExecutionResult

        Args:
            executor: Async function to execute agent sessions
        """
        self._agent_session_executor = executor

    def set_approval_callback(
        self,
        callback: Any,
    ) -> None:
        """
        Set the approval callback for tasks requiring human approval.

        The callback should be an async function with signature:
            async def callback(
                task_id: str,
                reason: str,
                context: TaskContext,
            ) -> bool  # True if approved

        Args:
            callback: Async function to request approval
        """
        self._approval_callback = callback

    async def execute_task(
        self,
        task: dict[str, Any],
        context: TaskContext,
    ) -> ExecutionResult:
        """
        Execute a task with full orchestration.

        This is the main entry point for task execution.

        Args:
            task: Task data (description, files, etc.)
            context: Task context

        Returns:
            ExecutionResult with status and output
        """
        start_time = time.time()
        logger.info(f"Executing task {context.task_id}")

        try:
            # 1. Analyze task
            analysis = self._analyzer.analyze_task(task, context)
            logger.debug(
                f"Task analysis: complexity={analysis.complexity_level.value}, "
                f"security={analysis.security_risk.value}"
            )

            # 2. Determine routing
            routing = self._router.determine_routing(analysis, context)
            logger.debug(
                f"Routing: model={routing.model_id}, "
                f"thinking={routing.thinking_budget}, "
                f"consensus={routing.use_consensus}"
            )

            # 3. Log routing decision
            if self._audit_logger:
                self._log_routing_decision(context, analysis, routing)

            # 4. Check for required approval
            if routing.requires_approval:
                approved = await self._request_approval(
                    context.task_id,
                    routing.approval_reason or "High-risk operation",
                    context,
                )
                if not approved:
                    return ExecutionResult(
                        task_id=context.task_id,
                        success=False,
                        status="rejected",
                        error="Human approval denied",
                        routing_decision=routing,
                    )

            # 5. Execute with or without consensus
            if routing.use_consensus:
                result = await self._execute_with_consensus(
                    task, context, routing
                )
            else:
                result = await self._execute_single_task(task, context, routing)

            # 6. Update result with timing
            duration_ms = int((time.time() - start_time) * 1000)
            result.duration_ms = duration_ms
            result.routing_decision = routing

            # 7. Log completion
            if self._audit_logger:
                self._log_execution_result(context, result)

            return result

        except ApprovalRequired as e:
            logger.warning(f"Approval required: {e}")
            return ExecutionResult(
                task_id=context.task_id,
                success=False,
                status="pending_approval",
                error=str(e),
            )

        except Exception as e:
            logger.error(f"Task execution failed: {e}", exc_info=True)
            duration_ms = int((time.time() - start_time) * 1000)
            return ExecutionResult(
                task_id=context.task_id,
                success=False,
                status="error",
                error=str(e),
                duration_ms=duration_ms,
            )

    async def _execute_single_task(
        self,
        task: dict[str, Any],
        context: TaskContext,
        routing: RoutingDecision,
    ) -> ExecutionResult:
        """Execute a single task without consensus."""
        if not self._agent_session_executor:
            raise ValueError(
                "Agent session executor not set. "
                "Call set_agent_session_executor first."
            )

        # Acquire pool slot
        await self._agent_pool.acquire()

        try:
            # Get or create agent
            agent = self._agent_pool.get_agent(routing.agent_type)
            if not agent:
                return ExecutionResult(
                    task_id=context.task_id,
                    success=False,
                    status="error",
                    error="No agent available (pool at capacity)",
                )

            # Mark agent running
            self._agent_pool.mark_agent_running(agent.id, context.task_id)

            try:
                # Execute via configured executor
                result = await self._agent_session_executor(context, routing)

                # Mark completion
                self._agent_pool.mark_agent_completed(
                    agent.id,
                    result=result,
                    tokens_used=result.tokens_used,
                    cost_usd=result.cost_usd,
                )

                return result

            except Exception as e:
                self._agent_pool.mark_agent_failed(agent.id, str(e))
                raise

        finally:
            self._agent_pool.release()

    async def _execute_with_consensus(
        self,
        task: dict[str, Any],
        context: TaskContext,
        routing: RoutingDecision,
    ) -> ExecutionResult:
        """Execute a task with multi-agent consensus."""
        logger.info(
            f"Running consensus with {routing.consensus_count} agents"
        )

        outcome = await self._consensus_manager.run_consensus(
            task=task,
            context=context,
            routing=routing,
            agent_count=routing.consensus_count,
        )

        # Log consensus outcome
        if self._audit_logger:
            self._log_consensus_outcome(context, outcome)

        # Determine success based on consensus
        success = outcome.consensus_reached and outcome.final_decision == "approve"

        return ExecutionResult(
            task_id=context.task_id,
            success=success,
            status="complete" if success else "rejected",
            output=outcome.merged_output,
            consensus_outcome=outcome,
        )

    def _execute_single_agent(
        self,
        context: TaskContext,
        routing: RoutingDecision,
        agent_id: str,
    ) -> ExecutionResult:
        """
        Execute a single agent for consensus (sync wrapper).

        This is called by ConsensusManager for each agent.
        """
        if not self._agent_session_executor:
            return ExecutionResult(
                task_id=context.task_id,
                success=False,
                status="error",
                error="Agent session executor not configured",
                session_id=agent_id,
            )

        try:
            # Run async executor in current loop
            loop = asyncio.get_event_loop()
            if loop.is_running():
                # Create new event loop for thread
                import concurrent.futures

                with concurrent.futures.ThreadPoolExecutor() as pool:
                    future = pool.submit(
                        asyncio.run,
                        self._agent_session_executor(context, routing),
                    )
                    result = future.result(
                        timeout=self.config.agent_timeout_seconds
                    )
            else:
                result = loop.run_until_complete(
                    self._agent_session_executor(context, routing)
                )

            result.session_id = agent_id
            return result

        except Exception as e:
            return ExecutionResult(
                task_id=context.task_id,
                success=False,
                status="error",
                error=str(e),
                session_id=agent_id,
            )

    async def _request_approval(
        self,
        task_id: str,
        reason: str,
        context: TaskContext,
    ) -> bool:
        """
        Request human approval for a high-risk task.

        Args:
            task_id: Task requiring approval
            reason: Reason approval is needed
            context: Task context

        Returns:
            True if approved, False otherwise
        """
        if not self._approval_callback:
            logger.warning(
                f"No approval callback set, auto-rejecting task {task_id}"
            )
            return False

        try:
            approved = await self._approval_callback(task_id, reason, context)
            logger.info(
                f"Approval for {task_id}: {'granted' if approved else 'denied'}"
            )
            return approved
        except Exception as e:
            logger.error(f"Approval request failed: {e}")
            return False

    def _log_routing_decision(
        self,
        context: TaskContext,
        analysis: TaskAnalysis,
        routing: RoutingDecision,
    ) -> None:
        """Log routing decision to audit logger."""
        if not self._audit_logger:
            return

        try:
            self._audit_logger.log_routing_decision(
                task=context.description,
                analysis={
                    "task_id": context.task_id,
                    "complexity_score": analysis.complexity_score,
                    "complexity_level": analysis.complexity_level.value,
                    "security_risk": analysis.security_risk.value,
                },
                routing={
                    "model": routing.model_id,
                    "thinking_budget": routing.thinking_budget,
                    "agent": routing.agent_type,
                    "consensus": routing.use_consensus,
                },
                rationale=routing.rationale,
                confidence=routing.confidence,
            )
        except Exception as e:
            logger.warning(f"Failed to log routing decision: {e}")

    def _log_execution_result(
        self,
        context: TaskContext,
        result: ExecutionResult,
    ) -> None:
        """Log execution result to audit logger."""
        if not self._audit_logger:
            return

        try:
            from audit.models import DecisionType, OutcomeStatus

            outcome = (
                OutcomeStatus.SUCCESS if result.success else OutcomeStatus.FAILURE
            )

            self._audit_logger.log_decision(
                decision_type=DecisionType.IMPLEMENTATION,
                task_id=context.task_id,
                decision=f"Task {result.status}",
                rationale=result.output[:500] if result.output else "",
                outcome=outcome,
                outcome_details={
                    "status": result.status,
                    "duration_ms": result.duration_ms,
                    "tokens_used": result.tokens_used,
                    "cost_usd": result.cost_usd,
                },
                duration_ms=result.duration_ms,
            )
        except Exception as e:
            logger.warning(f"Failed to log execution result: {e}")

    def _log_consensus_outcome(
        self,
        context: TaskContext,
        outcome: ConsensusOutcome,
    ) -> None:
        """Log consensus outcome to audit logger."""
        if not self._audit_logger:
            return

        try:
            self._audit_logger.log_consensus(
                task=context.description,
                individual_results=[v.to_dict() for v in outcome.votes],
                consensus={
                    "decision": outcome.final_decision,
                    "rationale": f"Agreement: {outcome.agreement_score:.2%}",
                },
            )
        except Exception as e:
            logger.warning(f"Failed to log consensus outcome: {e}")

    # =========================================================================
    # CONVENIENCE METHODS
    # =========================================================================

    async def execute_subtask(
        self,
        subtask: dict[str, Any],
        project_capabilities: dict[str, Any] | None = None,
    ) -> ExecutionResult:
        """
        Execute a subtask from an implementation plan.

        Convenience method that creates context from subtask data.

        Args:
            subtask: Subtask dictionary from implementation plan
            project_capabilities: Optional project capabilities

        Returns:
            ExecutionResult
        """
        context = TaskContext(
            task_id=subtask.get("id", str(uuid.uuid4())),
            task_type=TaskType.SUBTASK.value,
            description=subtask.get("description", ""),
            file_count=len(subtask.get("files_to_modify", [])),
            files_to_modify=subtask.get("files_to_modify", []),
            previous_attempts=subtask.get("attempts", 0),
            project_capabilities=project_capabilities or {},
            spec_dir=str(self.spec_dir),
            project_dir=str(self.project_dir),
        )

        return await self.execute_task(subtask, context)

    async def execute_qa_review(
        self,
        context: TaskContext,
    ) -> ExecutionResult:
        """
        Execute QA review with optimized routing.

        Args:
            context: Task context

        Returns:
            ExecutionResult
        """
        routing = self._router.route_for_qa_review(context)
        return await self._execute_single_task({}, context, routing)

    async def execute_qa_fix(
        self,
        context: TaskContext,
        issues: list[str],
    ) -> ExecutionResult:
        """
        Execute QA fix with optimized routing.

        Args:
            context: Task context
            issues: List of issues to fix

        Returns:
            ExecutionResult
        """
        routing = self._router.route_for_qa_fix(context)
        task = {"issues": issues}
        return await self._execute_single_task(task, context, routing)

    async def execute_planning(
        self,
        context: TaskContext,
    ) -> ExecutionResult:
        """
        Execute planning phase with optimized routing.

        Args:
            context: Task context

        Returns:
            ExecutionResult
        """
        routing = self._router.route_for_planning(context)
        return await self._execute_single_task({}, context, routing)

    # =========================================================================
    # LIFECYCLE METHODS
    # =========================================================================

    def get_pool_stats(self) -> dict[str, Any]:
        """Get agent pool statistics."""
        stats = self._agent_pool.get_stats()
        return {
            "total_agents": stats.total_agents,
            "idle_agents": stats.idle_agents,
            "running_agents": stats.running_agents,
            "completed_agents": stats.completed_agents,
            "failed_agents": stats.failed_agents,
            "total_tasks": stats.total_tasks_executed,
            "total_tokens": stats.total_tokens_used,
            "total_cost_usd": stats.total_cost_usd,
            "average_duration_ms": stats.average_duration_ms,
        }

    async def shutdown(self, timeout: float = 30.0) -> None:
        """
        Shutdown the orchestrator gracefully.

        Args:
            timeout: Maximum time to wait for agents
        """
        logger.info("Shutting down orchestrator...")
        await self._agent_pool.shutdown(timeout)
        logger.info("Orchestrator shutdown complete")


# =============================================================================
# FACTORY FUNCTIONS
# =============================================================================


def create_orchestrator(
    project_dir: Path,
    spec_dir: Path,
    config: OrchestrationConfig | None = None,
    audit_logger: Any | None = None,
) -> Orchestrator:
    """
    Factory function to create an Orchestrator.

    Args:
        project_dir: Project root directory
        spec_dir: Spec directory
        config: Optional orchestration configuration
        audit_logger: Optional audit logger

    Returns:
        Configured Orchestrator
    """
    return Orchestrator(
        project_dir=project_dir,
        spec_dir=spec_dir,
        config=config,
        audit_logger=audit_logger,
    )


async def orchestrate_task(
    project_dir: Path,
    spec_dir: Path,
    task: dict[str, Any],
    context: TaskContext,
    agent_executor: Any,
    config: OrchestrationConfig | None = None,
) -> ExecutionResult:
    """
    One-shot function to orchestrate a single task.

    Convenience function for simple use cases.

    Args:
        project_dir: Project root directory
        spec_dir: Spec directory
        task: Task data
        context: Task context
        agent_executor: Async function to execute agents
        config: Optional configuration

    Returns:
        ExecutionResult
    """
    orchestrator = create_orchestrator(project_dir, spec_dir, config)
    orchestrator.set_agent_session_executor(agent_executor)

    try:
        return await orchestrator.execute_task(task, context)
    finally:
        await orchestrator.shutdown(timeout=5.0)
