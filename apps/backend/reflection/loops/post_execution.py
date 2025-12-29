"""
Post-Execution Reflection
==========================

Self-critique that runs AFTER implementation to evaluate:
1. Whether acceptance criteria are met
2. Code quality standards
3. Pattern adherence
4. Completeness of implementation

Returns a verdict: approved, revise, or rejected.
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
    Verdict,
)

if TYPE_CHECKING:
    from ..config import AgentReflectionConfig
    from ..working_memory import WorkingMemory

logger = logging.getLogger(__name__)


# Quality checklist items from coder.md Step 6.5
QUALITY_CHECKLIST = {
    "pattern_adherence": {
        "description": "Code follows patterns from reference files exactly",
        "severity": IssueSeverity.HIGH,
    },
    "error_handling": {
        "description": "Proper try-catch blocks and error propagation",
        "severity": IssueSeverity.HIGH,
    },
    "code_cleanliness": {
        "description": "No debug statements, commented code, or hardcoded values",
        "severity": IssueSeverity.MEDIUM,
    },
    "best_practices": {
        "description": "Functions are focused, no duplication, proper constants",
        "severity": IssueSeverity.MEDIUM,
    },
}

COMPLETENESS_CHECKLIST = {
    "files_modified": {
        "description": "All files_to_modify were actually modified",
        "severity": IssueSeverity.HIGH,
    },
    "files_created": {
        "description": "All files_to_create were actually created",
        "severity": IssueSeverity.HIGH,
    },
    "requirements_met": {
        "description": "Subtask description requirements fully met",
        "severity": IssueSeverity.CRITICAL,
    },
    "scope_respected": {
        "description": "Stayed within subtask boundaries, no scope creep",
        "severity": IssueSeverity.MEDIUM,
    },
}


class PostExecutionReflection(ReflectionLoop):
    """
    Post-execution validation loop.

    Runs after implementation to:
    1. Evaluate against acceptance criteria
    2. Check code quality
    3. Verify completeness
    4. Determine verdict (approved/revise/rejected)
    """

    def __init__(
        self,
        config: "AgentReflectionConfig",
        verbose: bool = False,
    ):
        """
        Initialize post-execution reflection.

        Args:
            config: Agent-specific configuration
            verbose: Enable verbose logging
        """
        super().__init__(config, verbose)

    async def validate(self, context: ReflectionContext) -> ReflectionResult:
        """
        Run post-execution self-critique.

        Args:
            context: Reflection context with actual changes

        Returns:
            ReflectionResult with verdict
        """
        start_time = time.time()
        issues: list[ValidationIssue] = []

        self._log(
            "Starting post-execution self-critique",
            subtask=context.subtask.get("id", "unknown"),
        )

        working_memory = context.working_memory

        # 1. Check acceptance criteria
        criteria_issues = self._check_acceptance_criteria(context)
        issues.extend(criteria_issues)

        # 2. Check quality
        quality_issues = self._check_quality(context, working_memory)
        issues.extend(quality_issues)

        # 3. Check completeness
        completeness_issues = self._check_completeness(context, working_memory)
        issues.extend(completeness_issues)

        # 4. Check for unresolved issues from working memory
        if working_memory:
            memory_issues = self._check_working_memory(working_memory)
            issues.extend(memory_issues)

        # 5. Determine verdict
        verdict = self._determine_verdict(issues)

        # Calculate results
        duration_ms = (time.time() - start_time) * 1000
        confidence = self._calculate_confidence(issues)

        # Can proceed means verdict is not rejected
        can_proceed = verdict != Verdict.REJECTED

        result = ReflectionResult(
            passed=verdict == Verdict.APPROVED,
            issues=issues,
            can_proceed=can_proceed,
            confidence=confidence,
            verdict=verdict,
            duration_ms=duration_ms,
            metadata={
                "subtask_id": context.subtask.get("id"),
                "verdict": verdict.value,
                "critical_issues": len([i for i in issues if i.severity == IssueSeverity.CRITICAL]),
                "high_issues": len([i for i in issues if i.severity == IssueSeverity.HIGH]),
                "total_issues": len(issues),
            },
        )

        # Generate detailed critique for prompt injection
        if issues:
            result.prompt_injection = self._generate_critique_report(issues, verdict)

        self._log(
            "Post-execution self-critique complete",
            verdict=verdict.value,
            issues=len(issues),
            confidence=f"{confidence:.2f}",
        )

        return result

    def _check_acceptance_criteria(
        self, context: ReflectionContext
    ) -> list[ValidationIssue]:
        """
        Check if acceptance criteria are met.

        Args:
            context: Reflection context

        Returns:
            List of criteria-related issues
        """
        issues: list[ValidationIssue] = []

        # Get criteria from subtask or context
        criteria = context.acceptance_criteria or context.subtask.get(
            "acceptance_criteria", []
        )

        if not criteria:
            # No explicit criteria - check verification instead
            verification = context.subtask.get("verification", {})
            if not verification:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.COMPLETENESS,
                        severity=IssueSeverity.MEDIUM,
                        description="No acceptance criteria or verification defined",
                        recommendation="Define how to verify the implementation is correct",
                    )
                )
            return issues

        # Check each criterion
        actual_changes = context.actual_changes
        for criterion in criteria:
            if isinstance(criterion, str):
                # Simple string criterion - can't automatically verify
                # Would need LLM evaluation in practice
                pass
            elif isinstance(criterion, dict):
                status = criterion.get("status", "unknown")
                if status == "failed":
                    issues.append(
                        self._create_issue(
                            category=IssueCategory.COMPLETENESS,
                            severity=IssueSeverity.CRITICAL,
                            description=f"Acceptance criterion failed: {criterion.get('criterion', 'Unknown')}",
                            recommendation="Fix the failing criterion before marking complete",
                        )
                    )
                elif status == "partial":
                    issues.append(
                        self._create_issue(
                            category=IssueCategory.COMPLETENESS,
                            severity=IssueSeverity.HIGH,
                            description=f"Acceptance criterion partially met: {criterion.get('criterion', 'Unknown')}",
                            recommendation="Complete the partially implemented criterion",
                        )
                    )

        return issues

    def _check_quality(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> list[ValidationIssue]:
        """
        Check code quality against standards.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            List of quality-related issues
        """
        issues: list[ValidationIssue] = []

        # Check for reflection warnings that weren't addressed
        if working_memory and working_memory.reflection_warnings:
            unaddressed_warnings = len(working_memory.reflection_warnings)
            if unaddressed_warnings > 0:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.QUALITY,
                        severity=IssueSeverity.MEDIUM,
                        description=f"{unaddressed_warnings} reflection warnings not addressed",
                        recommendation="Review and address all reflection warnings",
                    )
                )

        # Check for failed verifications
        if working_memory:
            failed_results = [
                r
                for r in working_memory.intermediate_results
                if r.verification_status == "failed"
            ]
            if failed_results:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.QUALITY,
                        severity=IssueSeverity.HIGH,
                        description=f"{len(failed_results)} intermediate verifications failed",
                        recommendation="Fix all failed verifications before completing",
                        affected_files=[
                            f
                            for r in failed_results
                            for f in r.files_modified
                        ],
                    )
                )

        # Check for pending verifications
        if working_memory:
            pending_results = [
                r
                for r in working_memory.intermediate_results
                if r.verification_status == "pending"
            ]
            if len(pending_results) > 2:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.QUALITY,
                        severity=IssueSeverity.LOW,
                        description=f"{len(pending_results)} intermediate results not verified",
                        recommendation="Verify all intermediate results",
                    )
                )

        return issues

    def _check_completeness(
        self,
        context: ReflectionContext,
        working_memory: "WorkingMemory | None",
    ) -> list[ValidationIssue]:
        """
        Check implementation completeness.

        Args:
            context: Reflection context
            working_memory: Current working memory

        Returns:
            List of completeness-related issues
        """
        issues: list[ValidationIssue] = []

        # Gather all modified files
        modified_files = set()
        if working_memory:
            for result in working_memory.intermediate_results:
                modified_files.update(result.files_modified)

        # Check if all expected files were modified
        expected_files = set(context.files_to_modify)
        missing_files = expected_files - modified_files

        if missing_files:
            issues.append(
                self._create_issue(
                    category=IssueCategory.COMPLETENESS,
                    severity=IssueSeverity.HIGH,
                    description=f"Expected files not modified: {', '.join(list(missing_files)[:5])}",
                    recommendation="Ensure all required files are modified",
                    affected_files=list(missing_files),
                )
            )

        # Check files_to_create if specified
        files_to_create = context.subtask.get("files_to_create", [])
        if files_to_create:
            for file_path in files_to_create:
                full_path = context.project_dir / file_path
                if not full_path.exists():
                    issues.append(
                        self._create_issue(
                            category=IssueCategory.COMPLETENESS,
                            severity=IssueSeverity.HIGH,
                            description=f"Required file not created: {file_path}",
                            recommendation="Create the required file",
                            affected_files=[file_path],
                        )
                    )

        # Check if implementation approach was followed
        if working_memory and working_memory.implementation_approach:
            # Basic check - just ensure we have some results
            if not working_memory.intermediate_results:
                issues.append(
                    self._create_issue(
                        category=IssueCategory.COMPLETENESS,
                        severity=IssueSeverity.MEDIUM,
                        description="No intermediate results recorded",
                        recommendation="Document implementation progress in working memory",
                    )
                )

        return issues

    def _check_working_memory(
        self, working_memory: "WorkingMemory"
    ) -> list[ValidationIssue]:
        """
        Check working memory for unresolved issues.

        Args:
            working_memory: Current working memory

        Returns:
            List of issues from working memory
        """
        issues: list[ValidationIssue] = []

        # Check for unvalidated critical assumptions
        unvalidated = working_memory.get_unvalidated_assumptions()
        critical_unvalidated = [a for a in unvalidated if a.confidence < 0.3]

        if critical_unvalidated:
            issues.append(
                self._create_issue(
                    category=IssueCategory.ASSUMPTION,
                    severity=IssueSeverity.HIGH,
                    description=f"{len(critical_unvalidated)} low-confidence assumptions not validated",
                    recommendation="Validate critical assumptions before completing",
                )
            )

        # Check for irreversible decisions without documentation
        irreversible_decisions = [d for d in working_memory.decision_log if not d.reversible]
        undocumented = [d for d in irreversible_decisions if not d.rationale]

        if undocumented:
            issues.append(
                self._create_issue(
                    category=IssueCategory.QUALITY,
                    severity=IssueSeverity.MEDIUM,
                    description=f"{len(undocumented)} irreversible decisions without rationale",
                    recommendation="Document rationale for irreversible decisions",
                )
            )

        return issues

    def _determine_verdict(self, issues: list[ValidationIssue]) -> Verdict:
        """
        Determine the overall verdict based on issues.

        Args:
            issues: List of validation issues

        Returns:
            Verdict (approved, revise, or rejected)
        """
        critical_count = len([i for i in issues if i.severity == IssueSeverity.CRITICAL])
        high_count = len([i for i in issues if i.severity == IssueSeverity.HIGH])
        medium_count = len([i for i in issues if i.severity == IssueSeverity.MEDIUM])

        # Rejected: any critical issues
        if critical_count > 0:
            return Verdict.REJECTED

        # Rejected: too many high severity issues
        if high_count >= 3:
            return Verdict.REJECTED

        # Revise: has high or multiple medium issues
        if high_count > 0 or medium_count >= 3:
            return Verdict.REVISE

        # Approved: no blocking issues
        return Verdict.APPROVED

    def _generate_critique_report(
        self, issues: list[ValidationIssue], verdict: Verdict
    ) -> str:
        """
        Generate a detailed critique report.

        Args:
            issues: List of validation issues
            verdict: Overall verdict

        Returns:
            Formatted critique report
        """
        lines = ["", "## Self-Critique Results", ""]

        # Verdict summary
        verdict_emoji = {
            Verdict.APPROVED: "APPROVED",
            Verdict.REVISE: "REVISE",
            Verdict.REJECTED: "REJECTED",
        }
        lines.append(f"**Verdict:** {verdict_emoji.get(verdict, verdict.value)}")
        lines.append("")

        if verdict == Verdict.APPROVED:
            lines.append("Implementation meets all criteria. Ready to proceed.")
            return "\n".join(lines)

        # Issue summary
        lines.append("### Issues Found")
        lines.append("")

        for severity in [
            IssueSeverity.CRITICAL,
            IssueSeverity.HIGH,
            IssueSeverity.MEDIUM,
            IssueSeverity.LOW,
        ]:
            severity_issues = [i for i in issues if i.severity == severity]
            if severity_issues:
                lines.append(f"#### {severity.value.upper()}")
                for issue in severity_issues:
                    lines.append(f"- **{issue.category.value}**: {issue.description}")
                    lines.append(f"  - Fix: {issue.recommendation}")
                lines.append("")

        # Action required
        if verdict == Verdict.REJECTED:
            lines.append("### Action Required")
            lines.append("Critical issues must be resolved. Do NOT mark subtask as complete.")
        elif verdict == Verdict.REVISE:
            lines.append("### Action Required")
            lines.append("Address the issues above before finalizing.")

        return "\n".join(lines)


async def run_post_execution_check(
    subtask: dict,
    spec_dir: Path,
    project_dir: Path,
    working_memory: "WorkingMemory | None",
    config: "AgentReflectionConfig",
    acceptance_criteria: list[str] | None = None,
    actual_changes: dict | None = None,
    verbose: bool = False,
) -> ReflectionResult:
    """
    Convenience function to run post-execution check.

    Args:
        subtask: Subtask dictionary
        spec_dir: Spec directory path
        project_dir: Project root directory
        working_memory: Current working memory
        config: Agent reflection configuration
        acceptance_criteria: Optional list of criteria
        actual_changes: Optional dict of actual changes made
        verbose: Enable verbose logging

    Returns:
        ReflectionResult with verdict
    """
    context = ReflectionContext.from_subtask(
        subtask=subtask,
        spec_dir=spec_dir,
        project_dir=project_dir,
        working_memory=working_memory,
    )

    if acceptance_criteria:
        context.acceptance_criteria = acceptance_criteria

    if actual_changes:
        context.actual_changes = actual_changes

    reflection = PostExecutionReflection(
        config=config,
        verbose=verbose,
    )

    return await reflection.validate(context)
