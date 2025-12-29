"""
Native Xaheen Adapter

Adapter for translating between native Xaheen concepts and the unified model.
"""

from typing import Any, Dict, Optional

from bmad.adapters.base import FrameworkAdapter
from bmad.models.status import UnifiedStatus
from bmad.models.task import Task
from bmad.models.checkpoint import Checkpoint
from bmad.mapping import map_native_status, unified_to_native
from bmad.glossary import NATIVE_GLOSSARY


class NativeAdapter(FrameworkAdapter):
    """
    Adapter for native Xaheen workflow.
    
    Maps between native concepts (specs, subtasks, phases) and the unified model.
    """
    
    @property
    def name(self) -> str:
        return "native"
    
    @property
    def version(self) -> str:
        return "1.0.0"
    
    def to_unified_status(self, status: str) -> UnifiedStatus:
        """Convert native status to UnifiedStatus."""
        return map_native_status(status)
    
    def from_unified_status(self, status: UnifiedStatus) -> str:
        """Convert UnifiedStatus to native status."""
        return unified_to_native(status)
    
    def create_task(self, data: Dict[str, Any]) -> Task:
        """
        Create a Task from native subtask data.
        
        Expected data format (from implementation_plan.json):
        {
            "id": "subtask-1",
            "title": "Subtask title",
            "description": "What to do",
            "status": "pending|in_progress|completed|failed",
            "files": ["file1.py", "file2.py"],
            "priority": 1
        }
        """
        status_str = data.get("status", "pending")
        
        return Task(
            id=data.get("id", ""),
            name=data.get("title", data.get("name", "")),
            description=data.get("description", ""),
            status=self.to_unified_status(status_str),
            priority=data.get("priority", 0),
            dependencies=data.get("dependencies", []),
            tags=data.get("files", []),
            parallel=data.get("parallel", False),
            metadata={
                "files": data.get("files", []),
                "original_status": status_str,
                "phase_id": data.get("phase_id"),
            },
        )
    
    def export_task(self, task: Task) -> Dict[str, Any]:
        """Export a Task to native subtask format."""
        return {
            "id": task.id,
            "title": task.name,
            "description": task.description,
            "status": self.from_unified_status(task.status),
            "files": task.metadata.get("files", task.tags),
            "priority": task.priority,
            "dependencies": task.dependencies,
        }
    
    def create_checkpoint(self, data: Dict[str, Any]) -> Checkpoint:
        """
        Create a Checkpoint from native QA/review data.
        
        Expected data format:
        {
            "id": "qa-check-1",
            "name": "Code review",
            "category": "qa",
            "passed": false,
            "evidence": null
        }
        """
        passed = data.get("passed", False)
        status = UnifiedStatus.COMPLETED if passed else UnifiedStatus.PENDING
        
        return Checkpoint(
            id=data.get("id", ""),
            name=data.get("name", ""),
            description=data.get("description", ""),
            status=status,
            category=data.get("category", "functional"),
            validation_steps=data.get("steps", []),
            evidence=data.get("evidence"),
            metadata=data.get("metadata", {}),
        )
    
    def export_checkpoint(self, checkpoint: Checkpoint) -> Dict[str, Any]:
        """Export a Checkpoint to native format."""
        return {
            "id": checkpoint.id,
            "name": checkpoint.name,
            "description": checkpoint.description,
            "category": checkpoint.category,
            "passed": checkpoint.status == UnifiedStatus.COMPLETED,
            "steps": checkpoint.validation_steps,
            "evidence": checkpoint.evidence,
        }
    
    def get_glossary_term(self, term: str) -> Optional[str]:
        """Get the native term for a unified concept."""
        entry = NATIVE_GLOSSARY.get(term)
        return entry["term"] if entry else None
    
    def parse_implementation_plan(self, plan_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Parse a native implementation_plan.json into unified format.
        
        Args:
            plan_data: The implementation plan JSON data
            
        Returns:
            Dictionary with work_units containing tasks and checkpoints
        """
        work_units = []
        
        phases = plan_data.get("phases", [])
        for i, phase in enumerate(phases):
            tasks = []
            for subtask in phase.get("subtasks", []):
                subtask["phase_id"] = phase.get("id", f"phase-{i}")
                tasks.append(self.create_task(subtask))
            
            work_unit = {
                "id": phase.get("id", f"phase-{i}"),
                "name": phase.get("name", f"Phase {i + 1}"),
                "description": phase.get("description", ""),
                "order": i,
                "tasks": [t.to_dict() for t in tasks],
                "checkpoints": [],
            }
            work_units.append(work_unit)
        
        return {
            "id": plan_data.get("spec_id", "unknown"),
            "name": plan_data.get("feature_title", "Unknown Feature"),
            "status": plan_data.get("status", "pending"),
            "work_units": work_units,
            "metadata": {
                "planStatus": plan_data.get("planStatus"),
                "workflow_type": plan_data.get("workflow_type"),
            },
        }
    
    def export_implementation_plan(self, project_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Export unified project data to native implementation_plan.json format.
        
        Args:
            project_data: The unified project data
            
        Returns:
            Dictionary in implementation_plan.json format
        """
        phases = []
        
        for wu in project_data.get("work_units", []):
            subtasks = []
            for task_data in wu.get("tasks", []):
                task = Task.from_dict(task_data)
                subtasks.append(self.export_task(task))
            
            phase = {
                "id": wu["id"],
                "name": wu["name"],
                "description": wu.get("description", ""),
                "subtasks": subtasks,
            }
            phases.append(phase)
        
        return {
            "spec_id": project_data["id"],
            "feature_title": project_data["name"],
            "status": project_data.get("status", "pending"),
            "planStatus": project_data.get("metadata", {}).get("planStatus", "pending"),
            "phases": phases,
        }
