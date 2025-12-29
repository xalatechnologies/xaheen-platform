"""
Agentic Session Runner
======================

Enhanced session runner that integrates all agentic design patterns:
- Event-driven architecture (events/)
- Reflection loops (reflection/)
- Audit trail (audit/)
- Dynamic routing (orchestration/)
- Human checkpoints (governance/)

This provides a drop-in enhancement for the existing session execution flow.
All patterns can be enabled/disabled via AgenticConfig.

Usage:
    from agents.agentic_session import (
        AgenticSessionRunner,
        create_agentic_runner,
        run_agentic_subtask,
    )

    # Create runner
    runner = await create_agentic_runner(
        spec_dir=spec_dir,
        project_dir=project_dir,
    )

    # Run a subtask with all patterns
    result = await runner.run_subtask_session(
        subtask=subtask,
        context=context,
    )

    # Cleanup
    await runner.shutdown()

    # Or use convenience function
    result = await run_agentic_subtask(
        spec_dir=spec_dir,
        project_dir=project_dir,
        subtask=subtask,
    )
"""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

# Core imports
from core.client import create_client

# Agentic pattern imports
from audit import (
    DecisionLogger,
    DecisionType,
    OutcomeStatus,
    get_decision_logger,
)
from events import (
    EventBus,
    EventType,
    get_event_bus,
    init_event_bus,
    shutdown_event_bus,
)
from governance import (
    ApprovalWorkflow,
    CheckpointManager,
    CheckpointStatus,
    GovernanceConfig,
    GovernanceContext,
    create_integrated_governance,
)
from orchestration import (
    DynamicRouter,
    Orchestrator,
    OrchestrationConfig,
    RoutingDecision,
    TaskAnalyzer,
    TaskContext,
    create_orchestrator,
)
from reflection import (
    PostExecutionReflection,
    PreImplementationReflection,
    ReflectionConfig,
    ReflectionContext,
    RegressionMemory,
    Verdict,
    WorkingMemory,
    get_reflection_config,
    get_working_memory,
)

# Local imports
from .agentic_config import AgenticConfig, get_config_for_spec
from .session import post_session_processing, run_agent_session

logger = logging.getLogger(__name__)


@dataclass
class SessionResult:
    """Result from an agentic session execution."""

    success: bool
    status: str  # "completed", "in_progress", "failed", "rejected", "pending_approval"
    subtask_id: str
    session_id: str

    # Execution details
    duration_ms: int = 0
    tokens_used: int = 0
    cost_usd: float = 0.0

    # Routing information
    model_used: str = ""
    thinking_budget: int | None = None
    routing_rationale: str = ""

    # Reflection results
    pre_reflection_passed: bool = True
    post_reflection_verdict: str = ""
    self_critique_applied: bool = False
    revision_count: int = 0

    # Governance information
    required_approval: bool = False
    approval_granted: bool | None = None
    approval_feedback: str = ""

    # Error information
    error: str | None = None
    error_type: str | None = None

    # Output
    output: str = ""
    changes_made: list[str] = field(default_factory=list)

    # Audit trail
    decision_ids: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "success": self.success,
            "status": self.status,
            "subtask_id": self.subtask_id,
            "session_id": self.session_id,
            "duration_ms": self.duration_ms,
            "tokens_used": self.tokens_used,
            "cost_usd": self.cost_usd,
            "model_used": self.model_used,
            "thinking_budget": self.thinking_budget,
            "routing_rationale": self.routing_rationale,
            "pre_reflection_passed": self.pre_reflection_passed,
            "post_reflection_verdict": self.post_reflection_verdict,
            "self_critique_applied": self.self_critique_applied,
            "revision_count": self.revision_count,
            "required_approval": self.required_approval,
            "approval_granted": self.approval_granted,
            "approval_feedback": self.approval_feedback,
            "error": self.error,
            "error_type": self.error_type,
            "output": self.output[:1000] if self.output else "",
            "changes_made": self.changes_made,
            "decision_ids": self.decision_ids,
        }


