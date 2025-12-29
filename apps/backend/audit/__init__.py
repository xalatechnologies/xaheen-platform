"""
Audit Module
============

Comprehensive decision logging and audit trail for the XAHEEN framework.

This module provides:
- Decision logging with causality tracking
- Tool usage recording
- Rationale extraction from agent responses
- Dual-write storage (local JSONL + Supabase)
- Report generation in multiple formats

Key Features:
- Type-safe dataclasses for all records
- Automatic rationale extraction from agent responses
- Causality chain reconstruction
- Session and task-level reporting
- Async support for Supabase sync

Usage:
    from audit import DecisionLogger, DecisionType, OutcomeStatus

    # Create logger
    logger = DecisionLogger(spec_dir, session_id="my-session")

    # Log a routing decision
    decision_id = logger.log_routing_decision(
        task="Implement user authentication",
        analysis={"complexity": "standard", "risk": "low"},
        routing={"agent": "coder", "priority": "high"},
        rationale="Standard task suitable for coder agent",
    )

    # Log tool usage within the decision
    logger.log_tool_usage(
        decision_id=decision_id,
        tool_name="Read",
        tool_input={"path": "/src/auth.py"},
        tool_output="<file contents>",
        success=True,
        duration_ms=150,
    )

    # Generate a session report
    from audit import generate_session_report
    report = generate_session_report(logger.store)

Storage:
    - Local: JSONL files at {spec_dir}/audit/decisions_{session_id}.jsonl
    - Remote: Supabase event_log table (if SUPABASE_SYNC_ENABLED=true)

Environment Variables:
    - SUPABASE_SYNC_ENABLED: Enable Supabase sync (default: true)
    - SUPABASE_URL: Supabase project URL
    - SUPABASE_ANON_KEY: Supabase anonymous key
"""

# Models
from .models import (
    ApprovalRecord,
    AuditQuery,
    ConsensusResult,
    DecisionRecord,
    DecisionType,
    OutcomeStatus,
    ReflectionResult,
    ToolCall,
    ToolUsageRecord,
)

# Decision Logger
from .decision_log import (
    DecisionLogger,
    get_decision_logger,
)

# Storage
from .storage import (
    AuditStore,
    LocalAuditStorage,
    SupabaseAuditStorage,
    is_supabase_enabled,
)

# Rationale Capture
from .rationale_capture import (
    analyze_tool_pattern,
    classify_response,
    extract_consensus_info,
    extract_rationale_from_response,
    summarize_tool_sequence,
)

# Report Generation
from .report import (
    export_session_report,
    export_task_report,
    generate_decision_chain_report,
    generate_session_report,
    generate_task_report,
)

__all__ = [
    # Models
    "DecisionRecord",
    "ToolUsageRecord",
    "ToolCall",
    "ConsensusResult",
    "ApprovalRecord",
    "ReflectionResult",
    "AuditQuery",
    "DecisionType",
    "OutcomeStatus",
    # Decision Logger
    "DecisionLogger",
    "get_decision_logger",
    # Storage
    "AuditStore",
    "LocalAuditStorage",
    "SupabaseAuditStorage",
    "is_supabase_enabled",
    # Rationale Capture
    "extract_rationale_from_response",
    "summarize_tool_sequence",
    "analyze_tool_pattern",
    "classify_response",
    "extract_consensus_info",
    # Report Generation
    "generate_session_report",
    "generate_task_report",
    "generate_decision_chain_report",
    "export_session_report",
    "export_task_report",
]
