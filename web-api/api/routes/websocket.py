"""
WebSocket endpoint for real-time progress updates.

Watches implementation_plan.json for changes and streams updates to connected clients.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict, Set
import asyncio
import json
from pathlib import Path
import logging

from ..utils.file_reader import SPECS_DIR

logger = logging.getLogger(__name__)

router = APIRouter()

# Active WebSocket connections per spec
# Format: {spec_id: {websocket1, websocket2, ...}}
connections: Dict[str, Set[WebSocket]] = {}


@router.websocket("/ws/specs/{spec_id}/progress")
async def websocket_progress(websocket: WebSocket, spec_id: str):
    """
    WebSocket endpoint for streaming real-time progress updates.

    Clients connect and receive:
    1. Initial progress state immediately
    2. Updates whenever implementation_plan.json changes
    3. Progress percentage, completed tasks, current task

    Args:
        websocket: WebSocket connection
        spec_id: Spec directory name to monitor

    Message format:
        {
          "type": "progress_update",
          "total_tasks": 10,
          "completed": 7,
          "progress_percent": 70.0,
          "current_task": "Implementing feature X"
        }
    """
    await websocket.accept()
    logger.info(f"WebSocket connected for spec: {spec_id}")

    # Add to active connections
    if spec_id not in connections:
        connections[spec_id] = set()
    connections[spec_id].add(websocket)

    try:
        # Send initial state immediately
        await send_progress_update(websocket, spec_id)

        # Watch for file changes and stream updates
        plan_file = SPECS_DIR / spec_id / "implementation_plan.json"
        last_modified = plan_file.stat().st_mtime if plan_file.exists() else 0

        while True:
            await asyncio.sleep(1)  # Check every second

            # Check if file was modified
            new_modified = plan_file.stat().st_mtime if plan_file.exists() else 0
            if new_modified > last_modified:
                logger.info(f"Plan updated for {spec_id}, sending update")
                await send_progress_update(websocket, spec_id)
                last_modified = new_modified

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for spec: {spec_id}")
        connections[spec_id].remove(websocket)
        if not connections[spec_id]:
            del connections[spec_id]
    except Exception as e:
        logger.error(f"WebSocket error for {spec_id}: {e}")
        if spec_id in connections and websocket in connections[spec_id]:
            connections[spec_id].remove(websocket)
            if not connections[spec_id]:
                del connections[spec_id]


async def send_progress_update(websocket: WebSocket, spec_id: str):
    """
    Read current progress and send to WebSocket client.

    Args:
        websocket: WebSocket connection to send to
        spec_id: Spec directory name
    """
    plan_file = SPECS_DIR / spec_id / "implementation_plan.json"

    if not plan_file.exists():
        await websocket.send_json({
            "type": "progress_update",
            "error": "Implementation plan not found",
            "total_tasks": 0,
            "completed": 0,
            "progress_percent": 0,
            "current_task": None
        })
        return

    try:
        plan = json.loads(plan_file.read_text())
        subtasks = plan.get("subtasks", [])

        total = len(subtasks)
        completed = sum(1 for st in subtasks if st.get("status") == "completed")

        # Find currently active task
        current_task = next(
            (st for st in subtasks if st.get("status") == "in_progress"),
            None
        )

        await websocket.send_json({
            "type": "progress_update",
            "total_tasks": total,
            "completed": completed,
            "progress_percent": (completed / total * 100) if total > 0 else 0,
            "current_task": current_task.get("description") if current_task else None
        })

    except json.JSONDecodeError:
        await websocket.send_json({
            "type": "progress_update",
            "error": "Failed to parse implementation plan",
            "total_tasks": 0,
            "completed": 0,
            "progress_percent": 0,
            "current_task": None
        })
    except Exception as e:
        logger.error(f"Error sending progress update: {e}")
        await websocket.send_json({
            "type": "progress_update",
            "error": str(e),
            "total_tasks": 0,
            "completed": 0,
            "progress_percent": 0,
            "current_task": None
        })
