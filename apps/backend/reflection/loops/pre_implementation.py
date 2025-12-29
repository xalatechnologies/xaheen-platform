"""
Pre-Implementation Reflection
==============================

Validation that runs BEFORE starting implementation of a subtask.
Checks for:
1. Potential regressions based on historical data
2. Pattern violations in proposed approach
3. Security rule compliance
4. Unvalidated assumptions

Returns warnings to inject into the agent prompt.
"""

import logging
import time
from pathlib import Path
from typing import TYPE_CHECKING

from .base import (
    IssueCategory,
    IssueSeverity,
    ReflectionContext,
    ReflectionLoop,
    ReflectionResult,
    ValidationIssue,
)

if TYPE_CHECKING:
    from ..config import AgentReflectionConfig
    from ..regression import RegressionMemory

logger = logging.getLogger(__name__)


# Security-sensitive patterns to check
SECURITY_PATTERNS = [
    {
        "pattern": "password",
        "warning": "Handling passwords - ensure proper hashing (bcrypt/argon2)",
        "severity": IssueSeverity.HIGH,
    },
    {
        "pattern": "api_key",
        "warning": "API key handling - ensure not logged or exposed",
        "severity": IssueSeverity.HIGH,
    },
    {
        "pattern": "token",
        "warning": "Token handling - ensure secure storage and transmission",
        "severity": IssueSeverity.MEDIUM,
    },
    {
        "pattern": "auth",
        "warning": "Authentication code - verify proper session handling",
        "severity": IssueSeverity.HIGH,
    },
    {
        "pattern": "sql",
        "warning": "SQL operations - use parameterized queries only",
        "severity": IssueSeverity.CRITICAL,
    },
    {
        "pattern": "exec",
        "warning": "Command execution - validate and sanitize all inputs",
        "severity": IssueSeverity.CRITICAL,
    },
    {
        "pattern": "eval",
        "warning": "Eval usage - extremely dangerous, avoid if possible",
        "severity": IssueSeverity.CRITICAL,
    },
    {
        "pattern": "file",
        "warning": "File operations - validate paths, prevent traversal",
        "severity": IssueSeverity.MEDIUM,
    },
    {
        "pattern": "upload",
        "warning": "File upload - validate type, size, and content",
        "severity": IssueSeverity.HIGH,
    },
    {
        "pattern": "cors",
        "warning": "CORS configuration - ensure appropriate origin restrictions",
        "severity": IssueSeverity.MEDIUM,
    },
]

# Common patterns that cause issues
PROBLEMATIC_PATTERNS = [
    {
        "pattern": "hardcoded",
        "warning": "Avoid hardcoded values - use configuration",
        "severity": IssueSeverity.MEDIUM,
    },
    {
        "pattern": "TODO",
        "warning": "Ensure all TODOs are addressed before completion",
        "severity": IssueSeverity.LOW,
    },
    {
        "pattern": "FIXME",
        "warning": "Address all FIXME comments",
        "severity": IssueSeverity.MEDIUM,
    },
    {
        "pattern": "console.log",
        "warning": "Remove debug console.log statements",
        "severity": IssueSeverity.LOW,
    },
    {
        "pattern": "print(",
        "warning": "Remove debug print statements",
        "severity": IssueSeverity.LOW,
    },
]