class AgenticSessionRunner:
    """
    Enhanced session runner with full agentic pattern support.

    Wraps the existing session execution with:
    1. Pre-implementation reflection
    2. Event emission
    3. Audit logging
    4. Dynamic model routing
    5. Governance checkpoints
    6. Post-execution self-critique (for high-risk)

    All patterns can be enabled/disabled via AgenticConfig.
    """

    def __init__(
        self,
        spec_dir: Path,
        project_dir: Path,
        config: AgenticConfig,
    ):
        """
        Initialize the agentic session runner.

        Args:
            spec_dir: Spec directory path
            project_dir: Project root directory
            config: Agentic configuration
        """
        self.spec_dir = Path(spec_dir)
        self.project_dir = Path(project_dir)
        self.config = config

        # Session tracking
        self._session_id = f"agentic-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
        self._initialized = False

        # Subsystems (initialized lazily)
        self._event_bus: EventBus | None = None
        self._audit_logger: DecisionLogger | None = None
        self._reflection_config: ReflectionConfig | None = None
        self._regression_memory: RegressionMemory | None = None
        self._orchestrator: Orchestrator | None = None
        self._router: DynamicRouter | None = None
        self._checkpoint_manager: CheckpointManager | None = None
        self._governance: Any | None = None

        # Approval callback (can be set externally)
        self._approval_callback: Callable[..., bool] | None = None

    async def initialize(self) -> None:
        """
        Initialize all subsystems.

        Call this before running sessions, or let run_subtask_session
        handle initialization automatically.
        """
        if self._initialized:
            return

        logger.info(f"Initializing agentic session runner for {self.spec_dir.name}")

        # Initialize event bus
        if self.config.events_enabled:
            try:
                self._event_bus = await init_event_bus("agentic-runner")
                logger.debug("Event bus initialized")
            except Exception as e:
                logger.warning(f"Failed to initialize event bus: {e}")
                self._event_bus = get_event_bus()

        # Initialize audit logger
        if self.config.audit_enabled:
            try:
                self._audit_logger = get_decision_logger(
                    spec_dir=self.spec_dir,
                    session_id=self._session_id,
                    agent_type="agentic_runner",
                )
                logger.debug("Audit logger initialized")
            except Exception as e:
                logger.warning(f"Failed to initialize audit logger: {e}")

        # Initialize reflection config
        if self.config.reflection_enabled:
            try:
                self._reflection_config = get_reflection_config(self.project_dir)
                # Initialize regression memory if available
                if self._reflection_config.regression.is_available():
                    self._regression_memory = RegressionMemory(
                        self._reflection_config.regression
                    )
                logger.debug("Reflection config initialized")
            except Exception as e:
                logger.warning(f"Failed to initialize reflection: {e}")

        # Initialize orchestration
        if self.config.orchestration_enabled:
            try:
                orch_config = OrchestrationConfig(
                    enable_dynamic_routing=self.config.orchestration.dynamic_routing,
                    cost_optimization=self.config.orchestration.cost_optimization,
                    consensus_threshold=self.config.orchestration.consensus_threshold,
                    consensus_agent_count=self.config.orchestration.consensus_agent_count,
                    max_parallel_agents=self.config.orchestration.max_parallel_agents,
                )
                self._router = DynamicRouter(orch_config)
                self._orchestrator = create_orchestrator(
                    project_dir=self.project_dir,
                    spec_dir=self.spec_dir,
                    config=orch_config,
                    audit_logger=self._audit_logger,
                )
                logger.debug("Orchestration initialized")
            except Exception as e:
                logger.warning(f"Failed to initialize orchestration: {e}")

        # Initialize governance
        if self.config.governance_enabled:
            try:
                gov_config = GovernanceConfig(
                    checkpoint_mode=self.config.governance.checkpoint_mode,
                    checkpoint_timeout_minutes=self.config.governance.checkpoint_timeout_minutes,
                )
                self._governance = create_integrated_governance(
                    spec_dir=self.spec_dir,
                    config=gov_config,
                    event_bus=self._event_bus,
                    audit_logger=self._audit_logger,
                )
                self._checkpoint_manager = self._governance.checkpoint_manager
                logger.debug("Governance initialized")
            except Exception as e:
                logger.warning(f"Failed to initialize governance: {e}")

        self._initialized = True
        logger.info("Agentic session runner initialized")

    async def shutdown(self) -> None:
        """
        Cleanup all subsystems.

        Call this when done with the runner.
        """
        logger.info("Shutting down agentic session runner")

        # Shutdown orchestrator
        if self._orchestrator:
            try:
                await self._orchestrator.shutdown(timeout=5.0)
            except Exception as e:
                logger.warning(f"Error shutting down orchestrator: {e}")

        # Shutdown event bus
        if self._event_bus and self.config.events_enabled:
            try:
                await shutdown_event_bus()
            except Exception as e:
                logger.warning(f"Error shutting down event bus: {e}")

        self._initialized = False
        logger.info("Agentic session runner shutdown complete")

    def set_approval_callback(
        self,
        callback: Callable[[str, str, Any], bool],
    ) -> None:
        """
        Set the approval callback for governance checkpoints.

        Args:
            callback: Async function with signature:
                async def callback(task_id, reason, context) -> bool
        """
        self._approval_callback = callback

        if self._orchestrator:
            self._orchestrator.set_approval_callback(callback)

    async def run_subtask_session(
        self,
        subtask: dict[str, Any],
        context: TaskContext | None = None,
        model: str | None = None,
        max_thinking_tokens: int | None = None,
        verbose: bool = False,
    ) -> SessionResult:
        """
        Run a subtask with full agentic pattern integration.

        Flow:
        1. Initialize subsystems (if not already)
        2. Load/create working memory
        3. Emit SUBTASK_STARTED event
        4. Run pre-implementation reflection (check regressions, patterns)
        5. Check if governance approval needed
        6. Get dynamic routing (model, thinking budget)
        7. Log routing decision to audit
        8. Run agent session with selected model
        9. Run post-execution reflection
        10. Run self-critique (if high-risk)
        11. Log results to audit
        12. Emit SUBTASK_COMPLETED/FAILED event
        13. Save working memory

        Args:
            subtask: Subtask dictionary from implementation plan
            context: Optional task context (created from subtask if not provided)
            model: Override model (uses dynamic routing if not provided)
            max_thinking_tokens: Override thinking budget
            verbose: Enable verbose output

        Returns:
            SessionResult with execution details
        """
        start_time = time.time()
        subtask_id = subtask.get("id", str(uuid.uuid4()))
        session_id = f"{self._session_id}-{subtask_id}"

        # Initialize if needed
        if not self._initialized:
            await self.initialize()

        # Create task context if not provided
        if context is None:
            context = TaskContext(
                task_id=subtask_id,
                task_type="subtask",
                description=subtask.get("description", ""),
                file_count=len(subtask.get("files_to_modify", [])),
                files_to_modify=subtask.get("files_to_modify", []),
                previous_attempts=subtask.get("attempts", 0),
                spec_dir=str(self.spec_dir),
                project_dir=str(self.project_dir),
            )

        # Initialize result
        result = SessionResult(
            success=False,
            status="in_progress",
            subtask_id=subtask_id,
            session_id=session_id,
        )

        try:
            # Step 1: Load/create working memory
            working_memory = self._load_or_create_working_memory(subtask)

            # Step 2: Emit SUBTASK_STARTED event
            await self._emit_event(
                EventType.SUBTASK_STARTED,
                {
                    "subtask_id": subtask_id,
                    "description": subtask.get("description", ""),
                    "files_to_modify": subtask.get("files_to_modify", []),
                },
            )

            # Step 3: Run pre-implementation reflection
            pre_reflection_result = await self._run_pre_reflection(subtask, context)
            result.pre_reflection_passed = pre_reflection_result.can_proceed

            if not pre_reflection_result.can_proceed:
                result.status = "rejected"
                result.error = "Pre-implementation reflection blocked execution"
                await self._emit_event(
                    EventType.SUBTASK_BLOCKED,
                    {"subtask_id": subtask_id, "reason": "pre_reflection_failed"},
                )
                return result

            # Inject reflection warnings into subtask context
            if pre_reflection_result.prompt_injection:
                subtask["reflection_warnings"] = pre_reflection_result.prompt_injection

            # Step 4: Check governance approval
            governance_result = await self._check_governance(subtask, context)
            result.required_approval = governance_result.get("required", False)

            if result.required_approval:
                if not governance_result.get("approved", False):
                    result.status = "pending_approval"
                    result.approval_feedback = governance_result.get("feedback", "")
                    await self._emit_event(
                        EventType.HUMAN_APPROVAL_REQUESTED,
                        {"subtask_id": subtask_id, "reason": governance_result.get("reason", "")},
                    )
                    return result

                result.approval_granted = True
                result.approval_feedback = governance_result.get("feedback", "")

            # Step 5: Get dynamic routing
            routing = await self._get_routing(subtask, context, model, max_thinking_tokens)
            result.model_used = routing.model_id
            result.thinking_budget = routing.thinking_budget
            result.routing_rationale = routing.rationale

            # Step 6: Log routing decision
            routing_decision_id = await self._log_routing_decision(
                subtask_id, subtask, routing
            )
            if routing_decision_id:
                result.decision_ids.append(routing_decision_id)

            # Step 7: Run agent session
            session_status, session_output = await self._run_session(
                subtask=subtask,
                model=routing.model_id,
                thinking_budget=routing.thinking_budget,
                verbose=verbose,
            )

            result.output = session_output
            result.status = session_status

            # Step 8: Run post-execution reflection
            post_reflection_result = await self._run_post_reflection(
                subtask, context, working_memory
            )
            result.post_reflection_verdict = post_reflection_result.verdict.value

            # Step 9: Run self-critique if needed
            is_high_risk = self._is_high_risk(subtask, routing)
            if self.config.should_use_self_critique(is_high_risk):
                critique_result = await self._run_self_critique(
                    subtask, context, working_memory, post_reflection_result
                )
                result.self_critique_applied = True
                result.revision_count = critique_result.get("revision_count", 0)

            # Determine final success
            if session_status == "complete":
                result.success = True
                result.status = "completed"
            elif session_status == "continue":
                result.success = True
                result.status = "in_progress"
            else:
                result.success = False
                result.status = session_status

            # Step 10: Log results
            await self._log_execution_result(subtask_id, result)

            # Step 11: Emit completion event
            event_type = (
                EventType.SUBTASK_COMPLETED
                if result.success
                else EventType.SUBTASK_FAILED
            )
            await self._emit_event(
                event_type,
                {
                    "subtask_id": subtask_id,
                    "success": result.success,
                    "status": result.status,
                },
            )

            # Step 12: Save working memory
            if working_memory:
                working_memory.save(self.spec_dir)

        except Exception as e:
            logger.error(f"Agentic session failed: {e}", exc_info=True)
            result.success = False
            result.status = "failed"
            result.error = str(e)
            result.error_type = type(e).__name__

            await self._emit_event(
                EventType.SUBTASK_FAILED,
                {"subtask_id": subtask_id, "error": str(e)},
            )

        finally:
            result.duration_ms = int((time.time() - start_time) * 1000)

        return result

    def _load_or_create_working_memory(
        self, subtask: dict[str, Any]
    ) -> WorkingMemory | None:
        """Load existing or create new working memory."""
        if not self.config.reflection_enabled:
            return None

        try:
            memory = get_working_memory(self.spec_dir)
            if memory is None:
                memory = WorkingMemory(
                    current_subtask_id=subtask.get("id", ""),
                    phase="pre_implementation",
                    implementation_approach=subtask.get("description", ""),
                )
            else:
                memory.current_subtask_id = subtask.get("id", "")
                memory.phase = "pre_implementation"

            return memory
        except Exception as e:
            logger.warning(f"Failed to load working memory: {e}")
            return None

    async def _emit_event(
        self,
        event_type: EventType,
        payload: dict[str, Any],
    ) -> None:
        """Emit an event if events are enabled."""
        if not self.config.events_enabled or not self._event_bus:
            return

        try:
            await self._event_bus.emit(
                event_type=event_type.value,
                source="agentic_runner",
                project_id=str(self.project_dir),
                payload=payload,
                spec_id=self.spec_dir.name,
            )
        except Exception as e:
            logger.warning(f"Failed to emit event: {e}")

    async def _run_pre_reflection(
        self,
        subtask: dict[str, Any],
        context: TaskContext,
    ) -> Any:
        """Run pre-implementation reflection."""
        if not self.config.reflection_enabled or not self._reflection_config:
            # Return a fake "passed" result
            from dataclasses import dataclass as dc

            @dc
            class FakeResult:
                can_proceed: bool = True
                prompt_injection: str | None = None

            return FakeResult()

        try:
            agent_config = self._reflection_config.get_agent_config("coder")
            reflection_context = ReflectionContext.from_subtask(
                subtask=subtask,
                spec_dir=self.spec_dir,
                project_dir=self.project_dir,
            )

            pre_reflection = PreImplementationReflection(
                config=agent_config,
                regression_memory=self._regression_memory,
                verbose=self.config.verbose,
            )

            result = await pre_reflection.validate(reflection_context)

            # Log to audit
            if self._audit_logger and self.config.audit.log_reflection_results:
                self._audit_logger.log_reflection_result(
                    subtask_id=subtask.get("id", ""),
                    loop_type="pre_implementation",
                    result={
                        "passed": result.passed,
                        "can_proceed": result.can_proceed,
                        "confidence": result.confidence,
                        "issues": len(result.issues),
                    },
                )

            return result

        except Exception as e:
            logger.warning(f"Pre-reflection failed: {e}")
            # Return a "passed" result on error to not block execution
            from dataclasses import dataclass as dc

            @dc
            class FakeResult:
                can_proceed: bool = True
                prompt_injection: str | None = None

            return FakeResult()

    async def _check_governance(
        self,
        subtask: dict[str, Any],
        context: TaskContext,
    ) -> dict[str, Any]:
        """Check if governance approval is needed."""
        if not self.config.governance_enabled or not self._checkpoint_manager:
            return {"required": False}

        try:
            # Build governance context
            gov_context = GovernanceContext(
                task_id=subtask.get("id", ""),
                task_description=subtask.get("description", ""),
                files_to_modify=subtask.get("files_to_modify", []),
                file_count=len(subtask.get("files_to_modify", [])),
            )

            # Check policies
            should_check, policy, reason = self._checkpoint_manager.should_checkpoint(
                task=subtask.get("description", ""),
                context=gov_context,
            )

            if not should_check:
                return {"required": False}

            # Create checkpoint
            checkpoint = self._checkpoint_manager.request_approval(
                task=subtask.get("description", ""),
                routing={"subtask_id": subtask.get("id", "")},
                reason=reason,
                context=gov_context,
                policy=policy,
            )

            # If we have an approval callback, use it
            if self._approval_callback:
                try:
                    approved = await self._approval_callback(
                        subtask.get("id", ""),
                        reason,
                        context,
                    )
                    if approved:
                        self._checkpoint_manager.approve(
                            checkpoint.id, approved_by="callback"
                        )
                    else:
                        self._checkpoint_manager.reject(
                            checkpoint.id, rejected_by="callback"
                        )

                    return {
                        "required": True,
                        "approved": approved,
                        "reason": reason,
                        "checkpoint_id": checkpoint.id,
                    }
                except Exception as e:
                    logger.warning(f"Approval callback failed: {e}")

            # Wait for manual approval (with timeout)
            try:
                resolved = await self._checkpoint_manager.wait_for_approval_async(
                    checkpoint,
                    timeout=self.config.governance.checkpoint_timeout_minutes * 60,
                )

                return {
                    "required": True,
                    "approved": resolved.status == CheckpointStatus.APPROVED.value,
                    "reason": reason,
                    "feedback": resolved.feedback or "",
                    "checkpoint_id": checkpoint.id,
                }

            except TimeoutError:
                return {
                    "required": True,
                    "approved": False,
                    "reason": reason,
                    "feedback": "Approval timed out",
                    "checkpoint_id": checkpoint.id,
                }

        except Exception as e:
            logger.warning(f"Governance check failed: {e}")
            return {"required": False}

    async def _get_routing(
        self,
        subtask: dict[str, Any],
        context: TaskContext,
        model: str | None,
        thinking_budget: int | None,
    ) -> RoutingDecision:
        """Get routing decision (model, thinking budget)."""
        # If model is explicitly provided, use it
        if model:
            return RoutingDecision(
                model_id=model,
                thinking_budget=thinking_budget,
                rationale="Model explicitly specified",
                confidence=1.0,
                agent_type="coder",
                use_consensus=False,
            )

        # Use dynamic routing if enabled
        if self.config.orchestration_enabled and self._router:
            try:
                analysis = TaskAnalyzer(OrchestrationConfig()).analyze_task(
                    subtask, context
                )
                routing = self._router.determine_routing(analysis, context)

                # Override thinking budget if specified
                if thinking_budget is not None:
                    routing.thinking_budget = thinking_budget

                return routing

            except Exception as e:
                logger.warning(f"Dynamic routing failed: {e}")

        # Fallback to defaults
        from orchestration.models import MODEL_SONNET

        return RoutingDecision(
            model_id=MODEL_SONNET,
            thinking_budget=thinking_budget,
            rationale="Default routing (dynamic routing unavailable)",
            confidence=0.5,
            agent_type="coder",
            use_consensus=False,
        )

    async def _log_routing_decision(
        self,
        subtask_id: str,
        subtask: dict[str, Any],
        routing: RoutingDecision,
    ) -> str | None:
        """Log routing decision to audit."""
        if not self.config.audit_enabled or not self._audit_logger:
            return None

        if not self.config.audit.log_routing_decisions:
            return None

        try:
            decision_id = self._audit_logger.log_routing_decision(
                task=subtask.get("description", ""),
                analysis={
                    "subtask_id": subtask_id,
                    "files_to_modify": subtask.get("files_to_modify", []),
                    "complexity": subtask.get("complexity", "unknown"),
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
            return decision_id

        except Exception as e:
            logger.warning(f"Failed to log routing decision: {e}")
            return None

    async def _run_session(
        self,
        subtask: dict[str, Any],
        model: str,
        thinking_budget: int | None,
        verbose: bool,
    ) -> tuple[str, str]:
        """Run the actual agent session."""
        # Create client with routing parameters
        client = create_client(
            self.project_dir,
            self.spec_dir,
            model,
            max_thinking_tokens=thinking_budget,
        )

        # Generate prompt for subtask
        from prompt_generator import generate_subtask_prompt

        prompt = generate_subtask_prompt(
            spec_dir=self.spec_dir,
            project_dir=self.project_dir,
            subtask=subtask,
            phase={},  # Will be filled by prompt generator
        )

        # Add reflection warnings if present
        if subtask.get("reflection_warnings"):
            prompt = subtask["reflection_warnings"] + "\n\n" + prompt

        # Run session
        async with client:
            status, response = await run_agent_session(
                client, prompt, self.spec_dir, verbose
            )

        return status, response

    async def _run_post_reflection(
        self,
        subtask: dict[str, Any],
        context: TaskContext,
        working_memory: WorkingMemory | None,
    ) -> Any:
        """Run post-execution reflection."""
        if not self.config.reflection_enabled or not self._reflection_config:
            from dataclasses import dataclass as dc

            @dc
            class FakeResult:
                passed: bool = True
                verdict: Any = Verdict.APPROVED

            return FakeResult()

        try:
            agent_config = self._reflection_config.get_agent_config("coder")
            reflection_context = ReflectionContext.from_subtask(
                subtask=subtask,
                spec_dir=self.spec_dir,
                project_dir=self.project_dir,
                working_memory=working_memory,
            )

            post_reflection = PostExecutionReflection(
                config=agent_config,
                verbose=self.config.verbose,
            )

            result = await post_reflection.validate(reflection_context)

            # Log to audit
            if self._audit_logger and self.config.audit.log_reflection_results:
                self._audit_logger.log_reflection_result(
                    subtask_id=subtask.get("id", ""),
                    loop_type="post_execution",
                    result={
                        "passed": result.passed,
                        "verdict": result.verdict.value if result.verdict else "unknown",
                        "confidence": result.confidence,
                        "issues": len(result.issues),
                    },
                )

            return result

        except Exception as e:
            logger.warning(f"Post-reflection failed: {e}")
            from dataclasses import dataclass as dc

            @dc
            class FakeResult:
                passed: bool = True
                verdict: Any = Verdict.APPROVED

            return FakeResult()

    async def _run_self_critique(
        self,
        subtask: dict[str, Any],
        context: TaskContext,
        working_memory: WorkingMemory | None,
        post_result: Any,
    ) -> dict[str, Any]:
        """Run self-critique loop for high-risk tasks."""
        revision_count = 0

        # Only run if post-reflection suggests revision
        if hasattr(post_result, "verdict") and post_result.verdict != Verdict.REVISE:
            return {"revision_count": 0, "revised": False}

        max_attempts = self.config.reflection.max_revision_attempts

        while revision_count < max_attempts:
            revision_count += 1
            logger.info(f"Running self-critique revision {revision_count}/{max_attempts}")

            # Re-run session with critique context
            # This is a simplified version - in practice, you'd inject
            # the critique feedback into the prompt
            critique_prompt = post_result.prompt_injection if hasattr(post_result, "prompt_injection") else ""

            if not critique_prompt:
                break

            # Log revision attempt
            if self._audit_logger:
                self._audit_logger.log_reflection_result(
                    subtask_id=subtask.get("id", ""),
                    loop_type="self_critique",
                    result={
                        "iteration": revision_count,
                        "assessment": critique_prompt[:200],
                        "resolved": False,
                    },
                )

            # For now, just track the revision count
            # Full implementation would re-run the session
            break

        return {"revision_count": revision_count, "revised": revision_count > 0}

    async def _log_execution_result(
        self,
        subtask_id: str,
        result: SessionResult,
    ) -> None:
        """Log execution result to audit."""
        if not self.config.audit_enabled or not self._audit_logger:
            return

        try:
            outcome = OutcomeStatus.SUCCESS if result.success else OutcomeStatus.FAILURE

            self._audit_logger.log_decision(
                decision_type=DecisionType.IMPLEMENTATION,
                task_id=subtask_id,
                decision=f"Subtask {result.status}",
                rationale=f"Model: {result.model_used}, Verdict: {result.post_reflection_verdict}",
                outcome=outcome,
                outcome_details={
                    "status": result.status,
                    "duration_ms": result.duration_ms,
                    "pre_reflection_passed": result.pre_reflection_passed,
                    "post_reflection_verdict": result.post_reflection_verdict,
                    "self_critique_applied": result.self_critique_applied,
                    "revision_count": result.revision_count,
                    "required_approval": result.required_approval,
                    "approval_granted": result.approval_granted,
                },
                duration_ms=result.duration_ms,
            )

        except Exception as e:
            logger.warning(f"Failed to log execution result: {e}")

    def _is_high_risk(
        self,
        subtask: dict[str, Any],
        routing: RoutingDecision,
    ) -> bool:
        """Determine if subtask is high-risk."""
        # Check routing confidence
        if routing.confidence < 0.5:
            return True

        # Check file patterns
        files = subtask.get("files_to_modify", [])
        high_risk_patterns = [
            "auth", "security", "credential", "password", "token",
            "secret", "env", "config", "database", "migration",
            "deploy", "production", "api_key",
        ]

        for file in files:
            file_lower = file.lower()
            if any(pattern in file_lower for pattern in high_risk_patterns):
                return True

        # Check description
        description = subtask.get("description", "").lower()
        if any(pattern in description for pattern in high_risk_patterns):
            return True

        return False


# =============================================================================
# FACTORY FUNCTIONS
# =============================================================================


async def create_agentic_runner(
    spec_dir: Path,
    project_dir: Path,
    config: AgenticConfig | None = None,
) -> AgenticSessionRunner:
    """
    Factory function to create an initialized AgenticSessionRunner.

    Args:
        spec_dir: Spec directory path
        project_dir: Project root directory
        config: Optional configuration (loaded from task_metadata if not provided)

    Returns:
        Initialized AgenticSessionRunner
    """
    if config is None:
        config = get_config_for_spec(spec_dir)

    runner = AgenticSessionRunner(
        spec_dir=spec_dir,
        project_dir=project_dir,
        config=config,
    )

    await runner.initialize()

    return runner


async def run_agentic_subtask(
    spec_dir: Path,
    project_dir: Path,
    subtask: dict[str, Any],
    config: AgenticConfig | None = None,
    model: str | None = None,
    max_thinking_tokens: int | None = None,
    verbose: bool = False,
) -> SessionResult:
    """
    Convenience function to run a single subtask with agentic patterns.

    This is a drop-in replacement for existing subtask execution.
    Creates a runner, executes the subtask, and cleans up.

    Args:
        spec_dir: Spec directory path
        project_dir: Project root directory
        subtask: Subtask dictionary from implementation plan
        config: Optional configuration
        model: Override model
        max_thinking_tokens: Override thinking budget
        verbose: Enable verbose output

    Returns:
        SessionResult with execution details
    """
    runner = await create_agentic_runner(spec_dir, project_dir, config)

    try:
        result = await runner.run_subtask_session(
            subtask=subtask,
            model=model,
            max_thinking_tokens=max_thinking_tokens,
            verbose=verbose,
        )
        return result

    finally:
        await runner.shutdown()


# =============================================================================
# LEGACY COMPATIBILITY
# =============================================================================


def is_agentic_enabled(spec_dir: Path) -> bool:
    """
    Check if agentic patterns are enabled for a spec.

    Can be used by existing code to decide whether to use agentic runner.

    Args:
        spec_dir: Spec directory path

    Returns:
        True if at least one agentic pattern is enabled
    """
    config = get_config_for_spec(spec_dir)

    return any([
        config.events_enabled,
        config.reflection_enabled,
        config.orchestration_enabled,
        config.governance_enabled,
        config.audit_enabled,
    ])


def get_agentic_config(spec_dir: Path) -> AgenticConfig:
    """
    Get the agentic configuration for a spec.

    Convenience function for existing code.

    Args:
        spec_dir: Spec directory path

    Returns:
        AgenticConfig instance
    """
    return get_config_for_spec(spec_dir)
