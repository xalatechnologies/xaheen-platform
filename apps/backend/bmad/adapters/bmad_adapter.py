"""
BMAD Method Adapter

Adapter for translating between BMAD-METHOD concepts and the unified model.
"""

from typing import Any, Dict, List, Optional

from bmad.adapters.base import FrameworkAdapter
from bmad.models.status import UnifiedStatus
from bmad.models.task import Task
from bmad.models.checkpoint import Checkpoint
from bmad.mapping import map_bmad_status, unified_to_bmad
from bmad.glossary import BMAD_GLOSSARY


class BMADAdapter(FrameworkAdapter):
    """
    Adapter for BMAD-METHOD workflow.
    
    Maps between BMAD concepts (epics, stories, sprints) and the unified model.
    """
    
    @property
    def name(self) -> str:
        return "bmad"
    
    @property
    def version(self) -> str:
        return "1.0.0"
    
    def to_unified_status(self, status: str) -> UnifiedStatus:
        """Convert BMAD status to UnifiedStatus."""
        return map_bmad_status(status)
    
    def from_unified_status(self, status: UnifiedStatus) -> str:
        """Convert UnifiedStatus to BMAD status."""
        return unified_to_bmad(status)
    
    def create_task(self, data: Dict[str, Any]) -> Task:
        """
        Create a Task from BMAD story/task data.
        
        Expected data format (BMAD story):
        {
            "id": "STORY-001",
            "title": "Story title",
            "description": "As a user, I want...",
            "status": "todo|in_progress|review|done",
            "story_points": 3,
            "acceptance_criteria": ["AC1", "AC2"],
            "epic_id": "EPIC-001",
            "sprint_id": "SPRINT-001"
        }
        """
        status_str = data.get("status", "todo")
        
        return Task(
            id=data.get("id", ""),
            name=data.get("title", data.get("name", "")),
            description=data.get("description", ""),
            status=self.to_unified_status(status_str),
            priority=data.get("priority", data.get("story_points", 0)),
            dependencies=data.get("dependencies", data.get("blocked_by", [])),
            tags=data.get("labels", []),
            parallel=data.get("can_parallel", False),
            estimated_hours=self._story_points_to_hours(data.get("story_points")),
            metadata={
                "story_points": data.get("story_points"),
                "acceptance_criteria": data.get("acceptance_criteria", []),
                "epic_id": data.get("epic_id"),
                "sprint_id": data.get("sprint_id"),
                "original_status": status_str,
            },
        )
    
    def export_task(self, task: Task) -> Dict[str, Any]:
        """Export a Task to BMAD story format."""
        return {
            "id": task.id,
            "title": task.name,
            "description": task.description,
            "status": self.from_unified_status(task.status),
            "story_points": task.metadata.get("story_points", self._hours_to_story_points(task.estimated_hours)),
            "acceptance_criteria": task.metadata.get("acceptance_criteria", []),
            "epic_id": task.metadata.get("epic_id"),
            "sprint_id": task.metadata.get("sprint_id"),
            "dependencies": task.dependencies,
            "labels": task.tags,
            "can_parallel": task.parallel,
        }
    
    def create_checkpoint(self, data: Dict[str, Any]) -> Checkpoint:
        """
        Create a Checkpoint from BMAD milestone/gate data.
        
        Expected data format:
        {
            "id": "GATE-001",
            "name": "Sprint Review",
            "type": "sprint_review|demo|qa_gate",
            "criteria": ["All stories done", "Tests passing"],
            "passed": false
        }
        """
        passed = data.get("passed", False)
        status = UnifiedStatus.COMPLETED if passed else UnifiedStatus.PENDING
        
        return Checkpoint(
            id=data.get("id", ""),
            name=data.get("name", ""),
            description=data.get("description", ""),
            status=status,
            category=data.get("type", "functional"),
            validation_steps=data.get("criteria", []),
            evidence=data.get("evidence"),
            reviewer=data.get("reviewer"),
            metadata={
                "gate_type": data.get("type"),
                "sprint_id": data.get("sprint_id"),
            },
        )
    
    def export_checkpoint(self, checkpoint: Checkpoint) -> Dict[str, Any]:
        """Export a Checkpoint to BMAD gate format."""
        return {
            "id": checkpoint.id,
            "name": checkpoint.name,
            "description": checkpoint.description,
            "type": checkpoint.metadata.get("gate_type", checkpoint.category),
            "criteria": checkpoint.validation_steps,
            "passed": checkpoint.status == UnifiedStatus.COMPLETED,
            "evidence": checkpoint.evidence,
            "reviewer": checkpoint.reviewer,
        }
    
    def get_glossary_term(self, term: str) -> Optional[str]:
        """Get the BMAD term for a unified concept."""
        entry = BMAD_GLOSSARY.get(term)
        return entry["term"] if entry else None
    
    def determine_track(self, story_count: int) -> str:
        """
        Determine the appropriate BMAD track based on story count.
        
        Args:
            story_count: Number of stories/tasks in the project
            
        Returns:
            Track name: 'quick', 'bmad', or 'enterprise'
        """
        if story_count <= 15:
            return "quick"
        elif story_count <= 50:
            return "bmad"
        else:
            return "enterprise"
    
    def get_required_artifacts(self, track: str) -> List[str]:
        """
        Get required artifacts for a BMAD track.
        
        Args:
            track: The track name ('quick', 'bmad', 'enterprise')
            
        Returns:
            List of required artifact names
        """
        artifacts = {
            "quick": ["tech_spec"],
            "bmad": ["prd", "architecture", "epics", "stories"],
            "enterprise": [
                "prd", "architecture", "security_spec", 
                "devops_spec", "test_strategy", "epics", "stories"
            ],
        }
        return artifacts.get(track, artifacts["bmad"])
    
    def _story_points_to_hours(self, points: Optional[int]) -> Optional[float]:
        """Convert story points to estimated hours (fibonacci-based)."""
        if points is None:
            return None
        
        point_hours = {1: 2, 2: 4, 3: 8, 5: 16, 8: 24, 13: 40, 21: 60}
        return point_hours.get(points, points * 4.0)
    
    def _hours_to_story_points(self, hours: Optional[float]) -> Optional[int]:
        """Convert hours to story points (approximate)."""
        if hours is None:
            return None
        
        if hours <= 2:
            return 1
        elif hours <= 4:
            return 2
        elif hours <= 8:
            return 3
        elif hours <= 16:
            return 5
        elif hours <= 24:
            return 8
        elif hours <= 40:
            return 13
        else:
            return 21
