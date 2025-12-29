"""
Events Route - Real-time Event Streaming
=========================================

Provides WebSocket and REST endpoints for real-time event monitoring.
Subscribes to Supabase Realtime for event_log table changes and
forwards them to connected clients.

Endpoints:
    WS  /api/v1/events/ws/{spec_id}  - Real-time event stream
    GET /api/v1/events/{spec_id}     - Event history
    GET /api/v1/events/types         - Available event types
"""

import asyncio
import logging
from datetime import datetime, timedelta
from enum import Enum
from typing import Any, Dict, List, Optional, Set
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, Field

from ..utils.supabase_client import (
    get_supabase_client,
    get_realtime_manager,
    RealtimeManager,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/events", tags=["events"])


# =============================================================================
# Models
# =============================================================================

class EventCategory(str, Enum):
    """Top-level event categories."""
    BUILD = "build"
    SUBTASK = "subtask"
    SESSION = "session"
    QA = "qa"
    HUMAN = "human"
    MEMORY = "memory"
    AGENT = "agent"
    SYSTEM = "system"


class EventResponse(BaseModel):
    """Event response model."""
    id: str
    event_type: str
    source: str
    project_id: str
    payload: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    user_id: Optional[str] = None
    agent_id: Optional[str] = None

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class EventHistoryResponse(BaseModel):
    """Response for event history endpoint."""
    events: List[EventResponse]
    total: int
    limit: int
    offset: int
    has_more: bool


class EventTypesResponse(BaseModel):
    """Response for event types endpoint."""
    categories: Dict[str, List[str]]


# =============================================================================
# Connection Manager
# =============================================================================

class ConnectionManager:
    """
    Manages WebSocket connections for real-time event streaming.

    Features:
    - Per-spec connection tracking
    - Automatic cleanup on disconnect
    - Broadcast to all subscribers of a spec
    - Connection heartbeat monitoring
    """

    def __init__(self):
        # Map: spec_id -> set of WebSocket connections
        self._connections: Dict[str, Set[WebSocket]] = {}
        # Map: websocket -> spec_id for reverse lookup
        self._connection_specs: Dict[WebSocket, str] = {}
        # Map: websocket -> last activity timestamp
        self._last_activity: Dict[WebSocket, datetime] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, spec_id: str) -> None:
        """Register a new WebSocket connection for a spec."""
        await websocket.accept()

        async with self._lock:
            if spec_id not in self._connections:
                self._connections[spec_id] = set()

            self._connections[spec_id].add(websocket)
            self._connection_specs[websocket] = spec_id
            self._last_activity[websocket] = datetime.utcnow()

        logger.info(f"WebSocket connected for spec: {spec_id} (total: {len(self._connections.get(spec_id, set()))})")

    async def disconnect(self, websocket: WebSocket) -> None:
        """Remove a WebSocket connection."""
        async with self._lock:
            spec_id = self._connection_specs.pop(websocket, None)
            self._last_activity.pop(websocket, None)

            if spec_id and spec_id in self._connections:
                self._connections[spec_id].discard(websocket)

                # Clean up empty sets
                if not self._connections[spec_id]:
                    del self._connections[spec_id]

        if spec_id:
            logger.info(f"WebSocket disconnected for spec: {spec_id}")

    async def broadcast_to_spec(self, spec_id: str, message: Dict[str, Any]) -> int:
        """
        Broadcast a message to all connections for a spec.

        Returns:
            Number of successful sends.
        """
        connections = self._connections.get(spec_id, set()).copy()
        if not connections:
            return 0

        sent_count = 0
        failed = []

        for websocket in connections:
            try:
                await websocket.send_json(message)
                sent_count += 1
                self._last_activity[websocket] = datetime.utcnow()
            except Exception as e:
                logger.warning(f"Failed to send to WebSocket: {e}")
                failed.append(websocket)

        # Clean up failed connections
        for ws in failed:
            await self.disconnect(ws)

        return sent_count

    def get_connection_count(self, spec_id: str) -> int:
        """Get number of active connections for a spec."""
        return len(self._connections.get(spec_id, set()))

    def get_all_specs(self) -> List[str]:
        """Get list of specs with active connections."""
        return list(self._connections.keys())

    async def close_all(self) -> None:
        """Close all connections gracefully."""
        async with self._lock:
            for connections in self._connections.values():
                for ws in connections:
                    try:
                        await ws.close()
                    except Exception:
                        pass

            self._connections.clear()
            self._connection_specs.clear()
            self._last_activity.clear()


