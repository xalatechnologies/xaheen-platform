"""
Retrospective Data Models
=========================

Pydantic and dataclass models for retrospective data structures.
These models define the shape of:
- Decisions (design, infrastructure, architecture)
- Acceptance criteria status
- Issues and improvements
- Codebase insights
- The full retrospective document
"""

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Optional, Any
from pydantic import BaseModel, Field


# =============================================================================
# ENUMS
# =============================================================================


class DecisionType(str, Enum):
    """Types of decisions documented in retrospectives."""
    DESIGN = "design"
    INFRASTRUCTURE = "infrastructure"
    ARCHITECTURE = "architecture"
    SECURITY = "security"
    PERFORMANCE = "performance"
    UX = "ux"
    TECHNICAL = "technical"


class ACStatus(str, Enum):
    """Acceptance criteria evaluation status."""
    PASS = "pass"
    FAIL = "fail"
    PARTIAL = "partial"
    NOT_TESTED = "not_tested"


class InsightCategory(str, Enum):
    """Categories for codebase improvement insights."""
    SECURITY = "security"
    PERFORMANCE = "performance"
    ARCHITECTURE = "architecture"
    STANDARDS = "standards"
    INFRASTRUCTURE = "infrastructure"
    UX = "ux"
    DEPENDENCIES = "dependencies"
    TESTING = "testing"


class IssueSeverity(str, Enum):
    """Severity levels for issues encountered."""
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class EffortEstimate(str, Enum):
    """Effort estimates for improvements."""
    TRIVIAL = "trivial"
    SMALL = "small"
    MEDIUM = "medium"
    LARGE = "large"
    EPIC = "epic"


# =============================================================================
# DATA CLASSES
# =============================================================================


@dataclass
class Decision:
    """A significant decision made during implementation."""
    type: DecisionType
    title: str
    description: str
    rationale: str
    alternatives_considered: list[str] = field(default_factory=list)
    affected_files: list[str] = field(default_factory=list)
    trade_offs: Optional[str] = None
    future_implications: Optional[str] = None


@dataclass
class AcceptanceCriterion:
    """Status of a single acceptance criterion."""
    criterion: str
    status: ACStatus
    evidence: str
    notes: Optional[str] = None
    test_method: Optional[str] = None  # manual, automated, visual


@dataclass
class Issue:
    """An issue or problem encountered during implementation."""
    title: str
    description: str
    category: str = "general"
    severity: IssueSeverity = IssueSeverity.MEDIUM
    resolution: Optional[str] = None
    workaround: Optional[str] = None
    related_files: list[str] = field(default_factory=list)
    time_spent_minutes: Optional[int] = None


@dataclass
class Improvement:
    """A suggested improvement or enhancement."""
    title: str
    description: str
    category: InsightCategory
    priority: str = "medium"  # high, medium, low
    estimated_effort: EffortEstimate = EffortEstimate.MEDIUM
    rationale: Optional[str] = None
    affected_files: list[str] = field(default_factory=list)


@dataclass
class CodebaseInsight:
    """An insight about the codebase based on industry standards."""
    category: InsightCategory
    title: str
    description: str
    recommendation: str
    industry_standard: Optional[str] = None
    reference_url: Optional[str] = None
    affected_files: list[str] = field(default_factory=list)
    severity: str = "info"  # critical, high, medium, low, info


@dataclass
class StandardViolation:
    """A codebase standard that was violated."""
    standard: str
    violation: str
    reason: str
    remediation: Optional[str] = None
    files_affected: list[str] = field(default_factory=list)


@dataclass
class VulnerabilityFixed:
    """A security vulnerability that was fixed."""
    title: str
    description: str
    severity: str  # critical, high, medium, low
    fix_description: str
    cwe_id: Optional[str] = None
    files_fixed: list[str] = field(default_factory=list)


# =============================================================================
# MAIN RETROSPECTIVE MODEL
# =============================================================================


