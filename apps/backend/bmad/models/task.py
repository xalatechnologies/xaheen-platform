"""
Task Model

Represents a single unit of work in the unified data model.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

from bmad.models.status import UnifiedStatus


@dataclass
class Task:
    """
    Represents a single task or subtask in the development workflow.
    
    Tasks are the atomic units of work that can be assigned, tracked,
    and completed. They map to:
    - BMAD: Story, Task
    - Native: Subtask
    - Spec-Kit: Task item with [P] markers
    - Harness: Feature in feature_list.json
    """
    
    id: str
    """Unique identifier for the task."""
    
    name: str
    """Short descriptive name for the task."""
    
    description: str = ""
    """Detailed description of what needs to be done."""
    
    status: UnifiedStatus = UnifiedStatus.PENDING
    """Current status of the task."""
    
    priority: int = 0
    """Priority level (higher = more important)."""
    
    dependencies: List[str] = field(default_factory=list)
    """List of task IDs this task depends on."""
    
    assignee: Optional[str] = None
    """Agent or user assigned to this task."""
    
    estimated_hours: Optional[float] = None
    """Estimated time to complete in hours."""
    
    actual_hours: Optional[float] = None
    """Actual time spent on the task."""
    
    tags: List[str] = field(default_factory=list)
    """Tags for categorization (e.g., 'ui', 'backend', 'bugfix')."""
    
    parallel: bool = False
    """Whether this task can be executed in parallel with others."""
    
    created_at: datetime = field(default_factory=datetime.now)
    """When the task was created."""
    
    updated_at: datetime = field(default_factory=datetime.now)
    """When the task was last updated."""
    
    completed_at: Optional[datetime] = None
    """When the task was completed."""
    
    metadata: Dict[str, Any] = field(default_factory=dict)
    """Additional framework-specific metadata."""
    
    def __post_init__(self) -> None:
        """Validate task data after initialization."""
        if not self.id:
            raise ValueError("Task ID cannot be empty")
        if not self.name:
            raise ValueError("Task name cannot be empty")
    
    def can_start(self, completed_task_ids: List[str]) -> bool:
        """
        Check if this task can be started based on dependencies.
        
        Args:
            completed_task_ids: List of task IDs that have been completed
            
        Returns:
            True if all dependencies are satisfied
        """
        return all(dep in completed_task_ids for dep in self.dependencies)
    
    def mark_in_progress(self) -> None:
        """Mark the task as in progress."""
        if not self.status.can_transition_to(UnifiedStatus.IN_PROGRESS):
            raise ValueError(f"Cannot transition from {self.status} to IN_PROGRESS")
        self.status = UnifiedStatus.IN_PROGRESS
        self.updated_at = datetime.now()
    
    def mark_completed(self) -> None:
        """Mark the task as completed."""
        if self.status != UnifiedStatus.REVIEW:
            raise ValueError("Task must be in REVIEW status to mark as completed")
        self.status = UnifiedStatus.COMPLETED
        self.completed_at = datetime.now()
        self.updated_at = datetime.now()
    
    def mark_failed(self, reason: Optional[str] = None) -> None:
        """Mark the task as failed."""
        self.status = UnifiedStatus.FAILED
        self.updated_at = datetime.now()
        if reason:
            self.metadata["failure_reason"] = reason
    
    def submit_for_review(self) -> None:
        """Submit the task for review."""
        if self.status != UnifiedStatus.IN_PROGRESS:
            raise ValueError("Task must be IN_PROGRESS to submit for review")
        self.status = UnifiedStatus.REVIEW
        self.updated_at = datetime.now()
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert the task to a dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "status": self.status.value,
            "priority": self.priority,
            "dependencies": self.dependencies,
            "assignee": self.assignee,
            "estimated_hours": self.estimated_hours,
            "actual_hours": self.actual_hours,
            "tags": self.tags,
            "parallel": self.parallel,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "metadata": self.metadata,
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Task":
        """Create a Task from a dictionary."""
        return cls(
            id=data["id"],
            name=data["name"],
            description=data.get("description", ""),
            status=UnifiedStatus(data.get("status", "pending")),
            priority=data.get("priority", 0),
            dependencies=data.get("dependencies", []),
            assignee=data.get("assignee"),
            estimated_hours=data.get("estimated_hours"),
            actual_hours=data.get("actual_hours"),
            tags=data.get("tags", []),
            parallel=data.get("parallel", False),
            created_at=datetime.fromisoformat(data["created_at"]) if "created_at" in data else datetime.now(),
            updated_at=datetime.fromisoformat(data["updated_at"]) if "updated_at" in data else datetime.now(),
            completed_at=datetime.fromisoformat(data["completed_at"]) if data.get("completed_at") else None,
            metadata=data.get("metadata", {}),
        )
