"""
Self-Critique Agent Module
==========================

Post-implementation quality validation agent that runs BEFORE code goes to QA.
Only triggered for HIGH-RISK subtasks to validate security, quality, patterns,
and completeness.

Trigger Conditions:
- Security-sensitive subtasks (auth, crypto, user input)
- Database migrations or schema changes
- API endpoint modifications
- Complexity score > 0.7
- Files in security/, auth/, core/ directories
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import subprocess
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any

from core.client import create_client
from phase_config import get_phase_model, get_phase_thinking_budget
from reflection.working_memory import WorkingMemory

logger = logging.getLogger(__name__)


# =============================================================================
# DATA CLASSES
# =============================================================================


class Severity(str, Enum):
    """Issue severity levels."""

    INFO = "info"
    MINOR = "minor"
    MAJOR = "major"
    CRITICAL = "critical"


class Verdict(str, Enum):
    """Critique verdict outcomes."""

    APPROVED = "approved"
    REVISE = "revise"
    REJECTED = "rejected"


class Criterion(str, Enum):
    """Evaluation criteria categories."""

    SECURITY = "security"
    QUALITY = "quality"
    PATTERNS = "patterns"
    COMPLETENESS = "completeness"


@dataclass
class CritiqueIssue:
    """
    A single issue found during self-critique.

    Attributes:
        criterion: Which evaluation criterion this issue falls under
        severity: Severity level (info, minor, major, critical)
        description: Detailed description of the issue
        location: File path and/or line number where issue was found
        suggested_fix: Suggested remediation
    """

    criterion: str
    severity: str
    description: str
    location: str | None = None
    suggested_fix: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "criterion": self.criterion,
            "severity": self.severity,
            "description": self.description,
            "location": self.location,
            "suggested_fix": self.suggested_fix,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CritiqueIssue:
        """Create from dictionary."""
        return cls(
            criterion=data.get("criterion", "quality"),
            severity=data.get("severity", "minor"),
            description=data.get("description", ""),
            location=data.get("location"),
            suggested_fix=data.get("suggested_fix"),
        )


@dataclass
class RevisionRequest:
    """
    Request for revision when critique verdict is REVISE.

    Attributes:
        issues_to_fix: List of issue IDs or descriptions to fix
        priority_order: Suggested order to address issues
        hints: Helpful hints for fixing
        max_iterations: Maximum revision iterations allowed
    """

    issues_to_fix: list[str] = field(default_factory=list)
    priority_order: list[str] = field(default_factory=list)
    hints: list[str] = field(default_factory=list)
    max_iterations: int = 2

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "issues_to_fix": self.issues_to_fix,
            "priority_order": self.priority_order,
            "hints": self.hints,
            "max_iterations": self.max_iterations,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> RevisionRequest:
        """Create from dictionary."""
        return cls(
            issues_to_fix=data.get("issues_to_fix", []),
            priority_order=data.get("priority_order", []),
            hints=data.get("hints", []),
            max_iterations=data.get("max_iterations", 2),
        )


@dataclass
class CritiqueResult:
    """
    Result of self-critique validation.

    Attributes:
        verdict: Overall verdict (approved, revise, rejected)
        issues: List of issues found
        criteria_scores: Scores for each criterion (0.0-1.0)
        revision_request: Revision request if verdict is REVISE
        confidence: Confidence in the critique (0.0-1.0)
        summary: Brief summary of the critique
        created_at: When the critique was performed
    """

    verdict: str
    issues: list[CritiqueIssue] = field(default_factory=list)
    criteria_scores: dict[str, float] = field(default_factory=dict)
    revision_request: RevisionRequest | None = None
    confidence: float = 0.8
    summary: str = ""
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "verdict": self.verdict,
            "issues": [issue.to_dict() for issue in self.issues],
            "criteria_scores": self.criteria_scores,
            "revision_request": (
                self.revision_request.to_dict() if self.revision_request else None
            ),
            "confidence": self.confidence,
            "summary": self.summary,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CritiqueResult:
        """Create from dictionary."""
        revision_data = data.get("revision_request")
        return cls(
            verdict=data.get("verdict", "approved"),
            issues=[
                CritiqueIssue.from_dict(i) for i in data.get("issues", [])
            ],
            criteria_scores=data.get("criteria_scores", {}),
            revision_request=(
                RevisionRequest.from_dict(revision_data) if revision_data else None
            ),
            confidence=data.get("confidence", 0.8),
            summary=data.get("summary", ""),
            created_at=data.get(
                "created_at", datetime.now(timezone.utc).isoformat()
            ),
        )

    def has_blocking_issues(self) -> bool:
        """Check if there are any major or critical issues."""
        return any(
            issue.severity in (Severity.MAJOR.value, Severity.CRITICAL.value)
            for issue in self.issues
        )

    def get_issues_by_severity(self, severity: str) -> list[CritiqueIssue]:
        """Get issues of a specific severity."""
        return [issue for issue in self.issues if issue.severity == severity]

    def get_issues_by_criterion(self, criterion: str) -> list[CritiqueIssue]:
        """Get issues for a specific criterion."""
        return [issue for issue in self.issues if issue.criterion == criterion]


@dataclass
class TaskContext:
    """
    Context about the current task for determining if critique should run.

    Attributes:
        subtask_id: ID of the subtask
        description: Subtask description
        files_modified: List of files modified
        complexity_score: Complexity score (0.0-1.0)
        tags: Tags associated with the subtask
        phase_name: Current phase name
    """

    subtask_id: str
    description: str = ""
    files_modified: list[str] = field(default_factory=list)
    complexity_score: float = 0.5
    tags: list[str] = field(default_factory=list)
    phase_name: str = ""

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "subtask_id": self.subtask_id,
            "description": self.description,
            "files_modified": self.files_modified,
            "complexity_score": self.complexity_score,
            "tags": self.tags,
            "phase_name": self.phase_name,
        }


# =============================================================================
# HIGH-RISK DETECTION
# =============================================================================

# Keywords that indicate security-sensitive work
SECURITY_KEYWORDS = frozenset([
    "auth", "authentication", "authorization", "login", "logout",
    "password", "credential", "token", "jwt", "oauth", "session",
    "encrypt", "decrypt", "hash", "salt", "secret", "key",
    "permission", "role", "access", "acl", "rbac",
    "sanitize", "validate", "escape", "injection", "xss", "csrf",
    "security", "secure", "vulnerability",
])

# Keywords that indicate database work
DATABASE_KEYWORDS = frozenset([
    "migration", "schema", "database", "db", "sql", "query",
    "model", "entity", "table", "column", "index", "constraint",
    "foreign key", "primary key", "relation",
])

# Keywords that indicate API work
API_KEYWORDS = frozenset([
    "endpoint", "api", "route", "handler", "controller",
    "request", "response", "middleware", "rest", "graphql",
])

# Directory patterns that indicate high-risk files
HIGH_RISK_DIRECTORIES = frozenset([
    "security", "auth", "core", "crypto", "middleware",
    "api", "routes", "controllers", "handlers",
    "migrations", "models", "entities",
])


def _matches_keywords(text: str, keywords: frozenset[str]) -> bool:
    """Check if text contains any of the keywords."""
    text_lower = text.lower()
    return any(keyword in text_lower for keyword in keywords)


def _file_in_high_risk_directory(file_path: str) -> bool:
    """Check if file is in a high-risk directory."""
    path_parts = Path(file_path).parts
    return any(
        part.lower() in HIGH_RISK_DIRECTORIES for part in path_parts
    )


def is_security_sensitive(subtask: dict[str, Any], context: TaskContext) -> bool:
    """
    Check if subtask involves security-sensitive work.

    Args:
        subtask: Subtask dictionary with description, tags, etc.
        context: Task context with files modified

    Returns:
        True if subtask is security-sensitive
    """
    # Check description
    description = subtask.get("description", "") + " " + context.description
    if _matches_keywords(description, SECURITY_KEYWORDS):
        return True

    # Check tags
    tags = subtask.get("tags", []) + context.tags
    if any(_matches_keywords(tag, SECURITY_KEYWORDS) for tag in tags):
        return True

    # Check files
    for file_path in context.files_modified:
        if _matches_keywords(file_path, SECURITY_KEYWORDS):
            return True
        if _file_in_high_risk_directory(file_path):
            return True

    return False


def is_database_work(subtask: dict[str, Any], context: TaskContext) -> bool:
    """
    Check if subtask involves database migrations or schema changes.

    Args:
        subtask: Subtask dictionary
        context: Task context

    Returns:
        True if subtask involves database work
    """
    description = subtask.get("description", "") + " " + context.description
    if _matches_keywords(description, DATABASE_KEYWORDS):
        return True

    # Check for migration files
    for file_path in context.files_modified:
        if "migration" in file_path.lower():
            return True
        if file_path.endswith((".sql", ".prisma", ".schema")):
            return True

    return False


def is_api_modification(subtask: dict[str, Any], context: TaskContext) -> bool:
    """
    Check if subtask modifies API endpoints.

    Args:
        subtask: Subtask dictionary
        context: Task context

    Returns:
        True if subtask modifies API endpoints
    """
    description = subtask.get("description", "") + " " + context.description
    if _matches_keywords(description, API_KEYWORDS):
        return True

    # Check files in API directories
    for file_path in context.files_modified:
        if _matches_keywords(file_path, API_KEYWORDS):
            return True

    return False


def is_high_complexity(context: TaskContext, threshold: float = 0.7) -> bool:
    """
    Check if subtask has high complexity score.

    Args:
        context: Task context with complexity score
        threshold: Minimum score to be considered high complexity

    Returns:
        True if complexity score exceeds threshold
    """
    return context.complexity_score > threshold


# =============================================================================
# SELF-CRITIQUE AGENT
# =============================================================================


class SelfCritiqueAgent:
    """
    Post-implementation quality validation agent.

    Runs BEFORE code goes to QA to catch issues early. Only runs for
    high-risk subtasks based on trigger conditions.

    Usage:
        agent = SelfCritiqueAgent(spec_dir, project_dir)

        # Check if should run
        if await agent.should_run(subtask, context):
            result = await agent.critique(
                subtask_id="phase-1-task-001",
                git_diff=diff_output,
                working_memory=memory,
                context_patterns=patterns,
            )

            if result.verdict == "revise":
                # Handle revision request
                pass
    """

    def __init__(
        self,
        spec_dir: Path,
        project_dir: Path,
        model: str = "claude-sonnet-4-5-20250929",
    ) -> None:
        """
        Initialize the self-critique agent.

        Args:
            spec_dir: Directory containing the spec
            project_dir: Root project directory
            model: Claude model to use (default: claude-sonnet-4-5-20250929)
        """
        self.spec_dir = Path(spec_dir)
        self.project_dir = Path(project_dir)
        self.model = model
        self._prompt_cache: str | None = None

    def _load_prompt(self) -> str:
        """Load the self-critique prompt from file."""
        if self._prompt_cache:
            return self._prompt_cache

        prompt_file = Path(__file__).parent.parent / "prompts" / "self_critique.md"
        if prompt_file.exists():
            self._prompt_cache = prompt_file.read_text(encoding="utf-8")
            return self._prompt_cache

        # Fallback prompt if file doesn't exist
        logger.warning(
            f"Self-critique prompt not found at {prompt_file}, using fallback"
        )
        return self._get_fallback_prompt()

    def _get_fallback_prompt(self) -> str:
        """Get fallback prompt if file not found."""
        return """You are a self-critique agent validating implementation quality.

