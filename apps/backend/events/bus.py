"""
EventBus - Core Event Distribution System
==========================================

Python port of the TypeScript EventBus from:
apps/frontend/src/main/event-bus/event-bus.ts

Features:
- Emits events to Supabase event_log
- Supports subscribe/publish pattern with wildcards
- Has fallback to local asyncio when Supabase unavailable
- Tracks vector_clock for causality
"""

import asyncio
import logging
import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Callable, Dict, List, Optional, Set, Union
from uuid import uuid4

from .types import (
    BaseEvent,
    Event,
    EventHandler,
    AsyncEventHandler,
    EventMetrics,
    EventSubscription,
    VectorClock,
    merge_vector_clocks,
)
from .supabase_client import SupabaseEventClient, get_supabase_client

logger = logging.getLogger(__name__)

# Memory limits to prevent unbounded growth
MAX_METRICS_ENTRIES = 1000
MAX_VECTOR_CLOCK_SERVICES = 100


@dataclass
class EventBusConfig:
    """Configuration for EventBus."""
    service_name: str = "python-backend"
    enable_supabase: bool = True
    enable_local_fallback: bool = True
    max_listeners: int = 100
    enable_metrics: bool = True


class EventBus:
    """
    Core event distribution system.

    Mirrors the TypeScript EventBus with Python async support.
    Provides subscribe/publish pattern with wildcard matching.
    """

    def __init__(
        self,
        service_name: str = "python-backend",
        config: Optional[EventBusConfig] = None,
    ):
        self.config = config or EventBusConfig(service_name=service_name)
        self.service_name = self.config.service_name

        # Subscriptions: id -> subscription
        self._subscriptions: Dict[str, EventSubscription] = {}

        # Vector clock for causality tracking
        self._vector_clock: VectorClock = {self.service_name: 0}

        # Metrics tracking
        self._metrics: Dict[str, EventMetrics] = {}

        # Supabase client (lazy initialized)
        self._supabase_client: Optional[SupabaseEventClient] = None
        self._supabase_connected = False

        # Internal event queue for local fallback
        self._local_queue: asyncio.Queue[Event] = asyncio.Queue()
        self._local_handlers: List[Callable[[Event], None]] = []

        # Track disposed state
        self._disposed = False

    async def connect(self) -> bool:
        """
        Connect to Supabase for cloud event persistence.

        Returns:
            True if connected successfully.
        """
        if not self.config.enable_supabase:
            logger.info("Supabase disabled in config - using local mode only")
            return False

        try:
            self._supabase_client = await get_supabase_client()
            self._supabase_connected = self._supabase_client.is_connected
            if self._supabase_connected:
                logger.info("EventBus connected to Supabase")
            return self._supabase_connected
        except Exception as e:
            logger.warning(f"Failed to connect to Supabase: {e}")
            self._supabase_connected = False
            return False

    async def disconnect(self) -> None:
        """Disconnect from Supabase."""
        if self._supabase_client:
            await self._supabase_client.disconnect()
        self._supabase_connected = False
        logger.info("EventBus disconnected")

    # =========================================================================
    # Event Emission
    # =========================================================================

    async def emit(
        self,
        event_type: str,
        source: str,
        project_id: str,
        payload: Optional[Dict[str, object]] = None,
        caused_by: Optional[str] = None,
        user_id: Optional[str] = None,
        agent_id: Optional[str] = None,
        spec_id: Optional[str] = None,
    ) -> str:
        """
        Emit an event to all matching subscribers.

        This is non-blocking and won't affect the caller's flow.

        Args:
            event_type: Type of event (e.g., "build:started")
            source: Source of the event (e.g., "coder-agent")
            project_id: Project identifier
            payload: Event payload data
            caused_by: ID of event that caused this one
            user_id: Optional user ID
            agent_id: Optional agent ID
            spec_id: Optional spec ID

        Returns:
            Event ID
        """
        if self._disposed:
            raise RuntimeError("EventBus has been disposed")

        # Increment vector clock
        self._vector_clock[self.service_name] = (
            self._vector_clock.get(self.service_name, 0) + 1
        )

        # Create full event
        event = BaseEvent(
            id=str(uuid4()),
            type=event_type,
            source=source,
            project_id=project_id,
            payload=payload or {},
            timestamp=datetime.utcnow(),
            vector_clock=dict(self._vector_clock),
            caused_by=caused_by,
            user_id=user_id,
            agent_id=agent_id,
            spec_id=spec_id,
        )

        start_time = asyncio.get_event_loop().time()

        try:
            # Get matching subscriptions
            matching_subs = self._get_matching_subscriptions(event_type)

            # Sort by priority (lower = higher priority)
            matching_subs.sort(key=lambda s: s.priority)

            # Execute handlers
            for sub in matching_subs:
                try:
                    if sub.is_async:
                        await sub.handler(event)
                    else:
                        sub.handler(event)

                    self._record_metric(event_type, "success", start_time)
                except Exception as e:
                    logger.error(
                        f"Handler error for {event_type}: {e}",
                        exc_info=True
                    )
                    self._record_metric(event_type, "failure", start_time)

            # Persist to Supabase if connected
            if self._supabase_connected and self._supabase_client:
                await self._supabase_client.insert_event(event)

            logger.debug(f"Emitted event {event.id} ({event_type})")
            return event.id

        except Exception as e:
            logger.error(f"Critical error processing {event_type}: {e}")
            self._record_metric(event_type, "failure", start_time)
            raise

    async def emit_event(self, event: Event) -> str:
        """
        Emit a pre-constructed event.

        Args:
            event: The event to emit.

        Returns:
            Event ID
        """
        return await self.emit(
            event_type=event.type,
            source=event.source,
            project_id=event.project_id,
            payload=event.payload,
            caused_by=event.caused_by,
            user_id=event.user_id,
            agent_id=event.agent_id,
            spec_id=event.spec_id,
        )

    # =========================================================================
    # Subscriptions
    # =========================================================================

    def on(
        self,
        pattern: str,
        handler: Union[EventHandler, AsyncEventHandler],
        priority: int = 50,
    ) -> str:
        """
        Subscribe to events matching a pattern.

        Supports wildcards: 'kb:*', '*:document:created', 'build:*'

        Args:
            pattern: Event type pattern to match
            handler: Handler function (sync or async)
            priority: Handler priority (lower = earlier execution)

        Returns:
            Subscription ID
        """
        subscription_id = str(uuid4())

        # Detect if handler is async
        is_async = asyncio.iscoroutinefunction(handler)

        subscription = EventSubscription(
            id=subscription_id,
            pattern=pattern,
            handler=handler,
            priority=priority,
            is_async=is_async,
        )

        self._subscriptions[subscription_id] = subscription
        logger.debug(f"Subscribed to {pattern} (id: {subscription_id})")

        return subscription_id

    def on_many(
        self,
        patterns: List[str],
        handler: Union[EventHandler, AsyncEventHandler],
        priority: int = 50,
    ) -> List[str]:
        """
        Subscribe to multiple patterns.

        Args:
            patterns: List of patterns to match
            handler: Handler function
            priority: Handler priority

        Returns:
            List of subscription IDs
        """
        return [self.on(pattern, handler, priority) for pattern in patterns]

    def off(self, subscription_id: str) -> bool:
        """
        Unsubscribe from events.

        Args:
            subscription_id: The subscription ID to remove.

        Returns:
            True if subscription was removed.
        """
        if subscription_id in self._subscriptions:
            del self._subscriptions[subscription_id]
            logger.debug(f"Unsubscribed {subscription_id}")
            return True
        return False

    def off_many(self, subscription_ids: List[str]) -> None:
        """Unsubscribe from multiple subscriptions."""
        for sub_id in subscription_ids:
            self.off(sub_id)

    def _get_matching_subscriptions(
        self,
        event_type: str
    ) -> List[EventSubscription]:
        """Get all subscriptions matching an event type."""
        matching = []

        for sub in self._subscriptions.values():
            if sub.matches(event_type):
                matching.append(sub)

        return matching

    # =========================================================================
    # Vector Clock
    # =========================================================================

    def update_vector_clock(self, external_clock: VectorClock) -> None:
        """
        Update vector clock from external event (for distributed consistency).

        Limits service count to prevent unbounded memory growth.
        """
        for service, timestamp in external_clock.items():
            # Skip if we'd exceed the limit and this is a new service
            if (
                service not in self._vector_clock
                and len(self._vector_clock) >= MAX_VECTOR_CLOCK_SERVICES
            ):
                continue

            current = self._vector_clock.get(service, 0)
            self._vector_clock[service] = max(current, timestamp)

        # Increment our own clock
        self._vector_clock[self.service_name] = (
            self._vector_clock.get(self.service_name, 0) + 1
        )

    def get_vector_clock(self) -> VectorClock:
        """Get current vector clock state."""
        return dict(self._vector_clock)

    # =========================================================================
    # Metrics
    # =========================================================================

    def _record_metric(
        self,
        event_type: str,
        result: str,
        start_time: float,
    ) -> None:
        """Record metrics for monitoring."""
        if not self.config.enable_metrics:
            return

        # Enforce metrics size limit
        if (
            event_type not in self._metrics
            and len(self._metrics) >= MAX_METRICS_ENTRIES
        ):
            # Remove oldest entry
            oldest_key = next(iter(self._metrics))
            del self._metrics[oldest_key]

        latency_ms = (asyncio.get_event_loop().time() - start_time) * 1000

        if event_type not in self._metrics:
            self._metrics[event_type] = EventMetrics(event_type=event_type)

        metrics = self._metrics[event_type]
        metrics.count += 1

        if result == "success":
            metrics.success_count += 1
        else:
            metrics.failure_count += 1

        # Simple moving average for latency
        metrics.average_latency_ms = (
            (metrics.average_latency_ms * (metrics.count - 1) + latency_ms)
            / metrics.count
        )

    def get_metrics(self, event_type: str) -> Optional[EventMetrics]:
        """Get metrics for a specific event type."""
        return self._metrics.get(event_type)

    def get_all_metrics(self) -> List[EventMetrics]:
        """Get all metrics."""
        return list(self._metrics.values())

    def reset_metrics(self) -> None:
        """Reset all metrics."""
        self._metrics.clear()

    # =========================================================================
    # State & Cleanup
    # =========================================================================

    def get_state(self) -> Dict[str, object]:
        """Get current state (for debugging)."""
        return {
            "vector_clock": dict(self._vector_clock),
            "subscription_count": len(self._subscriptions),
            "metrics_count": len(self._metrics),
            "supabase_connected": self._supabase_connected,
        }

    async def dispose(self) -> None:
        """
        Cleanup - remove all subscriptions, metrics, and connections.

        Should be called on app shutdown to prevent memory leaks.
        """
        self._disposed = True
        self._subscriptions.clear()
        self._metrics.clear()
        self._vector_clock = {self.service_name: 0}

        if self._supabase_client:
            await self._supabase_client.disconnect()

        logger.info("EventBus disposed")


# =========================================================================
# Global Instance
# =========================================================================

_global_event_bus: Optional[EventBus] = None


def get_event_bus() -> EventBus:
    """
    Get the global event bus instance.

    Non-breaking: This doesn't affect existing code until they call this function.
    """
    global _global_event_bus

    if _global_event_bus is None:
        _global_event_bus = EventBus("python-backend")

    return _global_event_bus


def create_event_bus(
    service_name: str,
    config: Optional[EventBusConfig] = None,
) -> EventBus:
    """
    Create a new isolated event bus (for testing or multi-project scenarios).

    Args:
        service_name: Name of the service/component.
        config: Optional configuration.

    Returns:
        New EventBus instance.
    """
    return EventBus(service_name, config)


async def init_event_bus(service_name: str = "python-backend") -> EventBus:
    """
    Initialize and connect the global event bus.

    Args:
        service_name: Name of the service.

    Returns:
        Connected EventBus instance.
    """
    global _global_event_bus

    _global_event_bus = EventBus(service_name)
    await _global_event_bus.connect()

    return _global_event_bus


async def shutdown_event_bus() -> None:
    """Shutdown the global event bus."""
    global _global_event_bus

    if _global_event_bus:
        await _global_event_bus.dispose()
        _global_event_bus = None
