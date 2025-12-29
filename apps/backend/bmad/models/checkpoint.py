"""
Checkpoint Model

Represents a milestone or checkpoint in the development workflow.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

from bmad.models.status import UnifiedStatus


@dataclass
class Checkpoint:
    """
    Represents a checkpoint or milestone in the development workflow.
    
    Checkpoints are quality gates that must be passed before proceeding.
    They map to:
    - BMAD: Phase completion, Epic milestone
    - Native: Phase completion in implementation_plan
    - Spec-Kit: Validation checklist item
    - Harness: Feature passes in feature_list.json
    """
    
    id: str
    """Unique identifier for the checkpoint."""
    
    name: str
    """Short descriptive name for the checkpoint."""
    
    description: str = ""
    """Detailed description of the checkpoint criteria."""
    
    status: UnifiedStatus = UnifiedStatus.PENDING
    """Current status of the checkpoint."""
    
    category: str = "functional"
    """Category: functional, ui, integration, performance, security."""
    
    validation_steps: List[str] = field(default_factory=list)
    """Steps required to validate this checkpoint."""
    
    evidence: Optional[str] = None
    """Evidence that the checkpoint was met (e.g., screenshot path, test output)."""
    
    reviewer: Optional[str] = None
    """Who reviewed/approved this checkpoint."""
    
    created_at: datetime = field(default_factory=datetime.now)
    """When the checkpoint was created."""
    
    validated_at: Optional[datetime] = None
    """When the checkpoint was validated."""
    
    metadata: Dict[str, Any] = field(default_factory=dict)
    """Additional framework-specific metadata."""
    
    def __post_init__(self) -> None:
        """Validate checkpoint data after initialization."""
        if not self.id:
            raise ValueError("Checkpoint ID cannot be empty")
        if not self.name:
            raise ValueError("Checkpoint name cannot be empty")
    
    def mark_passed(self, evidence: Optional[str] = None, reviewer: Optional[str] = None) -> None:
        """
        Mark the checkpoint as passed.
        
        Args:
            evidence: Optional evidence of passing (screenshot, test output)
            reviewer: Optional reviewer who approved
        """
        self.status = UnifiedStatus.COMPLETED
        self.validated_at = datetime.now()
        if evidence:
            self.evidence = evidence
        if reviewer:
            self.reviewer = reviewer
    
    def mark_failed(self, reason: Optional[str] = None) -> None:
        """
        Mark the checkpoint as failed.
        
        Args:
            reason: Optional reason for failure
        """
        self.status = UnifiedStatus.FAILED
        if reason:
            self.metadata["failure_reason"] = reason
    
    def is_passed(self) -> bool:
        """Check if the checkpoint has passed."""
        return self.status == UnifiedStatus.COMPLETED
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert the checkpoint to a dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "status": self.status.value,
            "category": self.category,
            "validation_steps": self.validation_steps,
            "evidence": self.evidence,
            "reviewer": self.reviewer,
            "created_at": self.created_at.isoformat(),
            "validated_at": self.validated_at.isoformat() if self.validated_at else None,
            "metadata": self.metadata,
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Checkpoint":
        """Create a Checkpoint from a dictionary."""
        return cls(
            id=data["id"],
            name=data["name"],
            description=data.get("description", ""),
            status=UnifiedStatus(data.get("status", "pending")),
            category=data.get("category", "functional"),
            validation_steps=data.get("validation_steps", []),
            evidence=data.get("evidence"),
            reviewer=data.get("reviewer"),
            created_at=datetime.fromisoformat(data["created_at"]) if "created_at" in data else datetime.now(),
            validated_at=datetime.fromisoformat(data["validated_at"]) if data.get("validated_at") else None,
            metadata=data.get("metadata", {}),
        )
