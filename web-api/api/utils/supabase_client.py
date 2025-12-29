"""
Supabase Client for Web API
===========================

Provides singleton access to Supabase client for real-time subscriptions
and database operations. Supports both sync and async patterns.

Usage:
    from utils.supabase_client import get_supabase_client, get_realtime_manager

    # Sync client for database operations
    client = get_supabase_client()
    result = client.table("event_log").select("*").execute()

    # Realtime manager for subscriptions
    realtime = await get_realtime_manager()
    await realtime.subscribe_to_events(spec_id, callback)
"""

import asyncio
import logging
import os
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable, Coroutine, Dict, List, Optional, Set
from threading import Lock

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

        return cls(
            url=url,
            anon_key=anon_key,
            service_role_key=service_role_key,
        )

    @property
    def is_configured(self) -> bool:
        """Check if Supabase is properly configured."""
        return bool(self.url and self.anon_key)


# Global client instance with thread-safe initialization
_supabase_client = None
_client_lock = Lock()


def get_supabase_client():
    """
    Get or create the global Supabase client.

    Returns:
        Supabase Client instance or None if not configured.

    Thread-safe: Uses lock for initialization.
    """
    global _supabase_client

    if _supabase_client is not None:
        return _supabase_client

    with _client_lock:
        # Double-check after acquiring lock
        if _supabase_client is not None:
            return _supabase_client

        config = SupabaseConfig.from_env()
        if not config.is_configured:
            logger.warning(
                "Supabase not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY."
            )
            return None

        try:
            from supabase import create_client, Client

            _supabase_client = create_client(config.url, config.anon_key)
            logger.info("Supabase client initialized successfully")
            return _supabase_client

        except ImportError:
            logger.error(
                "supabase-py not installed. Install with: pip install supabase"
            )
            return None
        except Exception as e:
            logger.error(f"Failed to initialize Supabase client: {e}")
            return None


class RealtimeSubscription:
    """Represents a single realtime subscription."""

    def __init__(
        self,
        channel_name: str,
        table: str,
        filter_column: str,
        filter_value: str,
        callback: Callable[[Dict[str, Any]], Coroutine[Any, Any, None]],
    ):
        self.channel_name = channel_name
        self.table = table
        self.filter_column = filter_column
        self.filter_value = filter_value
        self.callback = callback
        self.channel = None
        self.active = False


