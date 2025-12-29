"""
DecisionLogger for comprehensive decision logging.

Provides a high-level API for logging decisions, tool usage, consensus outcomes,
approvals, and reflection results with automatic rationale extraction.
"""

from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from .models import (
    ApprovalRecord,
    ConsensusResult,
    DecisionRecord,
    DecisionType,
    OutcomeStatus,
    ReflectionResult,
    ToolCall,
    ToolUsageRecord,
)
from .rationale_capture import (
    analyze_tool_pattern,
    classify_response,
    extract_consensus_info,
    extract_rationale_from_response,
    summarize_tool_sequence,
)
from .storage import AuditStore


class DecisionLogger:
    """
    High-level logger for decision auditing.

    Provides methods for logging various types of decisions with
    automatic rationale extraction and dual-write to local + Supabase.

    Usage:
        logger = DecisionLogger(spec_dir, session_id)

        # Log a routing decision
        decision_id = logger.log_routing_decision(
            task="Implement login",
            analysis={"complexity": "standard"},
            routing={"agent": "coder", "priority": "high"},
            rationale="Standard complexity task suitable for coder agent",
        )

        # Log tool usage
        logger.log_tool_usage(
            decision_id=decision_id,
            tool_name="Read",
            input={"path": "/src/auth.py"},
            output="<file contents>",
            success=True,
            duration_ms=150,
        )
    """

    def __init__(
        self,
        spec_dir: Path,
        session_id: str,
        project_id: str | None = None,
        model_used: str = "",
        agent_type: str = "",
    ):
        """
        Initialize the decision logger.

        Args:
            spec_dir: Spec directory for storage
            session_id: Current session ID
            project_id: Optional Supabase project ID
            model_used: Default model identifier
            agent_type: Default agent type
        """
        self.spec_dir = Path(spec_dir)
        self.session_id = session_id
        self.model_used = model_used
        self.agent_type = agent_type

        self._store = AuditStore(spec_dir, session_id, project_id)

        # Track active decisions for linking
        self._active_decisions: dict[str, DecisionRecord] = {}
        self._current_decision_id: str | None = None

        # Timing for duration tracking
        self._decision_start_times: dict[str, float] = {}

    @property
    def store(self) -> AuditStore:
        """Get the underlying audit store."""
        return self._store

    def _timestamp(self) -> str:
        """Get current timestamp in ISO format."""
        return datetime.now(timezone.utc).isoformat()

    def _generate_id(self) -> str:
        """Generate a unique decision ID."""
        return str(uuid.uuid4())

    # =========================================================================
    # DECISION LOGGING
    # =========================================================================

    def start_decision(
        self,
        decision_type: DecisionType | str,
        task_id: str,
        input_data: dict[str, Any] | None = None,
        context: dict[str, Any] | None = None,
        parent_decision_id: str | None = None,
        tags: list[str] | None = None,
    ) -> str:
        """
        Start tracking a new decision.

        Call this before making a decision, then call end_decision() when done.

        Args:
            decision_type: Type of decision being made
            task_id: ID of the task this decision relates to
            input_data: Input data for the decision
            context: Additional context
            parent_decision_id: ID of parent decision (for causality)
            tags: Optional tags for categorization

        Returns:
            Decision ID for tracking
        """
        decision_id = self._generate_id()

        if isinstance(decision_type, DecisionType):
            decision_type = decision_type.value

        record = DecisionRecord(
            id=decision_id,
            timestamp=self._timestamp(),
            decision_type=decision_type,
            task_id=task_id,
            session_id=self.session_id,
            parent_decision_id=parent_decision_id or self._current_decision_id,
            input_data=input_data or {},
            context=context or {},
            model_used=self.model_used,
            agent_type=self.agent_type,
            tags=tags or [],
        )

        self._active_decisions[decision_id] = record
        self._decision_start_times[decision_id] = time.time()
        self._current_decision_id = decision_id

        return decision_id

    def end_decision(
        self,
        decision_id: str,
        decision: str,
        rationale: str | None = None,
        confidence: float = 0.5,
        outcome: OutcomeStatus | str = OutcomeStatus.SUCCESS,
        outcome_details: dict[str, Any] | None = None,
        response_text: str | None = None,
    ) -> DecisionRecord:
        """
        Complete and log a decision.

        Args:
            decision_id: The decision ID from start_decision()
            decision: The decision made
            rationale: Explicit rationale (if not provided, extracted from response)
            confidence: Confidence level (0.0-1.0)
            outcome: Outcome status
            outcome_details: Additional outcome details
            response_text: Agent response text for rationale extraction

        Returns:
            The completed decision record
        """
        if decision_id not in self._active_decisions:
            raise ValueError(f"Decision {decision_id} not found in active decisions")

        record = self._active_decisions.pop(decision_id)

        # Calculate duration
        start_time = self._decision_start_times.pop(decision_id, time.time())
        record.duration_ms = int((time.time() - start_time) * 1000)

        # Set decision and outcome
        record.decision = decision
        record.outcome = outcome.value if isinstance(outcome, OutcomeStatus) else outcome
        record.outcome_details = outcome_details or {}
        record.confidence = confidence

        # Extract or use provided rationale
        if rationale:
            record.rationale = rationale
        elif response_text:
            extracted = extract_rationale_from_response(response_text)
            record.rationale = extracted.get("rationale", "")
            if not record.confidence:
                record.confidence = extracted.get("confidence", 0.5)

        # Write to storage
        self._store.write_decision(record)

        # Update current decision if this was the active one
        if self._current_decision_id == decision_id:
            self._current_decision_id = record.parent_decision_id

        return record

    def log_decision(
        self,
        decision_type: DecisionType | str,
        task_id: str,
        decision: str,
        rationale: str = "",
        confidence: float = 0.5,
        input_data: dict[str, Any] | None = None,
        context: dict[str, Any] | None = None,
        outcome: OutcomeStatus | str = OutcomeStatus.SUCCESS,
        outcome_details: dict[str, Any] | None = None,
        tool_calls: list[dict[str, Any]] | None = None,
        parent_decision_id: str | None = None,
        tags: list[str] | None = None,
        duration_ms: int = 0,
    ) -> DecisionRecord:
        """
        Log a complete decision in one call.

        Convenience method when you don't need the start/end pattern.

        Args:
            decision_type: Type of decision
            task_id: Task ID
            decision: The decision made
            rationale: Why the decision was made
            confidence: Confidence level (0.0-1.0)
            input_data: Input data
            context: Additional context
            outcome: Outcome status
            outcome_details: Outcome details
            tool_calls: List of tool calls made
            parent_decision_id: Parent decision ID
            tags: Tags for categorization
            duration_ms: Duration in milliseconds

        Returns:
            The created decision record
        """
        if isinstance(decision_type, DecisionType):
            decision_type = decision_type.value

        if isinstance(outcome, OutcomeStatus):
            outcome = outcome.value

        record = DecisionRecord(
            id=self._generate_id(),
            timestamp=self._timestamp(),
            decision_type=decision_type,
            task_id=task_id,
            session_id=self.session_id,
            parent_decision_id=parent_decision_id or self._current_decision_id,
            input_data=input_data or {},
            context=context or {},
            decision=decision,
            rationale=rationale,
            confidence=confidence,
            model_used=self.model_used,
            agent_type=self.agent_type,
            tool_calls=tool_calls or [],
            outcome=outcome,
            outcome_details=outcome_details or {},
            duration_ms=duration_ms,
            tags=tags or [],
        )

        self._store.write_decision(record)

        return record

    # =========================================================================
    # SPECIALIZED DECISION LOGGING
    # =========================================================================

    def log_routing_decision(
        self,
        task: str,
        analysis: dict[str, Any],
        routing: dict[str, Any],
        rationale: str,
        confidence: float = 0.7,
        parent_decision_id: str | None = None,
    ) -> str:
        """
        Log a task routing decision.

        Args:
            task: Task description
            analysis: Task analysis results
            routing: Routing decision details (agent, priority, etc.)
            rationale: Reasoning for the routing decision
            confidence: Confidence in the routing
            parent_decision_id: Parent decision for causality chain

        Returns:
            Decision ID
        """
        record = self.log_decision(
            decision_type=DecisionType.ROUTING,
            task_id=analysis.get("task_id", task[:50]),
            decision=f"Route to {routing.get('agent', 'unknown')}",
            rationale=rationale,
            confidence=confidence,
            input_data={"task": task, "analysis": analysis},
            context=routing,
            outcome=OutcomeStatus.SUCCESS,
            parent_decision_id=parent_decision_id,
            tags=["routing", routing.get("agent", "unknown")],
        )

        return record.id

    def log_consensus(
        self,
        task: str,
        individual_results: list[dict[str, Any]],
        consensus: dict[str, Any],
        parent_decision_id: str | None = None,
    ) -> str:
        """
        Log a multi-agent consensus outcome.

        Args:
            task: Task that required consensus
            individual_results: Results from each participant
            consensus: The final consensus decision
            parent_decision_id: Parent decision for causality chain

        Returns:
            Decision ID
        """
        # Extract consensus info
        consensus_info = extract_consensus_info(
            individual_results,
            consensus.get("decision", ""),
        )

        # Create consensus result
        consensus_result = ConsensusResult(
            participants=[r.get("agent_id", "") for r in individual_results],
            individual_results=individual_results,
            consensus_decision=consensus.get("decision", ""),
            consensus_rationale=consensus.get("rationale", ""),
            agreement_level=consensus_info["agreement_level"],
            dissenting_views=consensus_info["dissenting_views"],
        )

        record = self.log_decision(
            decision_type=DecisionType.CONSENSUS,
            task_id=task[:50],
            decision=consensus.get("decision", ""),
            rationale=consensus.get("rationale", ""),
            confidence=consensus_info["confidence"],
            input_data={"task": task},
            context={
                "individual_results": individual_results,
                "agreement_level": consensus_info["agreement_level"],
                "common_themes": consensus_info["common_themes"],
            },
            outcome=OutcomeStatus.SUCCESS,
            outcome_details=consensus_result.to_dict(),
            parent_decision_id=parent_decision_id,
            tags=["consensus"],
        )

        return record.id

    def log_approval(
        self,
        checkpoint: str,
        approved: bool,
        approved_by: str,
        feedback: str = "",
        conditions: list[str] | None = None,
        task_id: str = "",
        parent_decision_id: str | None = None,
    ) -> str:
        """
        Log an approval decision.

        Args:
            checkpoint: The checkpoint being approved
            approved: Whether it was approved
            approved_by: Who/what approved ("human" or agent ID)
            feedback: Feedback or comments
            conditions: Conditional requirements if any
            task_id: Related task ID
            parent_decision_id: Parent decision for causality chain

        Returns:
            Decision ID
        """
        approval = ApprovalRecord(
            checkpoint=checkpoint,
            approved=approved,
            approved_by=approved_by,
            feedback=feedback,
            conditions=conditions or [],
        )

        outcome = OutcomeStatus.SUCCESS if approved else OutcomeStatus.FAILURE

        record = self.log_decision(
            decision_type=DecisionType.APPROVAL,
            task_id=task_id or checkpoint,
            decision="Approved" if approved else "Rejected",
            rationale=feedback,
            confidence=1.0 if approved_by == "human" else 0.8,
            input_data={"checkpoint": checkpoint},
            context={"approved_by": approved_by, "conditions": conditions or []},
            outcome=outcome,
            outcome_details=approval.to_dict(),
            parent_decision_id=parent_decision_id,
            tags=["approval", "approved" if approved else "rejected"],
        )

        approval.decision_id = record.id

        return record.id

    def log_reflection_result(
        self,
        subtask_id: str,
        loop_type: str,
        result: dict[str, Any],
        parent_decision_id: str | None = None,
    ) -> str:
        """
        Log a reflection/self-critique result.

        Args:
            subtask_id: ID of the subtask being reflected on
            loop_type: Type of loop ("qa_loop", "self_critique", "error_recovery")
            result: The reflection result
            parent_decision_id: Parent decision for causality chain

        Returns:
            Decision ID
        """
        reflection = ReflectionResult(
            subtask_id=subtask_id,
            loop_type=loop_type,
            iteration=result.get("iteration", 1),
            assessment=result.get("assessment", ""),
            corrections=result.get("corrections", []),
            improvement_score=result.get("improvement_score", 0.0),
            resolved=result.get("resolved", False),
        )

        outcome = OutcomeStatus.SUCCESS if reflection.resolved else OutcomeStatus.PARTIAL

        record = self.log_decision(
            decision_type=DecisionType.REFLECTION,
            task_id=subtask_id,
            decision=f"Reflection: {loop_type}",
            rationale=reflection.assessment,
            confidence=reflection.improvement_score,
            input_data={"subtask_id": subtask_id, "loop_type": loop_type},
            context=result,
            outcome=outcome,
            outcome_details=reflection.to_dict(),
            parent_decision_id=parent_decision_id,
            tags=["reflection", loop_type],
        )

        reflection.decision_id = record.id

        return record.id

    def log_escalation(
        self,
        task_id: str,
        reason: str,
        escalate_to: str,
        context: dict[str, Any] | None = None,
        parent_decision_id: str | None = None,
    ) -> str:
        """
        Log an escalation decision.

        Args:
            task_id: Task being escalated
            reason: Reason for escalation
            escalate_to: Who/what to escalate to
            context: Additional context
            parent_decision_id: Parent decision for causality chain

        Returns:
            Decision ID
        """
        record = self.log_decision(
            decision_type=DecisionType.ESCALATION,
            task_id=task_id,
            decision=f"Escalate to {escalate_to}",
            rationale=reason,
            confidence=0.8,
            input_data={"task_id": task_id, "reason": reason},
            context=context or {},
            outcome=OutcomeStatus.PENDING,
            parent_decision_id=parent_decision_id,
            tags=["escalation", escalate_to],
        )

        return record.id

    # =========================================================================
    # TOOL USAGE LOGGING
    # =========================================================================

    def log_tool_usage(
        self,
        decision_id: str,
        tool_name: str,
        tool_input: dict[str, Any],
        tool_output: str,
        success: bool,
        duration_ms: int,
        error_message: str | None = None,
        phase: str = "",
        subtask_id: str | None = None,
    ) -> ToolUsageRecord:
        """
        Log a tool usage within a decision.

        Args:
            decision_id: The decision this tool usage is part of
            tool_name: Name of the tool
            tool_input: Input to the tool
            tool_output: Output from the tool
            success: Whether the tool succeeded
            duration_ms: Duration in milliseconds
            error_message: Error message if failed
            phase: Current phase (planning, coding, validation)
            subtask_id: Current subtask ID if applicable

        Returns:
            The created tool usage record
        """
        record = ToolUsageRecord(
            decision_id=decision_id,
            tool_name=tool_name,
            tool_input=tool_input,
            tool_output_preview=ToolUsageRecord.truncate_output(tool_output),
            tool_output_full=tool_output if len(tool_output) <= 10000 else None,
            success=success,
            error_message=error_message,
            duration_ms=duration_ms,
            timestamp=self._timestamp(),
            phase=phase,
            subtask_id=subtask_id,
        )

        self._store.write_tool_usage(record)

        # Also update the active decision if it exists
        if decision_id in self._active_decisions:
            tool_call = ToolCall(
                name=tool_name,
                input=tool_input,
                output_preview=record.tool_output_preview,
                success=success,
                duration_ms=duration_ms,
                timestamp=record.timestamp,
                error=error_message,
            )
            self._active_decisions[decision_id].add_tool_call(tool_call)

        return record

    # =========================================================================
    # QUERY AND REPORTING
    # =========================================================================

    def get_decision(self, decision_id: str) -> DecisionRecord | None:
        """Get a specific decision by ID."""
        decisions = self._store.query_decisions()
        for d in decisions:
            if d.id == decision_id:
                return d
        return None

    def get_decision_chain(self, decision_id: str) -> list[DecisionRecord]:
        """Get the full causality chain for a decision."""
        return self._store.get_decision_chain(decision_id)

    def get_tool_usage(
        self,
        decision_id: str | None = None,
    ) -> list[ToolUsageRecord]:
        """Get tool usage records."""
        return self._store.get_tool_usage(decision_id)

    def get_session_summary(self) -> dict[str, Any]:
        """Get a summary of the current session."""
        decisions = self._store.query_decisions()
        tools = self._store.get_tool_usage()

        # Summarize tool sequence
        tool_dicts = [t.to_dict() for t in tools]
        tool_summary = summarize_tool_sequence(tool_dicts)
        tool_pattern = analyze_tool_pattern(tool_dicts)

        # Get stats
        stats = self._store.get_session_stats()

        return {
            "session_id": self.session_id,
            "decisions": len(decisions),
            "tool_calls": len(tools),
            "tool_summary": tool_summary,
            "tool_pattern": tool_pattern,
            "stats": stats,
        }

    def subscribe(self, callback: Callable[[DecisionRecord], None]) -> None:
        """Subscribe to decision events."""
        self._store.subscribe(callback)

    def unsubscribe(self, callback: Callable[[DecisionRecord], None]) -> None:
        """Unsubscribe from decision events."""
        self._store.unsubscribe(callback)


# =============================================================================
# FACTORY FUNCTION
# =============================================================================


def get_decision_logger(
    spec_dir: Path,
    session_id: str | None = None,
    project_id: str | None = None,
    model_used: str = "",
    agent_type: str = "",
) -> DecisionLogger:
    """
    Get or create a decision logger for a spec.

    Args:
        spec_dir: Spec directory
        session_id: Session ID (auto-generated if not provided)
        project_id: Optional Supabase project ID
        model_used: Model identifier
        agent_type: Agent type

    Returns:
        DecisionLogger instance
    """
    if not session_id:
        session_id = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")

    return DecisionLogger(
        spec_dir=spec_dir,
        session_id=session_id,
        project_id=project_id,
        model_used=model_used,
        agent_type=agent_type,
    )
