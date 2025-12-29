"""
Mid-Execution Reflection
=========================

Validation that runs DURING implementation to checkpoint progress
and ensure alignment with the planned approach.

Triggers:
1. Every N file writes (configurable)
2. When max assumptions threshold is reached
3. On phase transitions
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
    from ..working_memory import WorkingMemory

logger = logging.getLogger(__name__)


class MidExecutionReflection(ReflectionLoop):
    """
    Mid-execution validation loop.

    Runs during implementation to:
    1. Checkpoint current progress
    2. Validate still aligned with approach
    3. Check for scope creep
    4. Update working memory
    """

    def __init__(
        self,
        config: "AgentReflectionConfig",
        verbose: bool = False,
    ):
        """
        Initialize mid-execution reflection.

        Args:
            config: Agent-specific configuration
            verbose: Enable verbose logging
        """
        super().__init__(config, verbose)

    async def validate(self, context: ReflectionContext) -> ReflectionResult:
        """
        Run mid-execution validation.

        Args:
            context: Reflection context with current state

        Returns:
            ReflectionResult with checkpoint status
        """
        start_time = time.time()
        issues: list[ValidationIssue] = []

        self._log(
            "Starting mid-execution validation",
            subtask=context.subtask.get("id", "unknown"),
        )

        working_memory = context.working_memory

        # 1. Check if we need to checkpoint
        should_checkpoint, checkpoint_reason = self._should_checkpoint(
            context, working_memory
        )

        # 2. Validate alignment with approach
        alignment_issues = self._check_alignment(context, working_memory)
        issues.extend(alignment_issues)

        # 3. Check for scope creep
        scope_issues = self._check_scope(context, working_memory)
        issues.extend(scope_issues)

        # 4. Check unvalidated assumptions
        assumption_issues = self._check_assumptions(context, working_memory)
        issues.extend(assumption_issues)

        # 5. Check intermediate results
        result_issues = self._check_intermediate_results(context, working_memory)
        issues.extend(result_issues)

        # Create checkpoint if needed
        checkpoint_created = False
        if should_checkpoint and working_memory:
            checkpoint = working_memory.create_checkpoint(checkpoint_reason)
            checkpoint_created = True
            self._log("Checkpoint created", checkpoint_id=checkpoint.id)

        # Calculate results
        duration_ms = (time.time() - start_time) * 1000
        confidence = self._calculate_confidence(issues)
        can_proceed = not self._should_block_proceeding(
            issues, confidence, self.config.confidence_threshold
        )

        result = ReflectionResult(
            passed=len(issues) == 0,
            issues=issues,
            can_proceed=can_proceed,
            confidence=confidence,
            duration_ms=duration_ms,
            metadata={
                "subtask_id": context.subtask.get("id"),
                "checkpoint_created": checkpoint_created,
                "checkpoint_reason": checkpoint_reason if checkpoint_created else None,
                "files_modified_count": working_memory.files_modified_count
                if working_memory
                else 0,
                "assumptions_count": len(working_memory.assumptions)
                if working_memory
                else 0,
            },
        )

        # Generate prompt injection for warnings
        if issues:
            result.prompt_injection = result.generate_prompt_injection()

        self._log(
            "Mid-execution validation complete",
            issues=len(issues),
            checkpoint_created=checkpoint_created,
            confidence=f"{confidence:.2f}",
        )

        return result

    def _should_checkpoint(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> tuple[bool, str]:
        """
        Determine if we should create a checkpoint.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            Tuple of (should_checkpoint, reason)
        """
        if not working_memory:
            return False, ""

        # Check file write threshold
        if self.config.checkpoint_interval_writes > 0:
            if (
                working_memory.files_modified_count
                >= self.config.checkpoint_interval_writes
            ):
                return True, f"Checkpoint after {working_memory.files_modified_count} file modifications"

        # Check assumptions threshold
        unvalidated = working_memory.get_unvalidated_assumptions()
        if len(unvalidated) >= self.config.max_assumptions_before_validation:
            return True, f"Checkpoint due to {len(unvalidated)} unvalidated assumptions"

        # Check if we've been running for a while without checkpoint
        if len(working_memory.checkpoint_history) == 0:
            if len(working_memory.intermediate_results) >= 3:
                return True, "Initial checkpoint after multiple intermediate results"

        return False, ""

    def _check_alignment(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> list[ValidationIssue]:
        """
        Check if implementation is still aligned with approach.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            List of alignment issues
        """
        issues: list[ValidationIssue] = []

        if not working_memory:
            return issues

        # Check if approach is defined
        if not working_memory.implementation_approach:
            issues.append(
                self._create_issue(
                    category=IssueCategory.APPROACH,
                    severity=IssueSeverity.MEDIUM,
                    description="No implementation approach documented",
                    recommendation="Document the implementation approach in working memory",
                )
            )
            return issues

        # Check if files being modified match expected files
        expected_files = set(context.files_to_modify)
        modified_files = set()
        for result in working_memory.intermediate_results:
            modified_files.update(result.files_modified)

        unexpected_files = modified_files - expected_files
        if unexpected_files:
            issues.append(
                self._create_issue(
                    category=IssueCategory.APPROACH,
                    severity=IssueSeverity.MEDIUM,
                    description=f"Modifying unexpected files: {', '.join(list(unexpected_files)[:3])}",
                    recommendation="Verify these modifications are necessary for the subtask",
                    affected_files=list(unexpected_files),
                )
            )

        return issues

    def _check_scope(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> list[ValidationIssue]:
        """
        Check for scope creep.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            List of scope-related issues
        """
        issues: list[ValidationIssue] = []

        if not working_memory:
            return issues

        # Check number of decisions - too many might indicate scope creep
        if len(working_memory.decision_log) > 5:
            # Check if decisions are becoming unrelated
            issues.append(
                self._create_issue(
                    category=IssueCategory.APPROACH,
                    severity=IssueSeverity.LOW,
                    description=f"Many decisions made ({len(working_memory.decision_log)}) - potential scope creep",
                    recommendation="Review if all changes are necessary for this subtask",
                )
            )

        # Check if we're modifying too many files
        total_files = 0
        for result in working_memory.intermediate_results:
            total_files += len(result.files_modified)

        expected_file_count = len(context.files_to_modify)
        if total_files > expected_file_count * 2 and total_files > 10:
            issues.append(
                self._create_issue(
                    category=IssueCategory.APPROACH,
                    severity=IssueSeverity.MEDIUM,
                    description=f"Modifying significantly more files than planned ({total_files} vs {expected_file_count})",
                    recommendation="Ensure changes are scoped to the current subtask",
                )
            )

        return issues

    def _check_assumptions(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> list[ValidationIssue]:
        """
        Check for problematic assumptions.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            List of assumption-related issues
        """
        issues: list[ValidationIssue] = []

        if not working_memory:
            return issues

        # Check for low-confidence unvalidated assumptions
        low_confidence = working_memory.get_low_confidence_assumptions(0.5)
        for assumption in low_confidence:
            if not assumption.validated:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.ASSUMPTION,
                        severity=IssueSeverity.MEDIUM,
                        description=f"Low confidence assumption not validated: {assumption.description[:100]}",
                        recommendation="Validate this assumption before proceeding",
                    )
                )

        # Check if too many assumptions are being made
        unvalidated = working_memory.get_unvalidated_assumptions()
        if len(unvalidated) >= self.config.max_assumptions_before_validation:
            issues.append(
                self._create_issue(
                    category=IssueCategory.ASSUMPTION,
                    severity=IssueSeverity.HIGH,
                    description=f"Too many unvalidated assumptions ({len(unvalidated)})",
                    recommendation="Stop and validate assumptions before making more",
                )
            )

        return issues

    def _check_intermediate_results(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> list[ValidationIssue]:
        """
        Check intermediate results for issues.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            List of result-related issues
        """
        issues: list[ValidationIssue] = []

        if not working_memory:
            return issues

        # Check for failed verifications
        failed_results = [
            r
            for r in working_memory.intermediate_results
            if r.verification_status == "failed"
        ]

        for result in failed_results:
            issues.append(
                self._create_issue(
                    category=IssueCategory.QUALITY,
                    severity=IssueSeverity.HIGH,
                    description=f"Verification failed: {result.description[:100]}",
                    recommendation="Fix the failed verification before proceeding",
                    affected_files=result.files_modified,
                )
            )

        # Check for pending verifications that should be done
        pending_results = [
            r
            for r in working_memory.intermediate_results
            if r.verification_status == "pending"
        ]

        if len(pending_results) > 3:
            issues.append(
                self._create_issue(
                    category=IssueCategory.COMPLETENESS,
                    severity=IssueSeverity.MEDIUM,
                    description=f"Multiple pending verifications ({len(pending_results)})",
                    recommendation="Verify intermediate results before continuing",
                )
            )

        return issues


def should_run_mid_execution_check(
    working_memory: "WorkingMemory | None",
    config: "AgentReflectionConfig",
) -> bool:
    """
    Determine if mid-execution check should run.

    Args:
        working_memory: Current working memory
        config: Agent reflection configuration

    Returns:
        True if check should run
    """
    if not config.mid_execution_enabled:
        return False

    if not working_memory:
        return False

    # Check file write threshold
    if config.checkpoint_interval_writes > 0:
        if working_memory.files_modified_count >= config.checkpoint_interval_writes:
            return True

    # Check assumptions threshold
    unvalidated = working_memory.get_unvalidated_assumptions()
    if len(unvalidated) >= config.max_assumptions_before_validation:
        return True

    return False


async def run_mid_execution_check(
    subtask: dict,
    spec_dir: Path,
    project_dir: Path,
    working_memory: "WorkingMemory",
    config: "AgentReflectionConfig",
    verbose: bool = False,
) -> ReflectionResult:
    """
    Convenience function to run mid-execution check.

    Args:
        subtask: Subtask dictionary
        spec_dir: Spec directory path
        project_dir: Project root directory
        working_memory: Current working memory
        config: Agent reflection configuration
        verbose: Enable verbose logging

    Returns:
        ReflectionResult with validation outcome
    """
    context = ReflectionContext.from_subtask(
        subtask=subtask,
        spec_dir=spec_dir,
        project_dir=project_dir,
        working_memory=working_memory,
    )

    reflection = MidExecutionReflection(
        config=config,
        verbose=verbose,
    )

    return await reflection.validate(context)