@dataclass
class Retrospective:
    """Complete retrospective document for a task."""
    
    # Task identification
    task_id: str
    task_name: str
    spec_directory: str
    generated_at: datetime
    
    # Metrics
    duration_minutes: int = 0
    qa_iterations: int = 0
    files_modified: int = 0
    lines_added: int = 0
    lines_removed: int = 0
    subtasks_completed: int = 0
    subtasks_total: int = 0
    
    # What was done
    summary: str = ""
    key_accomplishments: list[str] = field(default_factory=list)
    
    # Decisions
    decisions: list[Decision] = field(default_factory=list)
    
    # Standards
    standards_followed: list[str] = field(default_factory=list)
    rules_broken: list[StandardViolation] = field(default_factory=list)
    
    # Constraints and issues
    constraints: list[str] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)
    
    # What could be better
    improvements: list[Improvement] = field(default_factory=list)
    
    # Acceptance criteria
    acceptance_criteria: list[AcceptanceCriterion] = field(default_factory=list)
    
    # Security
    vulnerabilities_fixed: list[VulnerabilityFixed] = field(default_factory=list)
    
    # Next steps
    next_steps: list[str] = field(default_factory=list)
    follow_up_tasks: list[str] = field(default_factory=list)
    
    # Codebase insights
    codebase_insights: list[CodebaseInsight] = field(default_factory=list)
    
    # Full markdown content
    markdown_content: str = ""
    
    # Model info
    model_used: str = ""


# =============================================================================
# PYDANTIC MODELS FOR API/JSON
# =============================================================================


class DecisionModel(BaseModel):
    """Pydantic model for Decision (JSON serializable)."""
    type: str
    title: str
    description: str
    rationale: str
    alternatives_considered: list[str] = Field(default_factory=list)
    affected_files: list[str] = Field(default_factory=list)
    trade_offs: Optional[str] = None
    future_implications: Optional[str] = None


class ACModel(BaseModel):
    """Pydantic model for AcceptanceCriterion (JSON serializable)."""
    criterion: str
    status: str
    evidence: str
    notes: Optional[str] = None
    test_method: Optional[str] = None


class IssueModel(BaseModel):
    """Pydantic model for Issue (JSON serializable)."""
    title: str
    description: str
    category: str = "general"
    severity: str = "medium"
    resolution: Optional[str] = None
    workaround: Optional[str] = None
    related_files: list[str] = Field(default_factory=list)


class ImprovementModel(BaseModel):
    """Pydantic model for Improvement (JSON serializable)."""
    title: str
    description: str
    category: str
    priority: str = "medium"
    estimated_effort: str = "medium"
    rationale: Optional[str] = None
    affected_files: list[str] = Field(default_factory=list)


class InsightModel(BaseModel):
    """Pydantic model for CodebaseInsight (JSON serializable)."""
    category: str
    title: str
    description: str
    recommendation: str
    industry_standard: Optional[str] = None
    reference_url: Optional[str] = None
    affected_files: list[str] = Field(default_factory=list)
    severity: str = "info"


class RetrospectiveModel(BaseModel):
    """Pydantic model for full Retrospective (JSON serializable)."""
    task_id: str
    task_name: str
    spec_directory: str
    generated_at: str
    
    # Metrics
    duration_minutes: int = 0
    qa_iterations: int = 0
    files_modified: int = 0
    lines_added: int = 0
    lines_removed: int = 0
    subtasks_completed: int = 0
    subtasks_total: int = 0
    
    # Content
    summary: str = ""
    key_accomplishments: list[str] = Field(default_factory=list)
    decisions: list[DecisionModel] = Field(default_factory=list)
    standards_followed: list[str] = Field(default_factory=list)
    rules_broken: list[dict] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    issues: list[IssueModel] = Field(default_factory=list)
    improvements: list[ImprovementModel] = Field(default_factory=list)
    acceptance_criteria: list[ACModel] = Field(default_factory=list)
    vulnerabilities_fixed: list[dict] = Field(default_factory=list)
    next_steps: list[str] = Field(default_factory=list)
    follow_up_tasks: list[str] = Field(default_factory=list)
    codebase_insights: list[InsightModel] = Field(default_factory=list)
    
    # Full markdown
    markdown_content: str = ""
    model_used: str = ""
    
    class Config:
        extra = "allow"


