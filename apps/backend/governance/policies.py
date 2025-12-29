"""
Governance Policies
===================

Abstract base classes and concrete implementations for governance policies.
Policies determine when checkpoints should be triggered and what action
should be taken based on task context.
"""

from __future__ import annotations

import fnmatch
import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from .models import (
    CheckpointType,
    EscalationLevel,
    GovernanceAction,
    GovernanceContext,
    Urgency,
)


class GovernancePolicy(ABC):
    """
    Abstract base class for governance policies.

    Policies evaluate task context and determine whether a checkpoint
    should be triggered and what action should be taken.
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Policy name for identification."""
        pass

    @property
    @abstractmethod
    def description(self) -> str:
        """Human-readable description of what the policy does."""
        pass

    @abstractmethod
    def matches(self, task: str, context: GovernanceContext) -> bool:
        """
        Check if this policy applies to the given task and context.

        Args:
            task: Task description
            context: Governance context with task metadata

        Returns:
            True if the policy should be applied
        """
        pass

    @abstractmethod
    def get_action(self) -> GovernanceAction:
        """
        Get the action to take when this policy matches.

        Returns:
            The governance action (checkpoint, escalate, block, allow)
        """
        pass

    def get_checkpoint_type(self) -> CheckpointType:
        """Get the checkpoint type for this policy."""
        return CheckpointType.APPROVAL

    def get_escalation_level(self) -> EscalationLevel:
        """Get the escalation level for this policy."""
        return EscalationLevel.NOTIFY

    def get_urgency(self) -> Urgency:
        """Get the urgency level for this policy."""
        return Urgency.NORMAL

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        """
        Get the reason this policy was triggered.

        Args:
            task: Task description
            context: Governance context

        Returns:
            Human-readable reason
        """
        return f"Policy '{self.name}' triggered"

    def to_dict(self) -> dict[str, Any]:
        """Convert policy to dictionary for serialization."""
        return {
            "name": self.name,
            "description": self.description,
            "action": self.get_action().value,
            "checkpoint_type": self.get_checkpoint_type().value,
            "escalation_level": self.get_escalation_level().value,
            "urgency": self.get_urgency().value,
        }


@dataclass
class SecurityRiskPolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints for high security risk tasks.

    Attributes:
        risk_levels: List of risk levels that trigger this policy
        action: Action to take when triggered
        urgency: Urgency level for the checkpoint
    """

    risk_levels: list[str] = field(
        default_factory=lambda: ["high", "critical"]
    )
    action: GovernanceAction = GovernanceAction.CHECKPOINT
    urgency_level: Urgency = Urgency.HIGH

    @property
    def name(self) -> str:
        return "security_risk"

    @property
    def description(self) -> str:
        return f"Triggers checkpoint for security risk levels: {', '.join(self.risk_levels)}"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        return context.risk_level in self.risk_levels

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.APPROVAL

    def get_escalation_level(self) -> EscalationLevel:
        # For critical risk levels, use BLOCK; otherwise PAUSE
        if "critical" in self.risk_levels:
            return EscalationLevel.BLOCK
        return EscalationLevel.PAUSE

    def get_urgency(self) -> Urgency:
        return self.urgency_level

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        return f"Security risk level '{context.risk_level}' detected for task"


@dataclass
class ProductionChangePolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints for production-affecting changes.

    Attributes:
        patterns: List of patterns that indicate production changes
        action: Action to take when triggered
    """

    patterns: list[str] = field(
        default_factory=lambda: [
            "*deploy*",
            "*migration*",
            "*production*",
            "*prod*",
            "*release*",
            "*rollback*",
        ]
    )
    action: GovernanceAction = GovernanceAction.CHECKPOINT

    @property
    def name(self) -> str:
        return "production_change"

    @property
    def description(self) -> str:
        return "Triggers checkpoint for production-affecting changes"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        # Check if production impact is flagged
        if context.production_impact:
            return True

        # Check task against patterns
        task_lower = task.lower()
        for pattern in self.patterns:
            if fnmatch.fnmatch(task_lower, pattern):
                return True

        # Check affected files
        for file_path in context.affected_files:
            file_lower = file_path.lower()
            if any(p in file_lower for p in ["prod", "production", "deploy"]):
                return True

        return False

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.APPROVAL

    def get_escalation_level(self) -> EscalationLevel:
        return EscalationLevel.PAUSE

    def get_urgency(self) -> Urgency:
        return Urgency.HIGH

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        return "Production-affecting change detected"