# Global connection manager
manager = ConnectionManager()


# =============================================================================
# WebSocket Endpoint
# =============================================================================

@router.websocket("/ws/{spec_id}")
async def event_stream(websocket: WebSocket, spec_id: str):
    """
    Stream events for a spec via WebSocket.

    Subscribes to Supabase Realtime channel for event_log table
    filtered by project_id (spec_id). Events are forwarded to the
    WebSocket client as JSON messages.

    Message Types:
        Outbound:
        - {"type": "connected", "spec_id": "...", "timestamp": "..."}
        - {"type": "event", "data": {...}}  # Event from Supabase
        - {"type": "pong"}  # Response to ping

        Inbound:
        - "ping" -> triggers "pong" response
        - {"type": "subscribe", "event_types": [...]}  # Filter events

    Args:
        websocket: WebSocket connection
        spec_id: Spec/project ID to monitor

    Connection Flow:
        1. Accept WebSocket connection
        2. Subscribe to Supabase Realtime for spec events
        3. Forward events to client until disconnect
        4. Cleanup subscription on disconnect
    """
    await manager.connect(websocket, spec_id)

    # Send connection confirmation
    await websocket.send_json({
        "type": "connected",
        "spec_id": spec_id,
        "timestamp": datetime.utcnow().isoformat(),
        "message": "Subscribed to event stream",
    })

    # Event filter (can be updated via incoming messages)
    event_filter: Optional[List[str]] = None

    # Callback for Supabase Realtime events
    async def on_event(payload: Dict[str, Any]) -> None:
        """Forward event to WebSocket clients."""
        try:
            event_type = payload.get("event_type", "")

            # Apply event filter if set
            if event_filter:
                matches = any(
                    event_type.startswith(f.rstrip("*"))
                    for f in event_filter
                )
                if not matches:
                    return

            message = {
                "type": "event",
                "data": {
                    "id": payload.get("id"),
                    "event_type": event_type,
                    "source": payload.get("source"),
                    "payload": payload.get("payload", {}),
                    "created_at": payload.get("created_at"),
                    "agent_id": payload.get("agent_id"),
                    "user_id": payload.get("user_id"),
                },
            }
            await manager.broadcast_to_spec(spec_id, message)

        except Exception as e:
            logger.error(f"Error forwarding event: {e}")

    # Subscribe to Supabase Realtime
    realtime: Optional[RealtimeManager] = None
    subscription_id: Optional[str] = None

    try:
        realtime = await get_realtime_manager()
        if realtime.is_connected:
            subscription_id = await realtime.subscribe_to_events(
                spec_id=spec_id,
                callback=on_event,
            )
            logger.info(f"Realtime subscription active for spec: {spec_id}")
        else:
            # Send warning but keep connection open
            await websocket.send_json({
                "type": "warning",
                "message": "Supabase Realtime not connected. Events may be delayed.",
            })

    except Exception as e:
        logger.warning(f"Failed to setup Supabase Realtime: {e}")
        await websocket.send_json({
            "type": "warning",
            "message": f"Realtime subscription failed: {str(e)}",
        })

    try:
        # Keep connection alive and handle incoming messages
        while True:
            try:
                data = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=60.0,  # Timeout to check connection health
                )

                # Handle ping/pong
                if data == "ping":
                    await websocket.send_text("pong")
                    continue

                # Handle JSON messages
                try:
                    import json
                    message = json.loads(data)
                    msg_type = message.get("type")

                    if msg_type == "subscribe":
                        # Update event filter
                        event_filter = message.get("event_types")
                        await websocket.send_json({
                            "type": "subscribed",
                            "event_types": event_filter,
                        })

                    elif msg_type == "unsubscribe":
                        event_filter = None
                        await websocket.send_json({
                            "type": "unsubscribed",
                        })

                except json.JSONDecodeError:
                    pass  # Ignore non-JSON messages

            except asyncio.TimeoutError:
                # Send heartbeat to keep connection alive
                try:
                    await websocket.send_json({"type": "heartbeat"})
                except Exception:
                    break  # Connection dead

    except WebSocketDisconnect:
        logger.info(f"WebSocket client disconnected for spec: {spec_id}")

    except Exception as e:
        logger.error(f"WebSocket error for spec {spec_id}: {e}")

    finally:
        # Cleanup
        await manager.disconnect(websocket)

        # Unsubscribe from Realtime if this was the last connection
        if subscription_id and realtime and manager.get_connection_count(spec_id) == 0:
            try:
                await realtime.unsubscribe(subscription_id)
                logger.info(f"Realtime subscription removed for spec: {spec_id}")
            except Exception as e:
                logger.warning(f"Error unsubscribing: {e}")