class RealtimeManager:
    """
    Manages Supabase Realtime subscriptions.

    Provides a high-level API for subscribing to database changes
    and forwarding them to callbacks (e.g., WebSocket clients).

    Features:
    - Connection pooling and reconnection
    - Subscription lifecycle management
    - Graceful cleanup on disconnect
    """

    def __init__(self, config: Optional[SupabaseConfig] = None):
        self.config = config or SupabaseConfig.from_env()
        self._client = None
        self._subscriptions: Dict[str, RealtimeSubscription] = {}
        self._connected = False
        self._lock = asyncio.Lock()
        self._reconnect_task: Optional[asyncio.Task] = None
        self._reconnect_interval = 5  # seconds

    @property
    def is_connected(self) -> bool:
        """Check if connected to Supabase Realtime."""
        return self._connected

    async def connect(self) -> bool:
        """
        Connect to Supabase Realtime service.

        Returns:
            True if connected successfully.
        """
        if not self.config.is_configured:
            logger.warning("Supabase not configured - realtime disabled")
            return False

        async with self._lock:
            if self._connected:
                return True

            try:
                from supabase import create_client

                self._client = create_client(
                    self.config.url,
                    self.config.anon_key,
                )
                self._connected = True
                logger.info("Connected to Supabase Realtime")
                return True

            except Exception as e:
                logger.error(f"Failed to connect to Supabase Realtime: {e}")
                self._connected = False
                return False

    async def disconnect(self) -> None:
        """Disconnect from Supabase Realtime and cleanup subscriptions."""
        async with self._lock:
            # Cancel reconnect task if running
            if self._reconnect_task and not self._reconnect_task.done():
                self._reconnect_task.cancel()
                try:
                    await self._reconnect_task
                except asyncio.CancelledError:
                    pass

            # Unsubscribe from all channels
            for sub in list(self._subscriptions.values()):
                await self._unsubscribe_channel(sub)

            self._subscriptions.clear()
            self._connected = False
            self._client = None
            logger.info("Disconnected from Supabase Realtime")

    async def subscribe_to_events(
        self,
        spec_id: str,
        callback: Callable[[Dict[str, Any]], Coroutine[Any, Any, None]],
        event_types: Optional[List[str]] = None,
    ) -> str:
        """
        Subscribe to event_log changes for a specific spec.

        Args:
            spec_id: The spec/project ID to filter events.
            callback: Async callback function receiving event payloads.
            event_types: Optional list of event types to filter.

        Returns:
            Subscription ID for later unsubscription.
        """
        if not self._connected:
            connected = await self.connect()
            if not connected:
                raise RuntimeError("Cannot subscribe: Supabase not connected")

        channel_name = f"events:{spec_id}"

        # Check if already subscribed
        if channel_name in self._subscriptions:
            logger.warning(f"Already subscribed to {channel_name}")
            return channel_name

        subscription = RealtimeSubscription(
            channel_name=channel_name,
            table="event_log",
            filter_column="project_id",
            filter_value=spec_id,
            callback=callback,
        )

        try:
            # Create channel with postgres_changes subscription
            channel = self._client.channel(channel_name)

            def on_insert(payload: Dict[str, Any]) -> None:
                """Handle INSERT events from Supabase."""
                try:
                    record = payload.get("new", {})

                    # Filter by event type if specified
                    if event_types:
                        event_type = record.get("event_type", "")
                        if not any(
                            event_type.startswith(et.rstrip("*"))
                            for et in event_types
                        ):
                            return

                    # Schedule async callback
                    asyncio.create_task(callback(record))

                except Exception as e:
                    logger.error(f"Error in realtime callback: {e}")

            # Subscribe to postgres changes
            channel.on_postgres_changes(
                event="INSERT",
                schema="public",
                table="event_log",
                filter=f"project_id=eq.{spec_id}",
                callback=on_insert,
            ).subscribe()

            subscription.channel = channel
            subscription.active = True
            self._subscriptions[channel_name] = subscription

            logger.info(f"Subscribed to realtime events for spec: {spec_id}")
            return channel_name

        except Exception as e:
            logger.error(f"Failed to subscribe to events: {e}")
            raise

    async def subscribe_to_jobs(
        self,
        project_id: str,
        callback: Callable[[Dict[str, Any]], Coroutine[Any, Any, None]],
        statuses: Optional[List[str]] = None,
    ) -> str:
        """
        Subscribe to job_queue changes for a project.

        Args:
            project_id: The project ID to filter jobs.
            callback: Async callback receiving job updates.
            statuses: Optional list of statuses to filter (e.g., ["processing", "completed"]).

        Returns:
            Subscription ID.
        """
        if not self._connected:
            connected = await self.connect()
            if not connected:
                raise RuntimeError("Cannot subscribe: Supabase not connected")

        channel_name = f"jobs:{project_id}"

        if channel_name in self._subscriptions:
            return channel_name

        subscription = RealtimeSubscription(
            channel_name=channel_name,
            table="job_queue",
            filter_column="project_id",
            filter_value=project_id,
            callback=callback,
        )

        try:
            channel = self._client.channel(channel_name)

            def on_change(payload: Dict[str, Any]) -> None:
                """Handle job changes."""
                try:
                    record = payload.get("new", {})

                    # Filter by status if specified
                    if statuses:
                        job_status = record.get("status", "")
                        if job_status not in statuses:
                            return

                    asyncio.create_task(callback(record))

                except Exception as e:
                    logger.error(f"Error in job callback: {e}")

            # Subscribe to all changes (INSERT, UPDATE, DELETE)
            channel.on_postgres_changes(
                event="*",
                schema="public",
                table="job_queue",
                filter=f"project_id=eq.{project_id}",
                callback=on_change,
            ).subscribe()

            subscription.channel = channel
            subscription.active = True
            self._subscriptions[channel_name] = subscription

            logger.info(f"Subscribed to job updates for project: {project_id}")
            return channel_name

        except Exception as e:
            logger.error(f"Failed to subscribe to jobs: {e}")
            raise

    async def unsubscribe(self, subscription_id: str) -> bool:
        """
        Unsubscribe from a channel.

        Args:
            subscription_id: The subscription ID returned from subscribe_*.

        Returns:
            True if unsubscribed successfully.
        """
        if subscription_id not in self._subscriptions:
            return False

        subscription = self._subscriptions.pop(subscription_id)
        return await self._unsubscribe_channel(subscription)

    async def _unsubscribe_channel(self, subscription: RealtimeSubscription) -> bool:
        """Internal: Unsubscribe from a channel."""
        try:
            if subscription.channel and subscription.active:
                subscription.channel.unsubscribe()
                subscription.active = False
                logger.debug(f"Unsubscribed from {subscription.channel_name}")
            return True
        except Exception as e:
            logger.error(f"Error unsubscribing: {e}")
            return False

    def get_active_subscriptions(self) -> List[str]:
        """Get list of active subscription IDs."""
        return [
            sub.channel_name
            for sub in self._subscriptions.values()
            if sub.active
        ]


# Global realtime manager instance
_realtime_manager: Optional[RealtimeManager] = None
_realtime_lock = asyncio.Lock()


async def get_realtime_manager() -> RealtimeManager:
    """
    Get or create the global RealtimeManager instance.

    Returns:
        RealtimeManager instance.
    """
    global _realtime_manager

    if _realtime_manager is not None:
        return _realtime_manager

    async with _realtime_lock:
        if _realtime_manager is not None:
            return _realtime_manager

        _realtime_manager = RealtimeManager()
        await _realtime_manager.connect()
        return _realtime_manager


async def shutdown_realtime() -> None:
    """Shutdown the global realtime manager."""
    global _realtime_manager

    if _realtime_manager:
        await _realtime_manager.disconnect()
        _realtime_manager = None