# =============================================================================
# CONVERSION UTILITIES
# =============================================================================


def retrospective_to_dict(retro: Retrospective) -> dict[str, Any]:
    """Convert Retrospective dataclass to dictionary."""
    return {
        "task_id": retro.task_id,
        "task_name": retro.task_name,
        "spec_directory": retro.spec_directory,
        "generated_at": retro.generated_at.isoformat(),
        "duration_minutes": retro.duration_minutes,
        "qa_iterations": retro.qa_iterations,
        "files_modified": retro.files_modified,
        "lines_added": retro.lines_added,
        "lines_removed": retro.lines_removed,
        "subtasks_completed": retro.subtasks_completed,
        "subtasks_total": retro.subtasks_total,
        "summary": retro.summary,
        "key_accomplishments": retro.key_accomplishments,
        "decisions": [
            {
                "type": d.type.value,
                "title": d.title,
                "description": d.description,
                "rationale": d.rationale,
                "alternatives_considered": d.alternatives_considered,
                "affected_files": d.affected_files,
                "trade_offs": d.trade_offs,
                "future_implications": d.future_implications,
            }
            for d in retro.decisions
        ],
        "standards_followed": retro.standards_followed,
        "rules_broken": [
            {
                "standard": r.standard,
                "violation": r.violation,
                "reason": r.reason,
                "remediation": r.remediation,
                "files_affected": r.files_affected,
            }
            for r in retro.rules_broken
        ],
        "constraints": retro.constraints,
        "issues": [
            {
                "title": i.title,
                "description": i.description,
                "category": i.category,
                "severity": i.severity.value if isinstance(i.severity, IssueSeverity) else i.severity,
                "resolution": i.resolution,
                "workaround": i.workaround,
                "related_files": i.related_files,
            }
            for i in retro.issues
        ],
        "improvements": [
            {
                "title": imp.title,
                "description": imp.description,
                "category": imp.category.value if isinstance(imp.category, InsightCategory) else imp.category,
                "priority": imp.priority,
                "estimated_effort": imp.estimated_effort.value if isinstance(imp.estimated_effort, EffortEstimate) else imp.estimated_effort,
                "rationale": imp.rationale,
                "affected_files": imp.affected_files,
            }
            for imp in retro.improvements
        ],
        "acceptance_criteria": [
            {
                "criterion": ac.criterion,
                "status": ac.status.value if isinstance(ac.status, ACStatus) else ac.status,
                "evidence": ac.evidence,
                "notes": ac.notes,
                "test_method": ac.test_method,
            }
            for ac in retro.acceptance_criteria
        ],
        "vulnerabilities_fixed": [
            {
                "title": v.title,
                "description": v.description,
                "severity": v.severity,
                "fix_description": v.fix_description,
                "cwe_id": v.cwe_id,
                "files_fixed": v.files_fixed,
            }
            for v in retro.vulnerabilities_fixed
        ],
        "next_steps": retro.next_steps,
        "follow_up_tasks": retro.follow_up_tasks,
        "codebase_insights": [
            {
                "category": ci.category.value if isinstance(ci.category, InsightCategory) else ci.category,
                "title": ci.title,
                "description": ci.description,
                "recommendation": ci.recommendation,
                "industry_standard": ci.industry_standard,
                "reference_url": ci.reference_url,
                "affected_files": ci.affected_files,
                "severity": ci.severity,
            }
            for ci in retro.codebase_insights
        ],
        "markdown_content": retro.markdown_content,
        "model_used": retro.model_used,
    }