# =============================================================================
# REST Endpoints
# =============================================================================

@router.get("/{spec_id}", response_model=EventHistoryResponse)
async def get_events(
    spec_id: str,
    limit: int = Query(default=50, ge=1, le=500, description="Max events to return"),
    offset: int = Query(default=0, ge=0, description="Offset for pagination"),
    event_type: Optional[str] = Query(default=None, description="Filter by event type (supports wildcards like 'build:*')"),
    since: Optional[datetime] = Query(default=None, description="Filter events after this timestamp"),
    until: Optional[datetime] = Query(default=None, description="Filter events before this timestamp"),
):
    """
    Get recent events for a spec.

    Retrieves event history from Supabase event_log table.
    Supports filtering by event type and time range.

    Args:
        spec_id: Spec/project ID
        limit: Maximum number of events (1-500, default 50)
        offset: Pagination offset
        event_type: Optional event type filter (e.g., "build:*", "subtask:completed")
        since: Optional start time filter
        until: Optional end time filter

    Returns:
        Paginated list of events

    Example:
        GET /api/v1/events/001-auth-feature?limit=20&event_type=build:*
    """
    client = get_supabase_client()
    if not client:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase not configured",
        )

    try:
        # Build query
        query = (
            client.table("event_log")
            .select("*", count="exact")
            .eq("project_id", spec_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        # Apply event type filter
        if event_type:
            if event_type.endswith("*"):
                # Wildcard: use LIKE
                prefix = event_type.rstrip("*")
                query = query.like("event_type", f"{prefix}%")
            else:
                # Exact match
                query = query.eq("event_type", event_type)

        # Apply time filters
        if since:
            query = query.gte("created_at", since.isoformat())
        if until:
            query = query.lte("created_at", until.isoformat())

        # Execute query in thread pool (supabase-py is sync)
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, query.execute)

        # Parse results
        events = [
            EventResponse(
                id=row["id"],
                event_type=row["event_type"],
                source=row["source"],
                project_id=row["project_id"],
                payload=row.get("payload", {}),
                created_at=datetime.fromisoformat(
                    row["created_at"].replace("Z", "+00:00")
                ) if isinstance(row["created_at"], str) else row["created_at"],
                user_id=row.get("user_id"),
                agent_id=row.get("agent_id"),
            )
            for row in result.data or []
        ]

        total = result.count or len(events)

        return EventHistoryResponse(
            events=events,
            total=total,
            limit=limit,
            offset=offset,
            has_more=(offset + len(events)) < total,
        )

    except Exception as e:
        error_msg = str(e)

        # Handle table not found
        if "relation" in error_msg and "does not exist" in error_msg:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Event log table not found. Ensure Supabase schema is deployed.",
            )

        logger.error(f"Error fetching events: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch events: {error_msg}",
        )


