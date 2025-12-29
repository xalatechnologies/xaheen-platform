"""
Base Classes for Reflection Loops
==================================

Abstract base classes and data structures for the reflection system.
"""

import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


class Verdict(str, Enum):
    """Post-execution verdict from self-critique."""

    APPROVED = "approved"  # Implementation meets all criteria
    REVISE = "revise"  # Minor issues, can be fixed in current session
    REJECTED = "rejected"  # Major issues, needs significant rework


class IssueSeverity(str, Enum):
    """Severity levels for validation issues."""

    CRITICAL = "critical"  # Must fix before proceeding
    HIGH = "high"  # Should fix, but can proceed with caution
    MEDIUM = "medium"  # Recommended fix
    LOW = "low"  # Nice to fix, optional


class IssueCategory(str, Enum):
    """Categories of validation issues."""

    REGRESSION = "regression"  # Potential regression based on history
    PATTERN_VIOLATION = "pattern_violation"  # Violates project patterns
    SECURITY = "security"  # Security concern
    PERFORMANCE = "performance"  # Performance concern
    APPROACH = "approach"  # Approach may not be optimal
    ASSUMPTION = "assumption"  # Unvalidated assumption
    COMPLETENESS = "completeness"  # Missing implementation
    QUALITY = "quality"  # Code quality concern


@dataclass
class ValidationIssue:
    """
    A validation issue found during reflection.

    Attributes:
        id: Unique identifier
        category: Category of the issue
        severity: How severe is this issue
        description: What the issue is
        recommendation: How to address it
        affected_files: Files related to this issue
        historical_reference: Reference to similar past issues
        created_at: When the issue was identified
    """

    id: str
    category: IssueCategory
    severity: IssueSeverity
    description: str
    recommendation: str
    affected_files: list[str] = field(default_factory=list)
    historical_reference: str | None = None
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "id": self.id,
            "category": self.category.value,
            "severity": self.severity.value,
            "description": self.description,
            "recommendation": self.recommendation,
            "affected_files": self.affected_files,
            "historical_reference": self.historical_reference,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ValidationIssue":
        """Create from dictionary."""
        return cls(
            id=data["id"],
            category=IssueCategory(data["category"]),
            severity=IssueSeverity(data["severity"]),
            description=data["description"],
            recommendation=data["recommendation"],
            affected_files=data.get("affected_files", []),
            historical_reference=data.get("historical_reference"),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )

    def to_warning_string(self) -> str:
        """Convert to a warning string for prompt injection."""
        severity_prefix = {
            IssueSeverity.CRITICAL: "[CRITICAL]",
            IssueSeverity.HIGH: "[HIGH]",
            IssueSeverity.MEDIUM: "[MEDIUM]",
            IssueSeverity.LOW: "[LOW]",
        }
        prefix = severity_prefix.get(self.severity, "")
        return f"{prefix} {self.description} -> {self.recommendation}"


@dataclass
class ReflectionResult:
    """
    Result of a reflection validation.

    Attributes:
        passed: Whether validation passed overall
        issues: List of validation issues found
        can_proceed: Whether agent can proceed despite issues
        confidence: Confidence level in the result (0.0-1.0)
        prompt_injection: Warning text to inject into agent prompt
        verdict: Post-execution verdict (for PostExecutionReflection)
        metadata: Additional metadata about the validation
        duration_ms: How long the validation took
    """

    passed: bool
    issues: list[ValidationIssue] = field(default_factory=list)
    can_proceed: bool = True
    confidence: float = 1.0
    prompt_injection: str | None = None
    verdict: Verdict | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    duration_ms: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "passed": self.passed,
            "issues": [i.to_dict() for i in self.issues],
            "can_proceed": self.can_proceed,
            "confidence": self.confidence,
            "prompt_injection": self.prompt_injection,
            "verdict": self.verdict.value if self.verdict else None,
            "metadata": self.metadata,
            "duration_ms": self.duration_ms,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ReflectionResult":
        """Create from dictionary."""
        return cls(
            passed=data["passed"],
            issues=[ValidationIssue.from_dict(i) for i in data.get("issues", [])],
            can_proceed=data.get("can_proceed", True),
            confidence=data.get("confidence", 1.0),
            prompt_injection=data.get("prompt_injection"),
            verdict=Verdict(data["verdict"]) if data.get("verdict") else None,
            metadata=data.get("metadata", {}),
            duration_ms=data.get("duration_ms", 0.0),
        )

    def get_critical_issues(self) -> list[ValidationIssue]:
        """Get all critical severity issues."""
        return [i for i in self.issues if i.severity == IssueSeverity.CRITICAL]

    def get_high_issues(self) -> list[ValidationIssue]:
        """Get all high severity issues."""
        return [i for i in self.issues if i.severity == IssueSeverity.HIGH]

    def has_blocking_issues(self) -> bool:
        """Check if there are any issues that should block proceeding."""
        return len(self.get_critical_issues()) > 0

    def generate_prompt_injection(self) -> str:
        """Generate warning text to inject into agent prompt."""
        if not self.issues:
            return ""

        lines = ["", "## Reflection Warnings", ""]
        lines.append(
            "_The following issues were identified during pre-implementation validation:_"
        )
        lines.append("")

        # Group by severity
        for severity in [
            IssueSeverity.CRITICAL,
            IssueSeverity.HIGH,
            IssueSeverity.MEDIUM,
            IssueSeverity.LOW,
        ]:
            severity_issues = [i for i in self.issues if i.severity == severity]
            if severity_issues:
                lines.append(f"### {severity.value.upper()} Issues")
                for issue in severity_issues:
                    lines.append(f"- **{issue.category.value}**: {issue.description}")
                    lines.append(f"  - Recommendation: {issue.recommendation}")
                    if issue.historical_reference:
                        lines.append(
                            f"  - Historical reference: {issue.historical_reference}"
                        )
                lines.append("")

        return "\n".join(lines)


