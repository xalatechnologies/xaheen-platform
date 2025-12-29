"""
BMAD Integration Service

Bridges the BMAD adapter infrastructure with the existing Xaheen workflow.
Provides track selection, agent role management, and plan conversion.
"""

import json
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Dict, List, Optional

from bmad.adapters.factory import get_adapter, register_adapter
from bmad.adapters.native import NativeAdapter
from bmad.adapters.bmad_adapter import BMADAdapter
from bmad.models.status import UnifiedStatus
from bmad.models.project import ProjectStatus
from bmad.models.work_unit import WorkUnit
from bmad.mapping import map_native_status, unified_to_native


class Track(Enum):
    """Development tracks based on project complexity."""
    QUICK = "quick"
    BMAD = "bmad"
    ENTERPRISE = "enterprise"


class AgentRole(Enum):
    """Specialized agent roles from BMAD-METHOD."""
    PM = "pm"
    ARCHITECT = "architect"
    DEVELOPER = "developer"
    UX_DESIGNER = "ux_designer"
    QA = "qa"
    BMAD_MASTER = "bmad_master"


@dataclass
class AgentConfig:
    """Configuration for a specialized agent."""
    role: AgentRole
    prompt_file: str
    description: str
    capabilities: List[str] = field(default_factory=list)
    thinking_level: str = "medium"


AGENT_CONFIGS: Dict[AgentRole, AgentConfig] = {
    AgentRole.PM: AgentConfig(
        role=AgentRole.PM,
        prompt_file="pm_agent.md",
        description="Product Manager - Defines vision, requirements, and priorities",
        capabilities=["requirements_gathering", "stakeholder_analysis", "roadmap_planning"],
        thinking_level="high",
    ),
    AgentRole.ARCHITECT: AgentConfig(
        role=AgentRole.ARCHITECT,
        prompt_file="architect_agent.md",
        description="Architect - Designs system architecture and technical approach",
        capabilities=["architecture_design", "tech_stack_selection", "api_design"],
        thinking_level="high",
    ),
    AgentRole.DEVELOPER: AgentConfig(
        role=AgentRole.DEVELOPER,
        prompt_file="coder.md",
        description="Developer - Implements features and fixes bugs",
        capabilities=["code_implementation", "debugging", "refactoring"],
        thinking_level="medium",
    ),
    AgentRole.UX_DESIGNER: AgentConfig(
        role=AgentRole.UX_DESIGNER,
        prompt_file="ux_agent.md",
        description="UX Designer - Designs user interfaces and experiences",
        capabilities=["ui_design", "user_flows", "accessibility"],
        thinking_level="medium",
    ),
    AgentRole.QA: AgentConfig(
        role=AgentRole.QA,
        prompt_file="qa_reviewer.md",
        description="QA Engineer - Reviews code and ensures quality",
        capabilities=["code_review", "testing", "quality_assurance"],
        thinking_level="medium",
    ),
    AgentRole.BMAD_MASTER: AgentConfig(
        role=AgentRole.BMAD_MASTER,
        prompt_file="bmad_master.md",
        description="BMAD Master - Orchestrates workflow and routes to specialists",
        capabilities=["workflow_orchestration", "task_routing", "progress_tracking"],
        thinking_level="high",
    ),
}


@dataclass
class TrackConfig:
    """Configuration for a development track."""
    track: Track
    min_stories: int
    max_stories: Optional[int]
    required_artifacts: List[str]
    recommended_agents: List[AgentRole]
    description: str


TRACK_CONFIGS: Dict[Track, TrackConfig] = {
    Track.QUICK: TrackConfig(
        track=Track.QUICK,
        min_stories=1,
        max_stories=15,
        required_artifacts=["tech_spec"],
        recommended_agents=[AgentRole.DEVELOPER],
        description="Lightweight track for small features (1-15 tasks)",
    ),
    Track.BMAD: TrackConfig(
        track=Track.BMAD,
        min_stories=10,
        max_stories=50,
        required_artifacts=["prd", "architecture", "spec"],
        recommended_agents=[AgentRole.PM, AgentRole.ARCHITECT, AgentRole.DEVELOPER, AgentRole.QA],
        description="Standard track for medium features (10-50 tasks)",
    ),
    Track.ENTERPRISE: TrackConfig(
        track=Track.ENTERPRISE,
        min_stories=30,
        max_stories=None,
        required_artifacts=["prd", "architecture", "security_spec", "test_strategy", "devops_spec"],
        recommended_agents=[
            AgentRole.PM, AgentRole.ARCHITECT, AgentRole.DEVELOPER, 
            AgentRole.UX_DESIGNER, AgentRole.QA, AgentRole.BMAD_MASTER
        ],
        description="Comprehensive track for large features (30+ tasks)",
    ),
}


