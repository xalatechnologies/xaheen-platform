"""
Governance Module
=================

Human-in-the-loop checkpoints and escalation for autonomous coding.

This module provides:
- Checkpoint management for human approval gates
- Escalation handling with multiple severity levels
- Policy-based governance rules
- Approval workflow for UI integration

Usage:
    from governance import (
        GovernanceConfig,
        CheckpointManager,
        EscalationHandler,
        ApprovalWorkflow,
    )

    # Create governance components
    config = GovernanceConfig(checkpoint_mode="auto")
    checkpoint_mgr = CheckpointManager(spec_dir, config)
    escalation = EscalationHandler(spec_dir, config)
    workflow = ApprovalWorkflow(spec_dir, config, checkpoint_mgr, escalation)

    # Check if checkpoint needed
    should_check, policy, reason = checkpoint_mgr.should_checkpoint(
        task="Deploy to production",
        context=GovernanceContext(production_impact=True),
    )

    if should_check:
        # Request approval
        checkpoint = checkpoint_mgr.request_approval(
            task="Deploy to production",
            routing={"agent": "coder"},
            reason=reason,
            policy=policy,
        )

        # Wait for approval (blocking)
        resolved = checkpoint_mgr.wait_for_approval(checkpoint)

        if resolved.status == "approved":
            # Proceed with task
            pass
        else:
            # Handle rejection
            pass

Async usage:
    # Non-blocking approval
    approved, feedback = await workflow.request_and_wait_async(
        task="Deploy to production",
        reason="Production deployment requires approval",
        urgency=Urgency.HIGH,
    )
"""

# Models
from .models import (
    ApprovalRequest,
    ApprovalResponse,
    Checkpoint,
    CheckpointStatus,
    CheckpointType,
    Escalation,
    EscalationConfig,
    EscalationLevel,
    GovernanceAction,
    GovernanceContext,
    Urgency,
)

# Configuration
from .config import (
    CheckpointTriggerConfig,
    DEFAULT_CONFIG,
    DISABLED_CONFIG,
    EscalationPolicyConfig,
    GovernanceConfig,
    NotificationConfig,
    RELAXED_CONFIG,
    STRICT_CONFIG,
    get_config_for_environment,
)

# Policies
from .policies import (
    DangerousCommandPolicy,
    ExternalAPIPolicy,
    GovernancePolicy,
    LowConfidencePolicy,
    PolicyRegistry,
    ProductionChangePolicy,
    SecurityImplicationPolicy,
    SecurityRiskPolicy,
    SensitiveFilePolicy,
    create_default_registry,
)

# Checkpoint Management
from .checkpoints import (
    CheckpointManager,
    DefaultNotifier,
    Notifier,
)

# Escalation Handling
from .escalation import (
    EscalationHandler,
    LogNotificationSender,
    NotificationSender,
    WebhookNotificationSender,
)

# Approval Workflow
from .approval_workflow import ApprovalWorkflow

# Integration
from .integration import (
    GovernanceAuditLogger,
    GovernanceEventEmitter,
    IntegratedGovernance,
    create_integrated_governance,
)


__all__ = [
    # Models
    "ApprovalRequest",
    "ApprovalResponse",
    "Checkpoint",
    "CheckpointStatus",
    "CheckpointType",
    "Escalation",
    "EscalationConfig",
    "EscalationLevel",
    "GovernanceAction",
    "GovernanceContext",
    "Urgency",
    # Configuration
    "CheckpointTriggerConfig",
    "DEFAULT_CONFIG",
    "DISABLED_CONFIG",
    "EscalationPolicyConfig",
    "GovernanceConfig",
    "NotificationConfig",
    "RELAXED_CONFIG",
    "STRICT_CONFIG",
    "get_config_for_environment",
    # Policies
    "DangerousCommandPolicy",
    "ExternalAPIPolicy",
    "GovernancePolicy",
    "LowConfidencePolicy",
    "PolicyRegistry",
    "ProductionChangePolicy",
    "SecurityImplicationPolicy",
    "SecurityRiskPolicy",
    "SensitiveFilePolicy",
    "create_default_registry",
    # Checkpoint Management
    "CheckpointManager",
    "DefaultNotifier",
    "Notifier",
    # Escalation Handling
    "EscalationHandler",
    "LogNotificationSender",
    "NotificationSender",
    "WebhookNotificationSender",
    # Approval Workflow
    "ApprovalWorkflow",
    # Integration
    "GovernanceAuditLogger",
    "GovernanceEventEmitter",
    "IntegratedGovernance",
    "create_integrated_governance",
]


# Version
__version__ = "1.0.0"
