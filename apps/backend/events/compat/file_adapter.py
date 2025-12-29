"""
File Event Adapter
==================

Backward compatibility adapter that writes events to implementation_plan.json
and other local files. This ensures the existing file-based workflow continues
to work while events are also persisted to Supabase.

The adapter listens for SUBTASK_* and BUILD_* events and updates the
implementation_plan.json file accordingly.
"""

import json
import logging
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional

from ..handlers.base import AsyncEventHandler
from ..types import Event, EventType

logger = logging.getLogger(__name__)


@dataclass
class FileAdapterConfig:
    """Configuration for the file adapter."""
    spec_dir: Optional[Path] = None
    project_dir: Optional[Path] = None
    plan_filename: str = "implementation_plan.json"
    event_log_filename: str = "event_log.jsonl"
    enable_event_log: bool = True
    enable_plan_updates: bool = True


class FileEventAdapter:
    """
    Adapter that writes events to local files for backward compatibility.

    This adapter:
    1. Updates implementation_plan.json when subtask events occur
    2. Appends events to a local event_log.jsonl file for debugging
    3. Maintains compatibility with the existing file-based workflow
    """

    def __init__(self, config: FileAdapterConfig):
        self.config = config
        self._plan_path: Optional[Path] = None
        self._event_log_path: Optional[Path] = None

        if config.spec_dir:
            self._plan_path = config.spec_dir / config.plan_filename
            self._event_log_path = config.spec_dir / config.event_log_filename

    def set_spec_dir(self, spec_dir: Path) -> None:
        """Set the spec directory for file operations."""
        self.config.spec_dir = spec_dir
        self._plan_path = spec_dir / self.config.plan_filename
        self._event_log_path = spec_dir / self.config.event_log_filename

    async def handle_event(self, event: Event) -> None:
        """
        Handle an event by writing to local files.

        Args:
            event: The event to handle.
        """
        # Append to event log
        if self.config.enable_event_log:
            await self._append_to_event_log(event)

        # Update plan for subtask events
        if self.config.enable_plan_updates:
            await self._update_plan_for_event(event)

    async def _append_to_event_log(self, event: Event) -> None:
        """Append event to local JSONL log file."""
        if not self._event_log_path:
            return

        try:
            self._event_log_path.parent.mkdir(parents=True, exist_ok=True)

            with open(self._event_log_path, "a", encoding="utf-8") as f:
                f.write(json.dumps(event.to_dict(), ensure_ascii=False) + "\n")

        except Exception as e:
            logger.warning(f"Failed to append to event log: {e}")

    async def _update_plan_for_event(self, event: Event) -> None:
        """Update implementation_plan.json based on event type."""
        if not self._plan_path or not self._plan_path.exists():
            return

        event_type = event.type

        # Handle subtask events
        if event_type.startswith("subtask:"):
            await self._handle_subtask_event(event)
        # Handle build events
        elif event_type.startswith("build:"):
            await self._handle_build_event(event)
        # Handle QA events
        elif event_type.startswith("qa:"):
            await self._handle_qa_event(event)

    async def _handle_subtask_event(self, event: Event) -> None:
        """Update plan for subtask status changes."""
        if not self._plan_path:
            return

        payload = event.payload
        subtask_id = payload.get("subtask_id")

        if not subtask_id:
            return

        try:
            # Load current plan
            with open(self._plan_path, "r", encoding="utf-8") as f:
                plan_data = json.load(f)

            # Find and update the subtask
            updated = False
            for phase in plan_data.get("phases", []):
                for subtask in phase.get("subtasks", []):
                    if subtask.get("id") == subtask_id:
                        # Map event type to status
                        if event.type == EventType.SUBTASK_STARTED.value:
                            subtask["status"] = "in_progress"
                            subtask["started_at"] = datetime.utcnow().isoformat()
                        elif event.type == EventType.SUBTASK_COMPLETED.value:
                            subtask["status"] = "completed"
                            subtask["completed_at"] = datetime.utcnow().isoformat()
                            if payload.get("result"):
                                subtask["result"] = payload["result"]
                        elif event.type == EventType.SUBTASK_FAILED.value:
                            subtask["status"] = "failed"
                            subtask["completed_at"] = datetime.utcnow().isoformat()
                            if payload.get("error"):
                                subtask["error"] = payload["error"]
                        elif event.type == EventType.SUBTASK_SKIPPED.value:
                            subtask["status"] = "skipped"
                            if payload.get("reason"):
                                subtask["skip_reason"] = payload["reason"]

                        updated = True
                        break

                if updated:
                    break

            if updated:
                # Update plan metadata
                plan_data["updated_at"] = datetime.utcnow().isoformat()

                # Update overall status based on subtask completion
                self._update_plan_status(plan_data)

                # Save back
                with open(self._plan_path, "w", encoding="utf-8") as f:
                    json.dump(plan_data, f, indent=2, ensure_ascii=False)

                logger.debug(f"Updated plan for subtask {subtask_id}")

        except Exception as e:
            logger.error(f"Failed to update plan for subtask event: {e}")

    async def _handle_build_event(self, event: Event) -> None:
        """Update plan for build status changes."""
        if not self._plan_path:
            return

        try:
            with open(self._plan_path, "r", encoding="utf-8") as f:
                plan_data = json.load(f)

            if event.type == EventType.BUILD_STARTED.value:
                plan_data["status"] = "in_progress"
                plan_data["planStatus"] = "in_progress"
            elif event.type == EventType.BUILD_COMPLETED.value:
                plan_data["status"] = "ai_review"
                plan_data["planStatus"] = "review"
            elif event.type == EventType.BUILD_FAILED.value:
                # Keep in_progress on failure so it can be retried
                plan_data["status"] = "in_progress"
                if event.payload.get("error"):
                    plan_data["recoveryNote"] = event.payload["error"]
            elif event.type == EventType.BUILD_PAUSED.value:
                plan_data["status"] = "in_progress"
                if event.payload.get("reason"):
                    plan_data["recoveryNote"] = f"Paused: {event.payload['reason']}"

            plan_data["updated_at"] = datetime.utcnow().isoformat()

            with open(self._plan_path, "w", encoding="utf-8") as f:
                json.dump(plan_data, f, indent=2, ensure_ascii=False)

            logger.debug(f"Updated plan for build event: {event.type}")

        except Exception as e:
            logger.error(f"Failed to update plan for build event: {e}")

    async def _handle_qa_event(self, event: Event) -> None:
        """Update plan for QA status changes."""
        if not self._plan_path:
            return

        try:
            with open(self._plan_path, "r", encoding="utf-8") as f:
                plan_data = json.load(f)

            if event.type == EventType.QA_PASSED.value:
                plan_data["qa_signoff"] = {
                    "status": "approved",
                    "timestamp": datetime.utcnow().isoformat(),
                    "agent_id": event.agent_id,
                }
                plan_data["status"] = "human_review"
                plan_data["planStatus"] = "review"
            elif event.type == EventType.QA_FAILED.value:
                plan_data["qa_signoff"] = {
                    "status": "rejected",
                    "timestamp": datetime.utcnow().isoformat(),
                    "agent_id": event.agent_id,
                    "issues": event.payload.get("issues", []),
                }
                plan_data["status"] = "in_progress"
                plan_data["planStatus"] = "in_progress"

            plan_data["updated_at"] = datetime.utcnow().isoformat()

            with open(self._plan_path, "w", encoding="utf-8") as f:
                json.dump(plan_data, f, indent=2, ensure_ascii=False)

            logger.debug(f"Updated plan for QA event: {event.type}")

        except Exception as e:
            logger.error(f"Failed to update plan for QA event: {e}")

    def _update_plan_status(self, plan_data: Dict[str, object]) -> None:
        """Update overall plan status based on subtask completion."""
        phases = plan_data.get("phases", [])
        if not phases:
            return

        all_subtasks = []
        for phase in phases:
            all_subtasks.extend(phase.get("subtasks", []))

        if not all_subtasks:
            return

        completed = sum(1 for s in all_subtasks if s.get("status") == "completed")
        failed = sum(1 for s in all_subtasks if s.get("status") == "failed")
        in_progress = sum(1 for s in all_subtasks if s.get("status") == "in_progress")
        total = len(all_subtasks)

        if completed == total:
            plan_data["status"] = "ai_review"
            plan_data["planStatus"] = "review"
        elif failed > 0 or in_progress > 0 or completed > 0:
            plan_data["status"] = "in_progress"
            plan_data["planStatus"] = "in_progress"
        else:
            plan_data["status"] = "backlog"
            plan_data["planStatus"] = "pending"


