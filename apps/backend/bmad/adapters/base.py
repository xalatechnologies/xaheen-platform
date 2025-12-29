"""
Framework Adapter Base Class

Defines the abstract base class for framework adapters that translate
between BMAD concepts and native Xaheen concepts.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from bmad.models.status import UnifiedStatus
from bmad.models.task import Task
from bmad.models.checkpoint import Checkpoint
from bmad.models.work_unit import WorkUnit
from bmad.models.project import ProjectStatus


class FrameworkAdapter(ABC):
    """
    Abstract base class for framework adapters.
    
    Framework adapters provide a translation layer between different
    development methodologies (BMAD, native Xaheen, etc.) and
    the unified data model.
    """
    
    @property
    @abstractmethod
    def name(self) -> str:
        """Return the adapter name (e.g., 'bmad', 'native', 'spec-kit')."""
        pass
    
    @property
    @abstractmethod
    def version(self) -> str:
        """Return the adapter version."""
        pass
    
    @abstractmethod
    def to_unified_status(self, status: str) -> UnifiedStatus:
        """
        Convert a framework-specific status to UnifiedStatus.
        
        Args:
            status: The framework-specific status string
            
        Returns:
            The corresponding UnifiedStatus enum value
            
        Raises:
            ValueError: If the status cannot be mapped
        """
        pass
    
    @abstractmethod
    def from_unified_status(self, status: UnifiedStatus) -> str:
        """
        Convert a UnifiedStatus to a framework-specific status string.
        
        Args:
            status: The UnifiedStatus enum value
            
        Returns:
            The corresponding framework-specific status string
        """
        pass
    
    @abstractmethod
    def create_task(self, data: Dict[str, Any]) -> Task:
        """
        Create a Task from framework-specific data.
        
        Args:
            data: Dictionary containing task data in framework format
            
        Returns:
            A unified Task instance
        """
        pass
    
    @abstractmethod
    def export_task(self, task: Task) -> Dict[str, Any]:
        """
        Export a Task to framework-specific format.
        
        Args:
            task: The unified Task instance
            
        Returns:
            Dictionary containing task data in framework format
        """
        pass
    
    @abstractmethod
    def create_checkpoint(self, data: Dict[str, Any]) -> Checkpoint:
        """
        Create a Checkpoint from framework-specific data.
        
        Args:
            data: Dictionary containing checkpoint data in framework format
            
        Returns:
            A unified Checkpoint instance
        """
        pass
    
    @abstractmethod
    def export_checkpoint(self, checkpoint: Checkpoint) -> Dict[str, Any]:
        """
        Export a Checkpoint to framework-specific format.
        
        Args:
            checkpoint: The unified Checkpoint instance
            
        Returns:
            Dictionary containing checkpoint data in framework format
        """
        pass
    
    def create_work_unit(self, data: Dict[str, Any]) -> WorkUnit:
        """
        Create a WorkUnit from framework-specific data.
        
        Default implementation creates a WorkUnit directly.
        Override for custom behavior.
        
        Args:
            data: Dictionary containing work unit data
            
        Returns:
            A unified WorkUnit instance
        """
        return WorkUnit(
            id=data.get("id", ""),
            name=data.get("name", ""),
            description=data.get("description", ""),
            status=self.to_unified_status(data.get("status", "pending")),
            tasks=[self.create_task(t) for t in data.get("tasks", [])],
            checkpoints=[self.create_checkpoint(c) for c in data.get("checkpoints", [])],
            metadata=data.get("metadata", {}),
        )
    
    def export_work_unit(self, work_unit: WorkUnit) -> Dict[str, Any]:
        """
        Export a WorkUnit to framework-specific format.
        
        Default implementation exports WorkUnit directly.
        Override for custom behavior.
        
        Args:
            work_unit: The unified WorkUnit instance
            
        Returns:
            Dictionary containing work unit data in framework format
        """
        return {
            "id": work_unit.id,
            "name": work_unit.name,
            "description": work_unit.description,
            "status": self.from_unified_status(work_unit.status),
            "tasks": [self.export_task(t) for t in work_unit.tasks],
            "checkpoints": [self.export_checkpoint(c) for c in work_unit.checkpoints],
            "metadata": work_unit.metadata,
        }
    
    def get_glossary_term(self, term: str) -> Optional[str]:
        """
        Get the framework-specific term for a unified concept.
        
        Override to provide framework-specific terminology.
        
        Args:
            term: The unified term
            
        Returns:
            The framework-specific term, or None if not found
        """
        return None
    
    def validate_data(self, data: Dict[str, Any], schema: str) -> List[str]:
        """
        Validate data against a schema.
        
        Override to provide custom validation.
        
        Args:
            data: The data to validate
            schema: The schema name (e.g., 'task', 'checkpoint')
            
        Returns:
            List of validation error messages (empty if valid)
        """
        return []
