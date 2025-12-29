"""
Supabase Client for Event System
================================

Async Supabase client for job_queue and event_log tables.
Connects to the existing Supabase infrastructure at:
https://nesuqeppfkvmrytpoxso.supabase.co
"""

import asyncio
import logging
import os
from dataclasses import dataclass, field
from datetime import datetime
from typing import Callable, Dict, List, Optional

from .types import (
    BaseEvent,
    Event,
    Job,
    JobPriority,
    JobStatus,
)

logger = logging.getLogger(__name__)


@dataclass
class SupabaseConfig:
    """Configuration for Supabase connection."""
    url: str
    anon_key: str
    service_role_key: Optional[str] = None

    @classmethod
    def from_env(cls) -> "SupabaseConfig":
        """Load configuration from environment variables."""
        url = os.environ.get("SUPABASE_URL", "")
        anon_key = os.environ.get("SUPABASE_ANON_KEY", "")
        service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

        if not url or not anon_key:
            logger.warning(
                "SUPABASE_URL or SUPABASE_ANON_KEY not set. "
                "Supabase integration will be disabled."
            )

        return cls(
            url=url,
            anon_key=anon_key,
            service_role_key=service_role_key,
        )

    @property
    def is_configured(self) -> bool:
        """Check if Supabase is properly configured."""
        return bool(self.url and self.anon_key)


