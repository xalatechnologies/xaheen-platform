"""
Task Analyzer Module
====================

Analyzes tasks for complexity, risk, and routing decisions.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Any

from .config import OrchestrationConfig, get_orchestration_config
from .models import (
    ComplexityLevel,
    SecurityRisk,
    TaskAnalysis,
    TaskContext,
)

logger = logging.getLogger(__name__)


# Pattern definitions for task analysis
SECURITY_PATTERNS = {
    "credentials": [
        r"\.env",
        r"credentials",
        r"secrets?",
        r"api[_-]?key",
        r"password",
        r"token",
        r"auth",
        r"oauth",
    ],
    "database": [
        r"migration",
        r"schema",
        r"database",
        r"\.sql",
        r"prisma",
        r"drizzle",
        r"supabase",
        r"postgres",
        r"mysql",
        r"mongodb",
    ],
    "deletion": [
        r"\bdelete\b",
        r"\bremove\b",
        r"\bdrop\b",
        r"\btruncate\b",
        r"\bpurge\b",
    ],
    "production": [
        r"production",
        r"prod\.",
        r"deploy",
        r"release",
        r"\.prod\.",
    ],
}

COMPLEXITY_PATTERNS = {
    "high_complexity": [
        r"refactor",
        r"rewrite",
        r"redesign",
        r"architect",
        r"migrate",
        r"upgrade",
        r"performance",
        r"optimization",
    ],
    "medium_complexity": [
        r"implement",
        r"add.*feature",
        r"integrate",
        r"connect",
        r"api",
        r"endpoint",
    ],
    "low_complexity": [
        r"fix.*bug",
        r"update.*text",
        r"change.*label",
        r"typo",
        r"comment",
        r"documentation",
        r"readme",
    ],
}

FRAMEWORK_PATTERNS = {
    "react": [r"\.tsx?$", r"jsx", r"react", r"component"],
    "vue": [r"\.vue$", r"vuex", r"pinia"],
    "angular": [r"\.component\.ts$", r"angular"],
    "nextjs": [r"next\.config", r"app/.*page\.tsx", r"pages/"],
    "express": [r"express", r"app\.use", r"router\."],
    "fastapi": [r"fastapi", r"@app\.(get|post|put|delete)"],
    "django": [r"django", r"views\.py", r"models\.py"],
}


class TaskAnalyzer:
    """
    Analyzes tasks for complexity, risk, and routing decisions.

    Provides scoring based on:
    - File count and estimated changes
    - API integrations
    - Security-related modifications
    - Database changes
    - Pattern matching for known task types
    """

    def __init__(self, config: OrchestrationConfig | None = None):
        """
        Initialize the task analyzer.

        Args:
            config: Orchestration configuration (uses global if not provided)
        """
        self.config = config or get_orchestration_config()

    def analyze_task(
        self,
        task: dict[str, Any],
        context: TaskContext,
    ) -> TaskAnalysis:
        """
        Analyze a task for routing decisions.

        Args:
            task: Task data (description, files, etc.)
            context: Task context with project info

        Returns:
            TaskAnalysis with complexity scoring and risk assessment
        """
        description = task.get("description", context.description)
        files = task.get("files_to_modify", context.files_to_modify)
        file_count = len(files) if files else context.file_count

        # Analyze complexity
        complexity_score = self._calculate_complexity_score(
            description, files, context
        )
        complexity_level = self._score_to_complexity_level(complexity_score)

        # Analyze security risks
        security_risk, risk_factors = self._analyze_security_risks(
            description, files, context
        )

        # Pattern matching
        matched_patterns = self._match_patterns(description, COMPLEXITY_PATTERNS)
        detected_frameworks = self._detect_frameworks(files)

        # Determine task characteristics
        involves_refactoring = any(
            p in matched_patterns for p in ["high_complexity"]
        )
        involves_new_feature = bool(
            re.search(r"add|implement|create|new", description, re.IGNORECASE)
        )
        involves_bug_fix = bool(
            re.search(r"fix|bug|issue|error", description, re.IGNORECASE)
        )

        # Estimate lines of change
        estimated_loc = self._estimate_lines_of_change(
            file_count, complexity_level, involves_refactoring
        )

        # Determine if approval is required
        requires_approval, approval_reason = self._check_approval_required(
            risk_factors, file_count, complexity_level
        )

        # Calculate confidence based on pattern matches
        confidence = self._calculate_confidence(
            matched_patterns, detected_frameworks, description
        )

        return TaskAnalysis(
            task_id=context.task_id,
            complexity_score=complexity_score,
            complexity_level=complexity_level,
            security_risk=security_risk,
            deletes_files=risk_factors.get("deletes_files", False),
            modifies_database=risk_factors.get("modifies_database", False),
            touches_credentials=risk_factors.get("touches_credentials", False),
            modifies_production_config=risk_factors.get(
                "modifies_production_config", False
            ),
            has_external_api_calls=risk_factors.get("has_external_api_calls", False),
            file_count=file_count,
            estimated_lines_of_change=estimated_loc,
            involves_refactoring=involves_refactoring,
            involves_new_feature=involves_new_feature,
            involves_bug_fix=involves_bug_fix,
            matched_patterns=matched_patterns,
            detected_frameworks=detected_frameworks,
            requires_human_approval=requires_approval,
            approval_reason=approval_reason,
            confidence=confidence,
        )

    def _calculate_complexity_score(
        self,
        description: str,
        files: list[str] | None,
        context: TaskContext,
    ) -> float:
        """
        Calculate a complexity score from 0.0 to 1.0.

        Factors:
        - File count (more files = higher complexity)
        - Previous attempts (more attempts = higher complexity)
        - Description keywords
        - Dependencies
        """
        score = 0.0

        # File count contribution (0.0 - 0.3)
        file_count = len(files) if files else context.file_count
        if file_count <= 1:
            score += 0.05
        elif file_count <= 3:
            score += 0.15
        elif file_count <= 7:
            score += 0.25
        else:
            score += 0.30

        # Previous attempts contribution (0.0 - 0.2)
        attempts = context.previous_attempts
        if attempts > 0:
            score += min(0.2, attempts * 0.05)

        # Description complexity (0.0 - 0.3)
        desc_lower = description.lower()

        # High complexity keywords
        for pattern in COMPLEXITY_PATTERNS["high_complexity"]:
            if re.search(pattern, desc_lower):
                score += 0.15
                break

        # Medium complexity keywords
        for pattern in COMPLEXITY_PATTERNS["medium_complexity"]:
            if re.search(pattern, desc_lower):
                score += 0.08
                break

        # Dependencies contribution (0.0 - 0.1)
        deps = context.dependencies
        if deps:
            score += min(0.1, len(deps) * 0.02)

        # Project capabilities contribution (0.0 - 0.1)
        caps = context.project_capabilities
        complex_caps = ["has_database", "has_authentication", "is_monorepo"]
        for cap in complex_caps:
            if caps.get(cap):
                score += 0.03

        return min(1.0, score)

    def _score_to_complexity_level(self, score: float) -> ComplexityLevel:
        """Convert complexity score to complexity level."""
        if score < 0.15:
            return ComplexityLevel.TRIVIAL
        elif score < 0.30:
            return ComplexityLevel.LOW
        elif score < 0.55:
            return ComplexityLevel.MEDIUM
        elif score < 0.80:
            return ComplexityLevel.HIGH
        else:
            return ComplexityLevel.CRITICAL

    def _analyze_security_risks(
        self,
        description: str,
        files: list[str] | None,
        context: TaskContext,
    ) -> tuple[SecurityRisk, dict[str, bool]]:
        """
        Analyze security risks in the task.

        Returns:
            Tuple of (risk level, risk factors dict)
        """
        risk_factors = {
            "deletes_files": False,
            "modifies_database": False,
            "touches_credentials": False,
            "modifies_production_config": False,
            "has_external_api_calls": False,
        }

        desc_lower = description.lower()
        files_str = " ".join(files) if files else ""
        combined = f"{desc_lower} {files_str.lower()}"

        # Check for deletion patterns
        for pattern in SECURITY_PATTERNS["deletion"]:
            if re.search(pattern, combined):
                risk_factors["deletes_files"] = True
                break

        # Check for database patterns
        for pattern in SECURITY_PATTERNS["database"]:
            if re.search(pattern, combined):
                risk_factors["modifies_database"] = True
                break

        # Check for credentials patterns
        for pattern in SECURITY_PATTERNS["credentials"]:
            if re.search(pattern, combined):
                risk_factors["touches_credentials"] = True
                break

        # Check for production patterns
        for pattern in SECURITY_PATTERNS["production"]:
            if re.search(pattern, combined):
                risk_factors["modifies_production_config"] = True
                break

        # Check for external API patterns
        if re.search(r"api|fetch|http|request|webhook", combined):
            risk_factors["has_external_api_calls"] = True

        # Calculate risk level
        critical_factors = [
            risk_factors["touches_credentials"],
            risk_factors["modifies_production_config"],
        ]
        high_factors = [
            risk_factors["deletes_files"],
            risk_factors["modifies_database"],
        ]

        if any(critical_factors):
            return SecurityRisk.CRITICAL, risk_factors
        elif any(high_factors):
            return SecurityRisk.HIGH, risk_factors
        elif risk_factors["has_external_api_calls"]:
            return SecurityRisk.MEDIUM, risk_factors
        else:
            return SecurityRisk.LOW, risk_factors

    def _match_patterns(
        self,
        text: str,
        pattern_groups: dict[str, list[str]],
    ) -> list[str]:
        """Match text against pattern groups."""
        matched = []
        text_lower = text.lower()

        for group_name, patterns in pattern_groups.items():
            for pattern in patterns:
                if re.search(pattern, text_lower):
                    matched.append(group_name)
                    break

        return matched

    def _detect_frameworks(self, files: list[str] | None) -> list[str]:
        """Detect frameworks from file paths."""
        if not files:
            return []

        detected = []
        files_str = " ".join(files)

        for framework, patterns in FRAMEWORK_PATTERNS.items():
            for pattern in patterns:
                if re.search(pattern, files_str, re.IGNORECASE):
                    detected.append(framework)
                    break

        return detected

    def _estimate_lines_of_change(
        self,
        file_count: int,
        complexity: ComplexityLevel,
        involves_refactoring: bool,
    ) -> int:
        """Estimate lines of code that will be changed."""
        base_loc = {
            ComplexityLevel.TRIVIAL: 10,
            ComplexityLevel.LOW: 50,
            ComplexityLevel.MEDIUM: 150,
            ComplexityLevel.HIGH: 400,
            ComplexityLevel.CRITICAL: 1000,
        }

        loc = base_loc.get(complexity, 100)

        # Adjust for file count
        loc = int(loc * (1 + file_count * 0.1))

        # Refactoring typically involves more changes
        if involves_refactoring:
            loc = int(loc * 1.5)

        return loc

    def _check_approval_required(
        self,
        risk_factors: dict[str, bool],
        file_count: int,
        complexity: ComplexityLevel,
    ) -> tuple[bool, str | None]:
        """Check if human approval is required."""
        reasons = []

        if risk_factors.get("touches_credentials"):
            if self.config.security.require_approval_for_credentials:
                reasons.append("modifies credentials/secrets")

        if risk_factors.get("deletes_files"):
            if self.config.security.require_approval_for_deletions:
                reasons.append("involves file deletions")

        if risk_factors.get("modifies_production_config"):
            if self.config.security.require_approval_for_production:
                reasons.append("modifies production configuration")

        if risk_factors.get("modifies_database"):
            if self.config.security.require_approval_for_database:
                reasons.append("modifies database schema")

        if file_count > self.config.security.max_files_without_approval:
            reasons.append(f"modifies {file_count} files (limit: {self.config.security.max_files_without_approval})")

        if complexity == ComplexityLevel.CRITICAL:
            reasons.append("critical complexity level")

        if reasons:
            return True, "; ".join(reasons)
        return False, None

    def _calculate_confidence(
        self,
        matched_patterns: list[str],
        detected_frameworks: list[str],
        description: str,
    ) -> float:
        """Calculate confidence in the analysis."""
        confidence = 0.5  # Base confidence

        # Pattern matches increase confidence
        confidence += min(0.2, len(matched_patterns) * 0.1)

        # Framework detection increases confidence
        confidence += min(0.15, len(detected_frameworks) * 0.05)

        # Longer descriptions typically more accurate
        if len(description) > 50:
            confidence += 0.1
        if len(description) > 150:
            confidence += 0.05

        return min(0.95, confidence)

    def analyze_from_subtask(
        self,
        subtask: dict[str, Any],
        project_dir: Path,
        spec_dir: Path,
        project_capabilities: dict[str, Any] | None = None,
    ) -> TaskAnalysis:
        """
        Convenience method to analyze a subtask from implementation plan.

        Args:
            subtask: Subtask dictionary from implementation plan
            project_dir: Project root directory
            spec_dir: Spec directory
            project_capabilities: Optional project capabilities dict

        Returns:
            TaskAnalysis
        """
        context = TaskContext(
            task_id=subtask.get("id", "unknown"),
            task_type="subtask",
            description=subtask.get("description", ""),
            file_count=len(subtask.get("files_to_modify", [])),
            files_to_modify=subtask.get("files_to_modify", []),
            previous_attempts=subtask.get("attempts", 0),
            project_capabilities=project_capabilities or {},
            spec_dir=str(spec_dir),
            project_dir=str(project_dir),
        )

        return self.analyze_task(subtask, context)