class PlanFileHandler(AsyncEventHandler):
    """
    Event handler that updates implementation_plan.json.

    This handler wraps FileEventAdapter for use with the EventBus.
    """

    patterns = [
        "subtask:*",
        "build:*",
        "qa:*",
    ]
    priority = 10  # High priority - run early to update files

    def __init__(self, adapter: FileEventAdapter):
        super().__init__()
        self.adapter = adapter

    async def handle_async(self, event: Event) -> None:
        """Handle event by delegating to file adapter."""
        await self.adapter.handle_event(event)


def create_file_adapter(
    spec_dir: Optional[Path] = None,
    project_dir: Optional[Path] = None,
    enable_event_log: bool = True,
    enable_plan_updates: bool = True,
) -> FileEventAdapter:
    """
    Create a file adapter with the given configuration.

    Args:
        spec_dir: Spec directory path.
        project_dir: Project directory path.
        enable_event_log: Whether to write to event_log.jsonl.
        enable_plan_updates: Whether to update implementation_plan.json.

    Returns:
        Configured FileEventAdapter instance.
    """
    config = FileAdapterConfig(
        spec_dir=spec_dir,
        project_dir=project_dir,
        enable_event_log=enable_event_log,
        enable_plan_updates=enable_plan_updates,
    )
    return FileEventAdapter(config)