class SupabaseEventClient:
    """
    Async client for Supabase event_log and job_queue tables.

    Uses the supabase-py library for database operations.
    Provides fallback behavior when Supabase is unavailable.
    """

    def __init__(self, config: Optional[SupabaseConfig] = None):
        self.config = config or SupabaseConfig.from_env()
        self._client = None
        self._connected = False
        self._realtime_subscriptions: Dict[str, Callable[..., None]] = {}

    @property
    def is_connected(self) -> bool:
        """Check if client is connected to Supabase."""
        return self._connected

    async def connect(self) -> bool:
        """
        Connect to Supabase.

        Returns:
            True if connected successfully, False otherwise.
        """
        if not self.config.is_configured:
            logger.info("Supabase not configured - running in offline mode")
            return False

        try:
            from supabase import create_client, Client

            # Create sync client (supabase-py is sync, we wrap in async)
            self._client: Client = create_client(
                self.config.url,
                self.config.anon_key,
            )

            # Test connection by querying event_log
            result = self._client.table("event_log").select("id").limit(1).execute()

            self._connected = True
            logger.info("Connected to Supabase successfully")
            return True

        except ImportError:
            logger.error(
                "supabase-py not installed. "
                "Install with: pip install supabase"
            )
            return False

        except Exception as e:
            # Check if it's a "table doesn't exist" error
            error_msg = str(e)
            if "relation" in error_msg and "does not exist" in error_msg:
                logger.warning(
                    f"Supabase connected but schema not deployed: {e}"
                )
                self._connected = True
                return True

            logger.error(f"Failed to connect to Supabase: {e}")
            return False

    async def disconnect(self) -> None:
        """Disconnect from Supabase."""
        self._connected = False
        self._client = None
        logger.info("Disconnected from Supabase")

    # =========================================================================
    # Event Log Operations
    # =========================================================================

    async def insert_event(self, event: Event) -> Optional[str]:
        """
        Insert an event into event_log table.

        Args:
            event: The event to insert.

        Returns:
            Event ID if successful, None otherwise.
        """
        if not self._connected or not self._client:
            logger.debug("Supabase not connected - skipping event insert")
            return None

        try:
            row = {
                "id": event.id,
                "event_type": event.type,
                "source": event.source,
                "project_id": event.project_id,
                "payload": event.payload,
                "vector_clock": event.vector_clock,
                "caused_by": event.caused_by,
                "user_id": event.user_id,
                "agent_id": event.agent_id,
                "created_at": event.timestamp.isoformat(),
            }

            # Run in thread pool since supabase-py is sync
            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(
                None,
                lambda: self._client.table("event_log").insert(row).execute()
            )

            logger.debug(f"Inserted event {event.id} ({event.type})")
            return event.id

        except Exception as e:
            # Don't fail if table doesn't exist
            if "relation" in str(e) and "does not exist" in str(e):
                logger.debug(f"event_log table not deployed: {e}")
                return None

            logger.error(f"Failed to insert event: {e}")
            return None

    async def get_events(
        self,
        project_id: str,
        event_type: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> List[Event]:
        """
        Get events from event_log table.

        Args:
            project_id: Project ID to filter by.
            event_type: Optional event type to filter by.
            limit: Maximum number of events to return.
            offset: Offset for pagination.

        Returns:
            List of events.
        """
        if not self._connected or not self._client:
            return []

        try:
            query = (
                self._client.table("event_log")
                .select("*")
                .eq("project_id", project_id)
                .order("created_at", desc=True)
                .limit(limit)
                .offset(offset)
            )

            if event_type:
                query = query.eq("event_type", event_type)

            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(None, query.execute)

            events = []
            for row in result.data or []:
                events.append(BaseEvent(
                    id=row["id"],
                    type=row["event_type"],
                    source=row["source"],
                    project_id=row["project_id"],
                    payload=row.get("payload", {}),
                    timestamp=datetime.fromisoformat(
                        row["created_at"].replace("Z", "+00:00")
                    ),
                    vector_clock=row.get("vector_clock", {}),
                    caused_by=row.get("caused_by"),
                    user_id=row.get("user_id"),
                    agent_id=row.get("agent_id"),
                ))

            return events

        except Exception as e:
            logger.error(f"Failed to get events: {e}")
            return []

    async def get_events_since(
        self,
        project_id: str,
        since: datetime,
        event_types: Optional[List[str]] = None,
    ) -> List[Event]:
        """
        Get events since a specific timestamp.

        Args:
            project_id: Project ID to filter by.
            since: Get events after this timestamp.
            event_types: Optional list of event types to filter by.

        Returns:
            List of events.
        """
        if not self._connected or not self._client:
            return []

        try:
            query = (
                self._client.table("event_log")
                .select("*")
                .eq("project_id", project_id)
                .gte("created_at", since.isoformat())
                .order("created_at", desc=False)
            )

            if event_types:
                query = query.in_("event_type", event_types)

            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(None, query.execute)

            events = []
            for row in result.data or []:
                events.append(BaseEvent.from_dict({
                    "id": row["id"],
                    "type": row["event_type"],
                    "source": row["source"],
                    "project_id": row["project_id"],
                    "payload": row.get("payload", {}),
                    "timestamp": row["created_at"],
                    "vector_clock": row.get("vector_clock", {}),
                    "caused_by": row.get("caused_by"),
                    "user_id": row.get("user_id"),
                    "agent_id": row.get("agent_id"),
                }))

            return events

        except Exception as e:
            logger.error(f"Failed to get events since {since}: {e}")
            return []

    # =========================================================================
    # Job Queue Operations
    # =========================================================================

    async def enqueue_job(self, job: Job) -> Optional[str]:
        """
        Enqueue a job to job_queue table.

        Args:
            job: The job to enqueue.

        Returns:
            Job ID if successful, None otherwise.
        """
        if not self._connected or not self._client:
            logger.debug("Supabase not connected - cannot enqueue job")
            return None

        try:
            row = job.to_supabase_row()

            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(
                None,
                lambda: self._client.table("job_queue").insert(row).execute()
            )

            logger.debug(f"Enqueued job {job.id} ({job.type})")
            return job.id

        except Exception as e:
            logger.error(f"Failed to enqueue job: {e}")
            return None

    async def get_job(self, job_id: str) -> Optional[Job]:
        """
        Get a job by ID.

        Args:
            job_id: The job ID.

        Returns:
            Job if found, None otherwise.
        """
        if not self._connected or not self._client:
            return None

        try:
            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(
                None,
                lambda: (
                    self._client.table("job_queue")
                    .select("*")
                    .eq("id", job_id)
                    .single()
                    .execute()
                )
            )

            if result.data:
                return Job.from_supabase_row(result.data)
            return None

        except Exception as e:
            logger.error(f"Failed to get job {job_id}: {e}")
            return None

    async def update_job_status(
        self,
        job_id: str,
        status: JobStatus,
        result: Optional[Dict[str, object]] = None,
        error: Optional[str] = None,
    ) -> bool:
        """
        Update job status.

        Args:
            job_id: The job ID.
            status: New status.
            result: Optional result data.
            error: Optional error message.

        Returns:
            True if updated successfully.
        """
        if not self._connected or not self._client:
            return False

        try:
            update_data: Dict[str, object] = {"status": status.value}

            if status == JobStatus.PROCESSING:
                update_data["started_at"] = datetime.utcnow().isoformat()
            elif status in (JobStatus.COMPLETED, JobStatus.FAILED):
                update_data["completed_at"] = datetime.utcnow().isoformat()

            if result is not None:
                update_data["result"] = result
            if error is not None:
                update_data["error"] = error

            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                lambda: (
                    self._client.table("job_queue")
                    .update(update_data)
                    .eq("id", job_id)
                    .execute()
                )
            )

            logger.debug(f"Updated job {job_id} status to {status.value}")
            return True

        except Exception as e:
            logger.error(f"Failed to update job {job_id}: {e}")
            return False

    async def get_pending_jobs(
        self,
        project_id: Optional[str] = None,
        job_type: Optional[str] = None,
        limit: int = 10,
    ) -> List[Job]:
        """
        Get pending jobs, ordered by priority and scheduled time.

        Args:
            project_id: Optional project ID to filter by.
            job_type: Optional job type to filter by.
            limit: Maximum number of jobs to return.

        Returns:
            List of pending jobs.
        """
        if not self._connected or not self._client:
            return []

        try:
            query = (
                self._client.table("job_queue")
                .select("*")
                .eq("status", "pending")
                .lte("scheduled_for", datetime.utcnow().isoformat())
                .order("priority", desc=False)
                .order("scheduled_for", desc=False)
                .limit(limit)
            )

            if project_id:
                query = query.eq("project_id", project_id)
            if job_type:
                query = query.eq("type", job_type)

            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(None, query.execute)

            return [Job.from_supabase_row(row) for row in result.data or []]

        except Exception as e:
            logger.error(f"Failed to get pending jobs: {e}")
            return []

    async def cancel_job(self, job_id: str) -> bool:
        """
        Cancel a pending job.

        Args:
            job_id: The job ID to cancel.

        Returns:
            True if cancelled successfully.
        """
        return await self.update_job_status(job_id, JobStatus.CANCELLED)

    async def retry_job(self, job_id: str) -> bool:
        """
        Retry a failed job with exponential backoff.

        Args:
            job_id: The job ID to retry.

        Returns:
            True if retry scheduled successfully.
        """
        if not self._connected or not self._client:
            return False

        try:
            # Get current job
            job = await self.get_job(job_id)
            if not job:
                return False

            if job.retries >= job.max_retries:
                logger.warning(f"Job {job_id} exceeded max retries")
                return False

            # Calculate exponential backoff: 1s * 2^retries
            delay_seconds = (2 ** job.retries)
            scheduled_for = datetime.utcnow()
            from datetime import timedelta
            scheduled_for += timedelta(seconds=delay_seconds)

            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                lambda: (
                    self._client.table("job_queue")
                    .update({
                        "status": "pending",
                        "retries": job.retries + 1,
                        "scheduled_for": scheduled_for.isoformat(),
                    })
                    .eq("id", job_id)
                    .execute()
                )
            )

            logger.info(f"Scheduled retry for job {job_id} in {delay_seconds}s")
            return True

        except Exception as e:
            logger.error(f"Failed to retry job {job_id}: {e}")
            return False

    # =========================================================================
    # Dead Letter Queue Operations
    # =========================================================================

    async def move_to_dlq(self, job_id: str, error: str) -> bool:
        """
        Move a failed job to dead letter queue.

        Args:
            job_id: The job ID.
            error: Error message.

        Returns:
            True if moved successfully.
        """
        if not self._connected or not self._client:
            return False

        try:
            job = await self.get_job(job_id)
            if not job:
                return False

            dlq_row = {
                "original_job_id": job_id,
                "job_type": job.type,
                "payload": job.payload,
                "error": error,
                "failed_at": datetime.utcnow().isoformat(),
                "retries_attempted": job.retries,
            }

            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                lambda: (
                    self._client.table("dead_letter_queue")
                    .insert(dlq_row)
                    .execute()
                )
            )

            logger.info(f"Moved job {job_id} to dead letter queue")
            return True

        except Exception as e:
            logger.error(f"Failed to move job {job_id} to DLQ: {e}")
            return False


# =========================================================================
# Factory Functions
# =========================================================================

_global_client: Optional[SupabaseEventClient] = None


async def get_supabase_client() -> SupabaseEventClient:
    """
    Get or create the global Supabase client.

    Returns:
        SupabaseEventClient instance.
    """
    global _global_client

    if _global_client is None:
        _global_client = SupabaseEventClient()
        await _global_client.connect()

    return _global_client


async def create_supabase_client(
    config: Optional[SupabaseConfig] = None
) -> SupabaseEventClient:
    """
    Create a new Supabase client instance.

    Args:
        config: Optional configuration. Uses env vars if not provided.

    Returns:
        Connected SupabaseEventClient instance.
    """
    client = SupabaseEventClient(config)
    await client.connect()
    return client