class BMADIntegrationService:
    """
    Service for integrating BMAD concepts with the Xaheen workflow.
    
    Provides:
    - Track selection based on task complexity
    - Agent role management
    - Implementation plan conversion
    - Status synchronization
    """
    
    def __init__(self, project_dir: Path):
        self.project_dir = Path(project_dir)
        self._ensure_adapters_registered()
        self._current_track: Optional[Track] = None
        self._selected_agents: List[AgentRole] = []
    
    def _ensure_adapters_registered(self) -> None:
        """Ensure adapters are registered."""
        try:
            register_adapter("native", NativeAdapter)
        except ValueError:
            pass
        try:
            register_adapter("bmad", BMADAdapter)
        except ValueError:
            pass
    
    def determine_track(self, task_count: int) -> Track:
        """
        Determine the appropriate track based on task count.
        
        Args:
            task_count: Number of estimated tasks/stories
            
        Returns:
            The recommended Track
        """
        if task_count <= 15:
            return Track.QUICK
        elif task_count <= 50:
            return Track.BMAD
        else:
            return Track.ENTERPRISE
    
    def set_track(self, track: Track) -> TrackConfig:
        """
        Set the development track for the current project.
        
        Args:
            track: The Track to use
            
        Returns:
            The TrackConfig for the selected track
        """
        self._current_track = track
        config = TRACK_CONFIGS[track]
        self._selected_agents = config.recommended_agents.copy()
        return config
    
    def get_current_track(self) -> Optional[Track]:
        """Get the currently selected track."""
        return self._current_track
    
    def get_track_config(self, track: Track) -> TrackConfig:
        """Get configuration for a specific track."""
        return TRACK_CONFIGS[track]
    
    def select_agents(self, roles: List[AgentRole]) -> List[AgentConfig]:
        """
        Select which agent roles to use.
        
        Args:
            roles: List of AgentRole to use
            
        Returns:
            List of AgentConfig for the selected roles
        """
        self._selected_agents = roles
        return [AGENT_CONFIGS[role] for role in roles]
    
    def get_selected_agents(self) -> List[AgentConfig]:
        """Get configurations for currently selected agents."""
        return [AGENT_CONFIGS[role] for role in self._selected_agents]
    
    def get_agent_for_task(self, task_type: str) -> Optional[AgentConfig]:
        """
        Get the appropriate agent for a task type.
        
        Args:
            task_type: Type of task (e.g., 'requirements', 'architecture', 'implementation')
            
        Returns:
            AgentConfig for the appropriate agent, or None
        """
        task_to_role = {
            "requirements": AgentRole.PM,
            "vision": AgentRole.PM,
            "roadmap": AgentRole.PM,
            "architecture": AgentRole.ARCHITECT,
            "design": AgentRole.ARCHITECT,
            "api": AgentRole.ARCHITECT,
            "implementation": AgentRole.DEVELOPER,
            "coding": AgentRole.DEVELOPER,
            "bugfix": AgentRole.DEVELOPER,
            "ui": AgentRole.UX_DESIGNER,
            "ux": AgentRole.UX_DESIGNER,
            "review": AgentRole.QA,
            "testing": AgentRole.QA,
            "qa": AgentRole.QA,
            "orchestration": AgentRole.BMAD_MASTER,
        }
        
        role = task_to_role.get(task_type.lower())
        if role and role in self._selected_agents:
            return AGENT_CONFIGS[role]
        
        if AgentRole.DEVELOPER in self._selected_agents:
            return AGENT_CONFIGS[AgentRole.DEVELOPER]
        
        return None
    
    def parse_implementation_plan(self, spec_dir: Path) -> Optional[ProjectStatus]:
        """
        Parse an implementation_plan.json into unified ProjectStatus.
        
        Args:
            spec_dir: Directory containing implementation_plan.json
            
        Returns:
            ProjectStatus instance, or None if plan doesn't exist
        """
        plan_path = spec_dir / "implementation_plan.json"
        if not plan_path.exists():
            return None
        
        with open(plan_path) as f:
            plan_data = json.load(f)
        
        adapter = get_adapter("native")
        if not adapter:
            return None
        
        native_adapter = adapter
        if hasattr(native_adapter, 'parse_implementation_plan'):
            unified_data = native_adapter.parse_implementation_plan(plan_data)
            return ProjectStatus.from_dict(unified_data)
        
        return None
    
    def export_to_implementation_plan(
        self, 
        project_status: ProjectStatus, 
        spec_dir: Path
    ) -> Path:
        """
        Export a ProjectStatus to implementation_plan.json format.
        
        Args:
            project_status: The unified ProjectStatus
            spec_dir: Directory to write the plan to
            
        Returns:
            Path to the written implementation_plan.json
        """
        adapter = get_adapter("native")
        if not adapter:
            raise ValueError("Native adapter not registered")
        
        native_adapter = adapter
        if hasattr(native_adapter, 'export_implementation_plan'):
            plan_data = native_adapter.export_implementation_plan(project_status.to_dict())
        else:
            plan_data = project_status.to_dict()
        
        plan_path = spec_dir / "implementation_plan.json"
        with open(plan_path, 'w') as f:
            json.dump(plan_data, f, indent=2)
        
        return plan_path
    
    def sync_status_from_plan(self, spec_dir: Path) -> Dict[str, UnifiedStatus]:
        """
        Read implementation_plan.json and return unified statuses.
        
        Args:
            spec_dir: Directory containing implementation_plan.json
            
        Returns:
            Dictionary mapping task IDs to UnifiedStatus
        """
        plan_path = spec_dir / "implementation_plan.json"
        if not plan_path.exists():
            return {}
        
        with open(plan_path) as f:
            plan_data = json.load(f)
        
        statuses = {}
        
        for phase in plan_data.get("phases", []):
            for subtask in phase.get("subtasks", []):
                task_id = subtask.get("id", "")
                status_str = subtask.get("status", "pending")
                try:
                    statuses[task_id] = map_native_status(status_str)
                except ValueError:
                    statuses[task_id] = UnifiedStatus.PENDING
        
        return statuses
    
    def update_task_status(
        self, 
        spec_dir: Path, 
        task_id: str, 
        status: UnifiedStatus
    ) -> bool:
        """
        Update a task's status in implementation_plan.json.
        
        Args:
            spec_dir: Directory containing implementation_plan.json
            task_id: ID of the task to update
            status: New UnifiedStatus
            
        Returns:
            True if update was successful
        """
        plan_path = spec_dir / "implementation_plan.json"
        if not plan_path.exists():
            return False
        
        with open(plan_path) as f:
            plan_data = json.load(f)
        
        native_status = unified_to_native(status)
        updated = False
        
        for phase in plan_data.get("phases", []):
            for subtask in phase.get("subtasks", []):
                if subtask.get("id") == task_id:
                    subtask["status"] = native_status
                    updated = True
                    break
            if updated:
                break
        
        if updated:
            with open(plan_path, 'w') as f:
                json.dump(plan_data, f, indent=2)
        
        return updated
    
    def get_progress_summary(self, spec_dir: Path) -> Dict[str, Any]:
        """
        Get a summary of progress for a spec.
        
        Args:
            spec_dir: Directory containing implementation_plan.json
            
        Returns:
            Dictionary with progress statistics
        """
        statuses = self.sync_status_from_plan(spec_dir)
        
        if not statuses:
            return {
                "total": 0,
                "completed": 0,
                "in_progress": 0,
                "pending": 0,
                "failed": 0,
                "progress_percent": 0.0,
            }
        
        total = len(statuses)
        completed = sum(1 for s in statuses.values() if s == UnifiedStatus.COMPLETED)
        in_progress = sum(1 for s in statuses.values() if s == UnifiedStatus.IN_PROGRESS)
        failed = sum(1 for s in statuses.values() if s == UnifiedStatus.FAILED)
        pending = total - completed - in_progress - failed
        
        return {
            "total": total,
            "completed": completed,
            "in_progress": in_progress,
            "pending": pending,
            "failed": failed,
            "progress_percent": (completed / total * 100) if total > 0 else 0.0,
        }
    
    def to_config_dict(self) -> Dict[str, Any]:
        """Export current configuration to a dictionary."""
        return {
            "track": self._current_track.value if self._current_track else None,
            "selected_agents": [role.value for role in self._selected_agents],
            "project_dir": str(self.project_dir),
        }
    
    @classmethod
    def from_config_dict(cls, config: Dict[str, Any]) -> "BMADIntegrationService":
        """Create a service instance from a configuration dictionary."""
        service = cls(Path(config["project_dir"]))
        
        if config.get("track"):
            service.set_track(Track(config["track"]))
        
        if config.get("selected_agents"):
            service.select_agents([AgentRole(r) for r in config["selected_agents"]])
        
        return service


def get_available_tracks() -> List[Dict[str, Any]]:
    """Get list of available tracks for UI display."""
    return [
        {
            "id": config.track.value,
            "name": config.track.name,
            "description": config.description,
            "min_stories": config.min_stories,
            "max_stories": config.max_stories,
            "required_artifacts": config.required_artifacts,
        }
        for config in TRACK_CONFIGS.values()
    ]


def get_available_agents() -> List[Dict[str, Any]]:
    """Get list of available agent roles for UI display."""
    return [
        {
            "id": config.role.value,
            "name": config.role.name,
            "description": config.description,
            "capabilities": config.capabilities,
            "prompt_file": config.prompt_file,
        }
        for config in AGENT_CONFIGS.values()
    ]
