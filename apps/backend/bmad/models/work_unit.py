"""
WorkUnit Model

Represents a collection of related tasks (e.g., Epic, Phase, Sprint).
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

from bmad.models.status import UnifiedStatus
from bmad.models.task import Task
from bmad.models.checkpoint import Checkpoint


@dataclass
class WorkUnit:
    """
    Represents a work unit - a collection of related tasks.
    
    Work units group tasks together for organization and tracking.
    They map to:
    - BMAD: Epic, Sprint, Phase
    - Native: Phase in implementation_plan
    - Spec-Kit: Feature section
    - Harness: Category in feature_list.json
    """
    
    id: str
    """Unique identifier for the work unit."""
    
    name: str
    """Short descriptive name for the work unit."""
    
    description: str = ""
    """Detailed description of the work unit scope."""
    
    status: UnifiedStatus = UnifiedStatus.PENDING
    """Current status of the work unit (derived from tasks)."""
    
    tasks: List[Task] = field(default_factory=list)
    """Tasks contained in this work unit."""
    
    checkpoints: List[Checkpoint] = field(default_factory=list)
    """Checkpoints/milestones for this work unit."""
    
    order: int = 0
    """Order/sequence number for sorting."""
    
    created_at: datetime = field(default_factory=datetime.now)
    """When the work unit was created."""
    
    started_at: Optional[datetime] = None
    """When work on this unit started."""
    
    completed_at: Optional[datetime] = None
    """When the work unit was completed."""
    
    metadata: Dict[str, Any] = field(default_factory=dict)
    """Additional framework-specific metadata."""
    
    def __post_init__(self) -> None:
        """Validate work unit data after initialization."""
        if not self.id:
            raise ValueError("WorkUnit ID cannot be empty")
        if not self.name:
            raise ValueError("WorkUnit name cannot be empty")
    
    def compute_status(self) -> UnifiedStatus:
        """
        Compute the work unit status based on task statuses.
        
        Returns:
            The computed status based on task states
        """
        if not self.tasks:
            return UnifiedStatus.PENDING
        
        statuses = [task.status for task in self.tasks]
        
        if all(s == UnifiedStatus.COMPLETED for s in statuses):
            return UnifiedStatus.COMPLETED
        if any(s == UnifiedStatus.FAILED for s in statuses):
            return UnifiedStatus.FAILED
        if any(s == UnifiedStatus.BLOCKED for s in statuses):
            return UnifiedStatus.BLOCKED
        if any(s == UnifiedStatus.IN_PROGRESS for s in statuses):
            return UnifiedStatus.IN_PROGRESS
        if any(s == UnifiedStatus.REVIEW for s in statuses):
            return UnifiedStatus.REVIEW
        
        return UnifiedStatus.PENDING
    
    def update_status(self) -> None:
        """Update the work unit status based on task statuses."""
        self.status = self.compute_status()
    
    def get_progress(self) -> float:
        """
        Get the completion progress as a percentage.
        
        Returns:
            Progress from 0.0 to 100.0
        """
        if not self.tasks:
            return 0.0
        
        completed = sum(1 for t in self.tasks if t.status == UnifiedStatus.COMPLETED)
        return (completed / len(self.tasks)) * 100.0
    
    def get_task_by_id(self, task_id: str) -> Optional[Task]:
        """Get a task by its ID."""
        for task in self.tasks:
            if task.id == task_id:
                return task
        return None
    
    def get_next_task(self) -> Optional[Task]:
        """
        Get the next task that can be started.
        
        Returns:
            The next actionable task, or None if all tasks are complete/blocked
        """
        completed_ids = [t.id for t in self.tasks if t.status == UnifiedStatus.COMPLETED]
        
        for task in sorted(self.tasks, key=lambda t: t.priority, reverse=True):
            if task.status == UnifiedStatus.PENDING and task.can_start(completed_ids):
                return task
        
        return None
    
    def get_parallel_tasks(self) -> List[Task]:
        """
        Get all tasks that can be executed in parallel.
        
        Returns:
            List of tasks that can start now and are marked as parallel
        """
        completed_ids = [t.id for t in self.tasks if t.status == UnifiedStatus.COMPLETED]
        
        return [
            task for task in self.tasks
            if task.status == UnifiedStatus.PENDING 
            and task.parallel 
            and task.can_start(completed_ids)
        ]
    
    def add_task(self, task: Task) -> None:
        """Add a task to the work unit."""
        self.tasks.append(task)
        self.update_status()
    
    def add_checkpoint(self, checkpoint: Checkpoint) -> None:
        """Add a checkpoint to the work unit."""
        self.checkpoints.append(checkpoint)
    
    def all_checkpoints_passed(self) -> bool:
        """Check if all checkpoints have passed."""
        return all(cp.is_passed() for cp in self.checkpoints)
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert the work unit to a dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "status": self.status.value,
            "tasks": [task.to_dict() for task in self.tasks],
            "checkpoints": [cp.to_dict() for cp in self.checkpoints],
            "order": self.order,
            "created_at": self.created_at.isoformat(),
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "metadata": self.metadata,
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "WorkUnit":
        """Create a WorkUnit from a dictionary."""
        return cls(
            id=data["id"],
            name=data["name"],
            description=data.get("description", ""),
            status=UnifiedStatus(data.get("status", "pending")),
            tasks=[Task.from_dict(t) for t in data.get("tasks", [])],
            checkpoints=[Checkpoint.from_dict(c) for c in data.get("checkpoints", [])],
            order=data.get("order", 0),
            created_at=datetime.fromisoformat(data["created_at"]) if "created_at" in data else datetime.now(),
            started_at=datetime.fromisoformat(data["started_at"]) if data.get("started_at") else None,
            completed_at=datetime.fromisoformat(data["completed_at"]) if data.get("completed_at") else None,
            metadata=data.get("metadata", {}),
        )