@dataclass
class ReflectionContext:
    """
    Context for a reflection validation.

    Provides all the information a reflection loop needs to validate.

    Attributes:
        subtask: Current subtask being worked on
        spec_dir: Spec directory path
        project_dir: Project root directory path
        files_to_modify: Files that will be modified
        patterns_from: Pattern files to follow
        implementation_approach: Proposed approach (for pre-implementation)
        working_memory: Current working memory state
        agent_type: Type of agent (planner, coder, qa_reviewer, qa_fixer)
        acceptance_criteria: Criteria to meet (for post-execution)
        actual_changes: What was actually changed (for post-execution)
    """

    subtask: dict[str, Any]
    spec_dir: Path
    project_dir: Path
    files_to_modify: list[str] = field(default_factory=list)
    patterns_from: list[str] = field(default_factory=list)
    implementation_approach: str = ""
    working_memory: Any = None  # WorkingMemory type
    agent_type: str = "coder"
    acceptance_criteria: list[str] = field(default_factory=list)
    actual_changes: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_subtask(
        cls,
        subtask: dict[str, Any],
        spec_dir: Path,
        project_dir: Path,
        agent_type: str = "coder",
        working_memory: Any = None,
    ) -> "ReflectionContext":
        """
        Create context from a subtask.

        Args:
            subtask: Subtask dictionary from implementation_plan.json
            spec_dir: Spec directory path
            project_dir: Project root directory path
            agent_type: Type of agent
            working_memory: Current working memory

        Returns:
            ReflectionContext populated from subtask
        """
        return cls(
            subtask=subtask,
            spec_dir=spec_dir,
            project_dir=project_dir,
            files_to_modify=subtask.get("files_to_modify", []),
            patterns_from=subtask.get("patterns_from", []),
            agent_type=agent_type,
            working_memory=working_memory,
        )


class ReflectionLoop(ABC):
    """
    Abstract base class for reflection loops.

    Subclasses implement specific validation logic for:
    - PreImplementationReflection: Before starting work
    - MidExecutionReflection: During implementation
    - PostExecutionReflection: After completion
    """

    def __init__(
        self,
        config: Any,  # AgentReflectionConfig
        verbose: bool = False,
    ):
        """
        Initialize the reflection loop.

        Args:
            config: Agent-specific reflection configuration
            verbose: Enable verbose logging
        """
        self.config = config
        self.verbose = verbose
        self._issue_counter = 0

    @abstractmethod
    async def validate(self, context: ReflectionContext) -> ReflectionResult:
        """
        Run the validation logic.

        Args:
            context: Reflection context with all necessary information

        Returns:
            ReflectionResult with validation outcome
        """
        pass

    def _create_issue(
        self,
        category: IssueCategory,
        severity: IssueSeverity,
        description: str,
        recommendation: str,
        affected_files: list[str] | None = None,
        historical_reference: str | None = None,
    ) -> ValidationIssue:
        """
        Create a validation issue with auto-generated ID.

        Args:
            category: Issue category
            severity: Issue severity
            description: Issue description
            recommendation: How to fix
            affected_files: Related files
            historical_reference: Reference to similar past issues

        Returns:
            ValidationIssue instance
        """
        self._issue_counter += 1
        return ValidationIssue(
            id=f"issue-{self._issue_counter:03d}",
            category=category,
            severity=severity,
            description=description,
            recommendation=recommendation,
            affected_files=affected_files or [],
            historical_reference=historical_reference,
        )

    def _log(self, message: str, **kwargs: Any) -> None:
        """Log a message if verbose mode is enabled."""
        if self.verbose:
            extra = " ".join(f"{k}={v}" for k, v in kwargs.items())
            logger.info(f"[Reflection] {message} {extra}".strip())

    def _calculate_confidence(
        self,
        issues: list[ValidationIssue],
        base_confidence: float = 1.0,
    ) -> float:
        """
        Calculate confidence based on issues found.

        Args:
            issues: List of validation issues
            base_confidence: Starting confidence level

        Returns:
            Adjusted confidence level (0.0-1.0)
        """
        confidence = base_confidence

        for issue in issues:
            if issue.severity == IssueSeverity.CRITICAL:
                confidence -= 0.3
            elif issue.severity == IssueSeverity.HIGH:
                confidence -= 0.15
            elif issue.severity == IssueSeverity.MEDIUM:
                confidence -= 0.05
            elif issue.severity == IssueSeverity.LOW:
                confidence -= 0.02

        return max(0.0, min(1.0, confidence))

    def _should_block_proceeding(
        self,
        issues: list[ValidationIssue],
        confidence: float,
        threshold: float,
    ) -> bool:
        """
        Determine if issues should block proceeding.

        Args:
            issues: List of validation issues
            confidence: Current confidence level
            threshold: Minimum confidence threshold

        Returns:
            True if should block proceeding
        """
        # Always block on critical issues
        if any(i.severity == IssueSeverity.CRITICAL for i in issues):
            return True

        # Block if confidence is below threshold
        if confidence < threshold:
            return True

        return False