class PreImplementationReflection(ReflectionLoop):
    """
    Pre-implementation validation loop.

    Runs before starting work on a subtask to:
    1. Check for potential regressions from historical failures
    2. Validate approach against project patterns
    3. Check for security concerns
    4. Generate warnings for the agent prompt
    """

    def __init__(
        self,
        config: "AgentReflectionConfig",
        regression_memory: "RegressionMemory | None" = None,
        verbose: bool = False,
    ):
        """
        Initialize pre-implementation reflection.

        Args:
            config: Agent-specific configuration
            regression_memory: Optional regression memory for historical checks
            verbose: Enable verbose logging
        """
        super().__init__(config, verbose)
        self.regression_memory = regression_memory

    async def validate(self, context: ReflectionContext) -> ReflectionResult:
        """
        Run pre-implementation validation.

        Args:
            context: Reflection context with subtask and files

        Returns:
            ReflectionResult with warnings and recommendations
        """
        start_time = time.time()
        issues: list[ValidationIssue] = []

        self._log(
            "Starting pre-implementation validation",
            subtask=context.subtask.get("id", "unknown"),
        )

        # 1. Check for regressions from historical data
        if self.config.regression_check_enabled and self.regression_memory:
            regression_issues = await self._check_regressions(context)
            issues.extend(regression_issues)

        # 2. Validate against project patterns
        if self.config.pattern_validation_enabled:
            pattern_issues = await self._check_patterns(context)
            issues.extend(pattern_issues)

        # 3. Check security rules
        if self.config.security_check_enabled:
            security_issues = self._check_security(context)
            issues.extend(security_issues)

        # 4. Check for problematic patterns in subtask description
        description_issues = self._check_description(context)
        issues.extend(description_issues)

        # Calculate results
        duration_ms = (time.time() - start_time) * 1000
        confidence = self._calculate_confidence(issues)
        can_proceed = not self._should_block_proceeding(
            issues, confidence, self.config.confidence_threshold
        )

        # Generate prompt injection
        result = ReflectionResult(
            passed=len(issues) == 0,
            issues=issues,
            can_proceed=can_proceed,
            confidence=confidence,
            duration_ms=duration_ms,
            metadata={
                "subtask_id": context.subtask.get("id"),
                "files_checked": context.files_to_modify,
                "regression_memory_available": self.regression_memory is not None,
            },
        )

        # Generate prompt injection with all warnings
        if issues:
            result.prompt_injection = result.generate_prompt_injection()

        self._log(
            "Pre-implementation validation complete",
            issues=len(issues),
            can_proceed=can_proceed,
            confidence=f"{confidence:.2f}",
        )

        return result

    async def _check_regressions(
        self, context: ReflectionContext
    ) -> list[ValidationIssue]:
        """
        Check for potential regressions based on historical failures.

        Uses the RegressionMemory to query Supabase task_insights for
        similar past failures.

        Args:
            context: Reflection context

        Returns:
            List of regression-related issues
        """
        issues: list[ValidationIssue] = []

        if not self.regression_memory:
            return issues

        try:
            # Query for similar past failures
            regressions = await self.regression_memory.check_for_regressions(
                subtask=context.subtask,
                files_to_modify=context.files_to_modify,
            )

            for regression in regressions:
                severity = self._map_severity(regression.get("severity", "medium"))
                issues.append(
                    self._create_issue(
                        category=IssueCategory.REGRESSION,
                        severity=severity,
                        description=f"Similar failure in past: {regression.get('title', 'Unknown')}",
                        recommendation=regression.get(
                            "solution", "Review the historical failure and avoid similar mistakes"
                        ),
                        affected_files=regression.get("affected_files", []),
                        historical_reference=regression.get("task_id"),
                    )
                )

        except Exception as e:
            logger.warning(f"Failed to check regressions: {e}")
            # Don't add an issue for infrastructure failures

        return issues

    async def _check_patterns(
        self, context: ReflectionContext
    ) -> list[ValidationIssue]:
        """
        Validate against project patterns.

        Checks if the approach and files follow established patterns.

        Args:
            context: Reflection context

        Returns:
            List of pattern-related issues
        """
        issues: list[ValidationIssue] = []

        # Check if patterns_from files exist
        for pattern_file in context.patterns_from:
            full_path = context.project_dir / pattern_file
            if not full_path.exists():
                issues.append(
                    self._create_issue(
                        category=IssueCategory.PATTERN_VIOLATION,
                        severity=IssueSeverity.MEDIUM,
                        description=f"Pattern reference file not found: {pattern_file}",
                        recommendation="Verify the pattern file path or find an alternative reference",
                        affected_files=[pattern_file],
                    )
                )

        # Check for memory/patterns.md
        patterns_file = context.spec_dir / "memory" / "patterns.md"
        if patterns_file.exists():
            try:
                patterns_content = patterns_file.read_text()
                # Look for patterns that might conflict with current task
                subtask_desc = context.subtask.get("description", "").lower()

                # Check for anti-patterns mentioned in patterns.md
                if "avoid" in patterns_content.lower():
                    for line in patterns_content.split("\n"):
                        if "avoid" in line.lower() and any(
                            word in subtask_desc
                            for word in line.lower().split()
                            if len(word) > 4
                        ):
                            issues.append(
                                self._create_issue(
                                    category=IssueCategory.PATTERN_VIOLATION,
                                    severity=IssueSeverity.MEDIUM,
                                    description=f"Task may conflict with pattern: {line.strip()[:100]}",
                                    recommendation="Review the pattern and ensure approach is compatible",
                                )
                            )
            except Exception as e:
                logger.debug(f"Failed to read patterns file: {e}")

        return issues

    def _check_security(self, context: ReflectionContext) -> list[ValidationIssue]:
        """
        Check for security concerns based on subtask and files.

        Args:
            context: Reflection context

        Returns:
            List of security-related issues
        """
        issues: list[ValidationIssue] = []

        # Combine subtask description and file names for pattern matching
        search_text = (
            context.subtask.get("description", "").lower()
            + " "
            + " ".join(context.files_to_modify).lower()
            + " "
            + context.implementation_approach.lower()
        )

        for security_check in SECURITY_PATTERNS:
            if security_check["pattern"] in search_text:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.SECURITY,
                        severity=security_check["severity"],
                        description=security_check["warning"],
                        recommendation=f"Carefully review {security_check['pattern']}-related code for security best practices",
                        affected_files=context.files_to_modify,
                    )
                )

        return issues

    def _check_description(self, context: ReflectionContext) -> list[ValidationIssue]:
        """
        Check subtask description for problematic patterns.

        Args:
            context: Reflection context

        Returns:
            List of description-related issues
        """
        issues: list[ValidationIssue] = []
        description = context.subtask.get("description", "").lower()

        # Check for vague descriptions
        vague_terms = ["fix", "update", "change", "modify"]
        if any(description.startswith(term) for term in vague_terms):
            if len(description.split()) < 5:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.APPROACH,
                        severity=IssueSeverity.LOW,
                        description="Subtask description may be too vague",
                        recommendation="Ensure clear understanding of what needs to be done before starting",
                    )
                )

        # Check for missing verification
        verification = context.subtask.get("verification", {})
        if not verification:
            issues.append(
                self._create_issue(
                    category=IssueCategory.COMPLETENESS,
                    severity=IssueSeverity.MEDIUM,
                    description="No verification criteria defined for subtask",
                    recommendation="Define how to verify the implementation is correct before starting",
                )
            )

        return issues

    def _map_severity(self, severity_str: str) -> IssueSeverity:
        """Map string severity to enum."""
        mapping = {
            "critical": IssueSeverity.CRITICAL,
            "high": IssueSeverity.HIGH,
            "medium": IssueSeverity.MEDIUM,
            "low": IssueSeverity.LOW,
        }
        return mapping.get(severity_str.lower(), IssueSeverity.MEDIUM)


async def run_pre_implementation_check(
    subtask: dict,
    spec_dir: Path,
    project_dir: Path,
    config: "AgentReflectionConfig",
    regression_memory: "RegressionMemory | None" = None,
    verbose: bool = False,
) -> ReflectionResult:
    """
    Convenience function to run pre-implementation check.

    Args:
        subtask: Subtask dictionary
        spec_dir: Spec directory path
        project_dir: Project root directory
        config: Agent reflection configuration
        regression_memory: Optional regression memory instance
        verbose: Enable verbose logging

    Returns:
        ReflectionResult with validation outcome
    """
    context = ReflectionContext.from_subtask(
        subtask=subtask,
        spec_dir=spec_dir,
        project_dir=project_dir,
    )

    reflection = PreImplementationReflection(
        config=config,
        regression_memory=regression_memory,
        verbose=verbose,
    )

    return await reflection.validate(context)