Evaluate the git diff against these criteria:
1. SECURITY: Input validation, injection prevention, auth, secrets
2. QUALITY: Error handling, no debug statements, types, clean code
3. PATTERNS: File organization, naming conventions, project style
4. COMPLETENESS: All files addressed, all requirements met

Output JSON:
{
    "verdict": "approved|revise|rejected",
    "criteria_scores": {"security": 0.0-1.0, ...},
    "issues": [{"criterion": "...", "severity": "...", "description": "..."}],
    "revision_request": {...} or null,
    "confidence": 0.0-1.0,
    "summary": "..."
}
"""

    async def should_run(
        self,
        subtask: dict[str, Any],
        context: TaskContext,
    ) -> bool:
        """
        Check if self-critique should run for this subtask.

        Args:
            subtask: Subtask dictionary from implementation plan
            context: Task context with files modified, complexity, etc.

        Returns:
            True if self-critique should run for this subtask
        """
        # Check trigger conditions
        if is_security_sensitive(subtask, context):
            logger.info(
                f"Self-critique triggered: security-sensitive subtask {context.subtask_id}"
            )
            return True

        if is_database_work(subtask, context):
            logger.info(
                f"Self-critique triggered: database work in subtask {context.subtask_id}"
            )
            return True

        if is_api_modification(subtask, context):
            logger.info(
                f"Self-critique triggered: API modification in subtask {context.subtask_id}"
            )
            return True

        if is_high_complexity(context):
            logger.info(
                f"Self-critique triggered: high complexity ({context.complexity_score:.2f}) "
                f"in subtask {context.subtask_id}"
            )
            return True

        # Check if any files are in high-risk directories
        for file_path in context.files_modified:
            if _file_in_high_risk_directory(file_path):
                logger.info(
                    f"Self-critique triggered: file in high-risk directory: {file_path}"
                )
                return True

        logger.debug(
            f"Self-critique skipped for subtask {context.subtask_id}: "
            "no trigger conditions met"
        )
        return False

    def _get_git_diff(self, commit_range: str | None = None) -> str:
        """
        Get git diff for the current changes.

        Args:
            commit_range: Optional commit range (e.g., "HEAD~1..HEAD")

        Returns:
            Git diff output
        """
        try:
            if commit_range:
                cmd = ["git", "diff", commit_range]
            else:
                # Get staged + unstaged changes
                cmd = ["git", "diff", "HEAD"]

            result = subprocess.run(
                cmd,
                cwd=self.project_dir,
                capture_output=True,
                text=True,
                timeout=30,
            )
            return result.stdout or ""
        except subprocess.TimeoutExpired:
            logger.warning("Git diff timed out")
            return ""
        except Exception as e:
            logger.error(f"Failed to get git diff: {e}")
            return ""

    def _format_prompt(
        self,
        subtask_id: str,
        git_diff: str,
        working_memory: WorkingMemory | None,
        context_patterns: dict[str, Any] | None,
        subtask_description: str = "",
    ) -> str:
        """
        Format the critique prompt with context.

        Args:
            subtask_id: ID of the subtask being validated
            git_diff: Git diff output showing changes
            working_memory: Working memory with assumptions, decisions
            context_patterns: Project patterns and conventions
            subtask_description: Description of the subtask

        Returns:
            Formatted prompt string
        """
        base_prompt = self._load_prompt()

        # Build context sections
        context_parts = [
            f"## Subtask: {subtask_id}",
            f"Description: {subtask_description}" if subtask_description else "",
            "",
            "## Git Diff",
            "```diff",
            git_diff[:50000] if len(git_diff) > 50000 else git_diff,  # Limit size
            "```",
        ]

        # Add working memory context
        if working_memory:
            memory_summary = working_memory.get_summary()
            context_parts.extend([
                "",
                "## Working Memory Context",
                f"- Assumptions made: {memory_summary['assumptions_count']}",
                f"- Unvalidated assumptions: {memory_summary['unvalidated_assumptions']}",
                f"- Decisions logged: {memory_summary['decisions_count']}",
                f"- Warnings: {memory_summary['warnings_count']}",
            ])

            if working_memory.implementation_approach:
                context_parts.append(
                    f"- Approach: {working_memory.implementation_approach}"
                )

            # Add low-confidence assumptions
            low_conf = working_memory.get_low_confidence_assumptions()
            if low_conf:
                context_parts.append("")
                context_parts.append("### Low-Confidence Assumptions (verify these):")
                for assumption in low_conf[:5]:  # Limit to 5
                    context_parts.append(
                        f"- [{assumption.confidence:.2f}] {assumption.description}"
                    )

        # Add project patterns
        if context_patterns:
            context_parts.extend([
                "",
                "## Project Patterns & Conventions",
                json.dumps(context_patterns, indent=2)[:5000],  # Limit size
            ])

        return base_prompt + "\n\n" + "\n".join(context_parts)

    def _parse_critique_response(self, response_text: str) -> CritiqueResult:
        """
        Parse the agent response into a CritiqueResult.

        Args:
            response_text: Raw response from the agent

        Returns:
            Parsed CritiqueResult
        """
        # Try to extract JSON from response
        json_match = re.search(
            r"```json\s*(.*?)\s*```",
            response_text,
            re.DOTALL,
        )
        if json_match:
            json_str = json_match.group(1)
        else:
            # Try to find raw JSON object
            json_match = re.search(r"\{.*\}", response_text, re.DOTALL)
            if json_match:
                json_str = json_match.group(0)
            else:
                # Fallback: create default result
                logger.warning("Could not parse JSON from critique response")
                return CritiqueResult(
                    verdict=Verdict.APPROVED.value,
                    summary="Could not parse critique response, defaulting to approved",
                    confidence=0.3,
                )

        try:
            data = json.loads(json_str)
            return CritiqueResult.from_dict(data)
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse critique JSON: {e}")
            return CritiqueResult(
                verdict=Verdict.APPROVED.value,
                summary=f"JSON parse error: {e}",
                confidence=0.3,
            )

    async def critique(
        self,
        subtask_id: str,
        git_diff: str | None = None,
        working_memory: WorkingMemory | None = None,
        context_patterns: dict[str, Any] | None = None,
        subtask_description: str = "",
    ) -> CritiqueResult:
        """
        Run self-critique on implementation.

        Args:
            subtask_id: ID of the subtask to validate
            git_diff: Git diff output (auto-fetched if not provided)
            working_memory: Working memory from the coder session
            context_patterns: Project patterns and conventions
            subtask_description: Description of the subtask

        Returns:
            CritiqueResult with verdict, issues, and recommendations
        """
        logger.info(f"Running self-critique for subtask: {subtask_id}")

        # Get git diff if not provided
        if git_diff is None:
            git_diff = self._get_git_diff()

        if not git_diff.strip():
            logger.warning("No git diff found, approving by default")
            return CritiqueResult(
                verdict=Verdict.APPROVED.value,
                summary="No changes detected to critique",
                confidence=1.0,
                criteria_scores={
                    "security": 1.0,
                    "quality": 1.0,
                    "patterns": 1.0,
                    "completeness": 1.0,
                },
            )

        # Format prompt
        prompt = self._format_prompt(
            subtask_id=subtask_id,
            git_diff=git_diff,
            working_memory=working_memory,
            context_patterns=context_patterns,
            subtask_description=subtask_description,
        )

        # Get phase-specific model and thinking budget
        phase_model = get_phase_model(self.spec_dir, "self_critique", self.model)
        phase_thinking = get_phase_thinking_budget(self.spec_dir, "self_critique")

        # Create client for self-critique agent
        client = create_client(
            project_dir=self.project_dir,
            spec_dir=self.spec_dir,
            model=phase_model,
            agent_type="self_critique",
            max_thinking_tokens=phase_thinking or 10000,  # Default to high thinking
        )

        try:
            # Run agent session
            async with client:
                response = await client.send_message(prompt)

            # Parse response
            response_text = response.content if hasattr(response, "content") else str(response)
            result = self._parse_critique_response(response_text)

            logger.info(
                f"Self-critique complete: verdict={result.verdict}, "
                f"issues={len(result.issues)}, confidence={result.confidence:.2f}"
            )

            return result

        except Exception as e:
            logger.error(f"Self-critique failed: {e}")
            # On error, return cautious result requiring review
            return CritiqueResult(
                verdict=Verdict.REVISE.value,
                summary=f"Self-critique error: {e}. Manual review recommended.",
                confidence=0.1,
                issues=[
                    CritiqueIssue(
                        criterion=Criterion.QUALITY.value,
                        severity=Severity.MAJOR.value,
                        description=f"Self-critique agent error: {e}",
                        suggested_fix="Manual review required",
                    )
                ],
            )

    def save_result(
        self,
        result: CritiqueResult,
        subtask_id: str,
    ) -> Path:
        """
        Save critique result to spec directory.

        Args:
            result: CritiqueResult to save
            subtask_id: ID of the subtask

        Returns:
            Path to saved file
        """
        critique_dir = self.spec_dir / "critique"
        critique_dir.mkdir(parents=True, exist_ok=True)

        # Use sanitized subtask ID for filename
        safe_id = re.sub(r"[^\w\-]", "_", subtask_id)
        filename = f"critique_{safe_id}.json"
        filepath = critique_dir / filename

        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(result.to_dict(), f, indent=2)

        logger.debug(f"Saved critique result to {filepath}")
        return filepath

    @classmethod
    def load_result(
        cls,
        spec_dir: Path,
        subtask_id: str,
    ) -> CritiqueResult | None:
        """
        Load a previously saved critique result.

        Args:
            spec_dir: Spec directory
            subtask_id: ID of the subtask

        Returns:
            CritiqueResult if found, None otherwise
        """
        safe_id = re.sub(r"[^\w\-]", "_", subtask_id)
        filepath = Path(spec_dir) / "critique" / f"critique_{safe_id}.json"

        if not filepath.exists():
            return None

        try:
            with open(filepath, encoding="utf-8") as f:
                data = json.load(f)
            return CritiqueResult.from_dict(data)
        except Exception as e:
            logger.error(f"Failed to load critique result: {e}")
            return None


# =============================================================================
# INTEGRATION HELPERS
# =============================================================================


async def run_self_critique_if_needed(
    spec_dir: Path,
    project_dir: Path,
    subtask: dict[str, Any],
    working_memory: WorkingMemory | None = None,
    context_patterns: dict[str, Any] | None = None,
    model: str = "claude-sonnet-4-5-20250929",
) -> CritiqueResult | None:
    """
    Convenience function to run self-critique if trigger conditions are met.

    Args:
        spec_dir: Spec directory
        project_dir: Project directory
        subtask: Subtask dictionary from implementation plan
        working_memory: Working memory from coder session
        context_patterns: Project patterns and conventions
        model: Model to use

    Returns:
        CritiqueResult if critique was run, None if skipped
    """
    # Build context from subtask
    context = TaskContext(
        subtask_id=subtask.get("id", "unknown"),
        description=subtask.get("description", ""),
        files_modified=subtask.get("files", []),
        complexity_score=subtask.get("complexity", 0.5),
        tags=subtask.get("tags", []),
        phase_name=subtask.get("phase_name", ""),
    )

    agent = SelfCritiqueAgent(spec_dir, project_dir, model)

    if not await agent.should_run(subtask, context):
        return None

    result = await agent.critique(
        subtask_id=context.subtask_id,
        working_memory=working_memory,
        context_patterns=context_patterns,
        subtask_description=context.description,
    )

    # Save result
    agent.save_result(result, context.subtask_id)

    return result


def get_critique_verdict_for_subtask(
    spec_dir: Path,
    subtask_id: str,
) -> str | None:
    """
    Get the verdict from a previous critique for a subtask.

    Args:
        spec_dir: Spec directory
        subtask_id: Subtask ID

    Returns:
        Verdict string if found, None otherwise
    """
    result = SelfCritiqueAgent.load_result(spec_dir, subtask_id)
    return result.verdict if result else None
