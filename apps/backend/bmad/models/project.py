"""
ProjectStatus Model

Represents the overall status of a project with all its work units.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

from bmad.models.status import UnifiedStatus
from bmad.models.work_unit import WorkUnit


@dataclass
class ProjectStatus:
    """
    Represents the overall status of a project.
    
    ProjectStatus aggregates work units and provides project-level
    metrics and status tracking.
    """
    
    id: str
    """Unique identifier for the project."""
    
    name: str
    """Project name."""
    
    description: str = ""
    """Project description."""
    
    status: UnifiedStatus = UnifiedStatus.PENDING
    """Overall project status (derived from work units)."""
    
    work_units: List[WorkUnit] = field(default_factory=list)
    """Work units (phases, epics, sprints) in this project."""
    
    current_phase: Optional[str] = None
    """ID of the current active phase/work unit."""
    
    track: str = "bmad"
    """Development track: 'quick', 'bmad', 'enterprise'."""
    
    created_at: datetime = field(default_factory=datetime.now)
    """When the project was created."""
    
    updated_at: datetime = field(default_factory=datetime.now)
    """When the project was last updated."""
    
    metadata: Dict[str, Any] = field(default_factory=dict)
    """Additional project metadata."""
    
    def __post_init__(self) -> None:
        """Validate project data after initialization."""
        if not self.id:
            raise ValueError("Project ID cannot be empty")
        if not self.name:
            raise ValueError("Project name cannot be empty")
    
    def compute_status(self) -> UnifiedStatus:
        """
        Compute the project status based on work unit statuses.
        
        Returns:
            The computed status based on work unit states
        """
        if not self.work_units:
            return UnifiedStatus.PENDING
        
        statuses = [wu.status for wu in self.work_units]
        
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
        """Update the project status based on work unit statuses."""
        for wu in self.work_units:
            wu.update_status()
        self.status = self.compute_status()
        self.updated_at = datetime.now()
    
    def get_progress(self) -> float:
        """
        Get the overall completion progress as a percentage.
        
        Returns:
            Progress from 0.0 to 100.0
        """
        if not self.work_units:
            return 0.0
        
        total_tasks = sum(len(wu.tasks) for wu in self.work_units)
        if total_tasks == 0:
            return 0.0
        
        completed_tasks = sum(
            sum(1 for t in wu.tasks if t.status == UnifiedStatus.COMPLETED)
            for wu in self.work_units
        )
        
        return (completed_tasks / total_tasks) * 100.0
    
    def get_current_work_unit(self) -> Optional[WorkUnit]:
        """Get the current active work unit."""
        if self.current_phase:
            for wu in self.work_units:
                if wu.id == self.current_phase:
                    return wu
        
        for wu in sorted(self.work_units, key=lambda x: x.order):
            if wu.status in [UnifiedStatus.PENDING, UnifiedStatus.IN_PROGRESS]:
                return wu
        
        return None
    
    def get_work_unit_by_id(self, work_unit_id: str) -> Optional[WorkUnit]:
        """Get a work unit by its ID."""
        for wu in self.work_units:
            if wu.id == work_unit_id:
                return wu
        return None
    
    def get_all_tasks(self) -> List:
        """Get all tasks across all work units."""
        tasks = []
        for wu in self.work_units:
            tasks.extend(wu.tasks)
        return tasks
    
    def get_task_count(self) -> Dict[str, int]:
        """
        Get task counts by status.
        
        Returns:
            Dictionary with status names as keys and counts as values
        """
        counts: Dict[str, int] = {status.value: 0 for status in UnifiedStatus}
        
        for wu in self.work_units:
            for task in wu.tasks:
                counts[task.status.value] += 1
        
        return counts
    
    def add_work_unit(self, work_unit: WorkUnit) -> None:
        """Add a work unit to the project."""
        self.work_units.append(work_unit)
        self.update_status()
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert the project status to a dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "status": self.status.value,
            "work_units": [wu.to_dict() for wu in self.work_units],
            "current_phase": self.current_phase,
            "track": self.track,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "metadata": self.metadata,
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ProjectStatus":
        """Create a ProjectStatus from a dictionary."""
        return cls(
            id=data["id"],
            name=data["name"],
            description=data.get("description", ""),
            status=UnifiedStatus(data.get("status", "pending")),
            work_units=[WorkUnit.from_dict(wu) for wu in data.get("work_units", [])],
            current_phase=data.get("current_phase"),
            track=data.get("track", "bmad"),
            created_at=datetime.fromisoformat(data["created_at"]) if "created_at" in data else datetime.now(),
            updated_at=datetime.fromisoformat(data["updated_at"]) if "updated_at" in data else datetime.now(),
            metadata=data.get("metadata", {}),
        )