@dataclass
class LowConfidencePolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints when agent confidence is low.

    Attributes:
        threshold: Confidence level below which checkpoint is triggered
        action: Action to take when triggered
    """

    threshold: float = 0.6
    action: GovernanceAction = GovernanceAction.CHECKPOINT

    @property
    def name(self) -> str:
        return "low_confidence"

    @property
    def description(self) -> str:
        return f"Triggers checkpoint when confidence is below {self.threshold}"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        return context.confidence < self.threshold

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.REVIEW

    def get_escalation_level(self) -> EscalationLevel:
        # Low confidence uses ALERT for very low, NOTIFY otherwise
        if self.threshold < 0.3:
            return EscalationLevel.ALERT
        return EscalationLevel.NOTIFY

    def get_urgency(self) -> Urgency:
        return Urgency.NORMAL

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        return f"Agent confidence ({context.confidence:.0%}) is below threshold ({self.threshold:.0%})"


@dataclass
class ExternalAPIPolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints for external API calls.

    Attributes:
        allowed_apis: List of allowed APIs (no checkpoint needed)
        blocked_apis: List of blocked APIs (always block)
        action: Action to take for non-allowed APIs
    """

    allowed_apis: list[str] = field(default_factory=list)
    blocked_apis: list[str] = field(default_factory=list)
    action: GovernanceAction = GovernanceAction.CHECKPOINT

    @property
    def name(self) -> str:
        return "external_api"

    @property
    def description(self) -> str:
        return "Triggers checkpoint for external API calls"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        if not context.external_apis:
            return False

        for api in context.external_apis:
            # Check if API is blocked
            if any(blocked in api for blocked in self.blocked_apis):
                return True

            # Check if API is not explicitly allowed
            if not any(allowed in api for allowed in self.allowed_apis):
                return True

        return False

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.APPROVAL

    def get_escalation_level(self) -> EscalationLevel:
        return EscalationLevel.ALERT

    def get_urgency(self) -> Urgency:
        return Urgency.NORMAL

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        apis = ", ".join(context.external_apis[:3])
        if len(context.external_apis) > 3:
            apis += f" (and {len(context.external_apis) - 3} more)"
        return f"External API calls detected: {apis}"


@dataclass
class SensitiveFilePolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints for sensitive file access.

    Attributes:
        patterns: File patterns that are considered sensitive
        action: Action to take when triggered
    """

    patterns: list[str] = field(
        default_factory=lambda: [
            "*.env",
            "*.env.*",
            "*secret*",
            "*credential*",
            "*password*",
            "*key.pem",
            "*key.json",
            "*.pfx",
            "*.p12",
            ".ssh/*",
            ".aws/*",
            ".gcp/*",
        ]
    )
    action: GovernanceAction = GovernanceAction.CHECKPOINT

    @property
    def name(self) -> str:
        return "sensitive_file"

    @property
    def description(self) -> str:
        return "Triggers checkpoint for access to sensitive files"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        for file_path in context.affected_files:
            for pattern in self.patterns:
                if fnmatch.fnmatch(file_path.lower(), pattern.lower()):
                    return True
        return False

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.APPROVAL

    def get_escalation_level(self) -> EscalationLevel:
        return EscalationLevel.PAUSE

    def get_urgency(self) -> Urgency:
        return Urgency.HIGH

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        sensitive_files = [
            f for f in context.affected_files
            if any(fnmatch.fnmatch(f.lower(), p.lower()) for p in self.patterns)
        ]
        return f"Sensitive file access: {', '.join(sensitive_files[:3])}"


@dataclass
class DangerousCommandPolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints for dangerous commands.

    Attributes:
        patterns: Command patterns that are considered dangerous
        action: Action to take when triggered
    """

    patterns: list[str] = field(
        default_factory=lambda: [
            r"rm\s+-rf",
            r"DROP\s+TABLE",
            r"DROP\s+DATABASE",
            r"DELETE\s+FROM.*WHERE.*1\s*=\s*1",
            r"TRUNCATE",
            r"FORMAT\s+C:",
            r"dd\s+if=",
            r"mkfs\.",
            r"chmod\s+-R\s+777",
            r"curl.*\|\s*sh",
            r"wget.*\|\s*sh",
        ]
    )
    action: GovernanceAction = GovernanceAction.BLOCK

    @property
    def name(self) -> str:
        return "dangerous_command"

    @property
    def description(self) -> str:
        return "Blocks or escalates dangerous commands"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        # Check task description
        for pattern in self.patterns:
            if re.search(pattern, task, re.IGNORECASE):
                return True

        # Check metadata for command context
        command = context.metadata.get("command", "")
        if command:
            for pattern in self.patterns:
                if re.search(pattern, command, re.IGNORECASE):
                    return True

        return False

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.APPROVAL

    def get_escalation_level(self) -> EscalationLevel:
        return EscalationLevel.BLOCK

    def get_urgency(self) -> Urgency:
        return Urgency.CRITICAL

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        return "Potentially dangerous command detected"