@router.get("/types", response_model=EventTypesResponse)
async def get_event_types():
    """
    List all available event types.

    Returns categorized event types that can be used for filtering.
    These match the event types emitted by the XAHEEN backend.

    Returns:
        Dictionary mapping categories to their event types

    Example Response:
        {
          "categories": {
            "build": ["started", "completed", "failed", "paused", "resumed", "cancelled"],
            "subtask": ["started", "completed", "failed", "skipped", "blocked"],
            ...
          }
        }
    """
    return EventTypesResponse(
        categories={
            "build": [
                "started",
                "completed",
                "failed",
                "paused",
                "resumed",
                "cancelled",
            ],
            "subtask": [
                "started",
                "completed",
                "failed",
                "skipped",
                "blocked",
            ],
            "session": [
                "started",
                "ended",
                "checkpoint",
                "tool:used",
                "thinking",
            ],
            "qa": [
                "started",
                "passed",
                "failed",
                "fix:started",
                "fix:completed",
            ],
            "human": [
                "intervention:requested",
                "intervention:responded",
                "feedback:provided",
                "approval:requested",
                "approval:granted",
                "approval:denied",
            ],
            "memory": [
                "insight:added",
                "context:retrieved",
                "pattern:detected",
            ],
            "agent": [
                "subtask:completed",
                "spawned",
                "terminated",
            ],
            "system": [
                "error",
                "warning",
                "info",
            ],
        }
    )


@router.get("/{spec_id}/summary")
async def get_event_summary(
    spec_id: str,
    since: Optional[datetime] = Query(
        default=None,
        description="Start time for summary (default: last 24 hours)"
    ),
):
    """
    Get event summary statistics for a spec.

    Provides aggregated counts of events by category for
    quick status overview.

    Args:
        spec_id: Spec/project ID
        since: Start time (default: last 24 hours)

    Returns:
        Event counts by category and recent activity summary
    """
    client = get_supabase_client()
    if not client:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase not configured",
        )

    # Default to last 24 hours
    if since is None:
        since = datetime.utcnow() - timedelta(hours=24)

    try:
        loop = asyncio.get_event_loop()

        # Get event counts
        result = await loop.run_in_executor(
            None,
            lambda: (
                client.table("event_log")
                .select("event_type", count="exact")
                .eq("project_id", spec_id)
                .gte("created_at", since.isoformat())
                .execute()
            )
        )

        # Aggregate by category
        category_counts: Dict[str, int] = {}
        event_counts: Dict[str, int] = {}

        for row in result.data or []:
            event_type = row.get("event_type", "")
            parts = event_type.split(":")

            if len(parts) >= 1:
                category = parts[0]
                category_counts[category] = category_counts.get(category, 0) + 1

            event_counts[event_type] = event_counts.get(event_type, 0) + 1

        # Get most recent event
        latest_result = await loop.run_in_executor(
            None,
            lambda: (
                client.table("event_log")
                .select("event_type, created_at")
                .eq("project_id", spec_id)
                .order("created_at", desc=True)
                .limit(1)
                .execute()
            )
        )

        latest_event = None
        if latest_result.data:
            row = latest_result.data[0]
            latest_event = {
                "event_type": row["event_type"],
                "created_at": row["created_at"],
            }

        return {
            "spec_id": spec_id,
            "since": since.isoformat(),
            "total_events": result.count or len(result.data or []),
            "by_category": category_counts,
            "by_type": event_counts,
            "latest_event": latest_event,
            "active_connections": manager.get_connection_count(spec_id),
        }

    except Exception as e:
        logger.error(f"Error fetching event summary: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch summary: {str(e)}",
        )


@router.get("/connections/active")
async def get_active_connections():
    """
    Get information about active WebSocket connections.

    Admin endpoint for monitoring connected clients.

    Returns:
        List of specs with active connections and counts
    """
    specs = manager.get_all_specs()
    return {
        "total_specs": len(specs),
        "connections": {
            spec_id: manager.get_connection_count(spec_id)
            for spec_id in specs
        },
    }