@dataclass
class SecurityImplicationPolicy(GovernancePolicy):
    """
    Policy that triggers checkpoints when security implications are detected.

    Attributes:
        min_implications: Minimum number of implications to trigger
        action: Action to take when triggered
    """

    min_implications: int = 1
    action: GovernanceAction = GovernanceAction.CHECKPOINT

    @property
    def name(self) -> str:
        return "security_implications"

    @property
    def description(self) -> str:
        return f"Triggers checkpoint when {self.min_implications}+ security implications detected"

    def matches(self, task: str, context: GovernanceContext) -> bool:
        return len(context.security_implications) >= self.min_implications

    def get_action(self) -> GovernanceAction:
        return self.action

    def get_checkpoint_type(self) -> CheckpointType:
        return CheckpointType.REVIEW

    def get_escalation_level(self) -> EscalationLevel:
        # More implications = higher escalation
        if self.min_implications >= 3:
            return EscalationLevel.PAUSE
        return EscalationLevel.ALERT

    def get_urgency(self) -> Urgency:
        if self.min_implications >= 3:
            return Urgency.HIGH
        return Urgency.NORMAL

    def get_reason(self, task: str, context: GovernanceContext) -> str:
        implications = context.security_implications[:3]
        return f"Security implications: {', '.join(implications)}"


class PolicyRegistry:
    """
    Registry for governance policies.

    Manages policy registration, lookup, and evaluation.
    """

    def __init__(self) -> None:
        """Initialize the policy registry."""
        self._policies: dict[str, GovernancePolicy] = {}

    def register(self, policy: GovernancePolicy) -> None:
        """
        Register a policy.

        Args:
            policy: The policy to register
        """
        self._policies[policy.name] = policy

    def unregister(self, name: str) -> bool:
        """
        Unregister a policy.

        Args:
            name: Policy name

        Returns:
            True if policy was removed
        """
        if name in self._policies:
            del self._policies[name]
            return True
        return False

    def get(self, name: str) -> GovernancePolicy | None:
        """
        Get a policy by name.

        Args:
            name: Policy name

        Returns:
            The policy or None if not found
        """
        return self._policies.get(name)

    def list_policies(self) -> list[GovernancePolicy]:
        """Get all registered policies."""
        return list(self._policies.values())

    def evaluate(
        self,
        task: str,
        context: GovernanceContext,
    ) -> list[tuple[GovernancePolicy, GovernanceAction]]:
        """
        Evaluate all policies against a task and context.

        Args:
            task: Task description
            context: Governance context

        Returns:
            List of (policy, action) tuples for matching policies
        """
        matches = []
        for policy in self._policies.values():
            if policy.matches(task, context):
                matches.append((policy, policy.get_action()))
        return matches

    def get_highest_action(
        self,
        task: str,
        context: GovernanceContext,
    ) -> tuple[GovernancePolicy | None, GovernanceAction]:
        """
        Get the highest priority action from all matching policies.

        Action priority: BLOCK > ESCALATE > CHECKPOINT > ALLOW

        Args:
            task: Task description
            context: Governance context

        Returns:
            Tuple of (policy, action) for the highest priority match
        """
        matches = self.evaluate(task, context)

        if not matches:
            return None, GovernanceAction.ALLOW

        # Priority order (higher = more restrictive)
        priority = {
            GovernanceAction.ALLOW: 0,
            GovernanceAction.CHECKPOINT: 1,
            GovernanceAction.ESCALATE: 2,
            GovernanceAction.BLOCK: 3,
        }

        matches.sort(key=lambda x: priority.get(x[1], 0), reverse=True)
        return matches[0]


def create_default_registry() -> PolicyRegistry:
    """
    Create a policy registry with default policies.

    Returns:
        PolicyRegistry with standard policies registered
    """
    registry = PolicyRegistry()

    # Register default policies
    registry.register(SecurityRiskPolicy())
    registry.register(ProductionChangePolicy())
    registry.register(LowConfidencePolicy())
    registry.register(ExternalAPIPolicy())
    registry.register(SensitiveFilePolicy())
    registry.register(DangerousCommandPolicy())
    registry.register(SecurityImplicationPolicy())

    return registry
