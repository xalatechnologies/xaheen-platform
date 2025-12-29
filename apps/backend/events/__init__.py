"""
Events Package
==============

Python backend events module that connects to the existing Supabase infrastructure.
Provides event-driven architecture for the XAHEEN autonomous coding framework.

Features:
- Async Supabase client for job_queue and event_log tables
- EventBus with subscribe/publish pattern and wildcard matching
- Vector clock for distributed causality tracking
- Fallback to local asyncio when Supabase unavailable
- Backward compatibility with implementation_plan.json

Usage:
    from events import get_event_bus, init_event_bus, EventType

    # Initialize the event bus (connects to Supabase)
    bus = await init_event_bus()

    # Subscribe to events
    bus.on("subtask:*", handle_subtask)
    bus.on("build:started", handle_build_started)

    # Emit events
    await bus.emit(
        event_type=EventType.SUBTASK_COMPLETED.value,
        source="coder-agent",
        project_id="my-project",
        payload={"subtask_id": "001", "result": "success"},
    )

    # Shutdown
    await shutdown_event_bus()

Supabase Configuration:
    Set these environment variables:
    - SUPABASE_URL: Your Supabase project URL
    - SUPABASE_ANON_KEY: Your Supabase anon key
    - SUPABASE_SERVICE_ROLE_KEY: (Optional) Service role key for admin operations

Tables Used (must exist in Supabase):
    - event_log: Event persistence and audit trail
    - job_queue: Async job processing
    - dead_letter_queue: Failed job storage
"""

# Types
from .types import (
    # Enums
    EventCategory,
    EventType,
    JobPriority,
    JobStatus,
    # Data classes
    BaseEvent,
    Event,
    Job,
    EventSubscription,
    EventMetrics,
    JobMetrics,
    SystemHealth,
    # Vector clock utilities
    VectorClock,
    merge_vector_clocks,
    happened_before,
    are_concurrent,
)

# Event Bus
from .bus import (
    EventBus,
    EventBusConfig,
    get_event_bus,
    create_event_bus,
    init_event_bus,
    shutdown_event_bus,
)

# Supabase Client
from .supabase_client import (
    SupabaseConfig,
    SupabaseEventClient,
    get_supabase_client,
    create_supabase_client,
)

# Handlers
from .handlers import (
    EventHandler,
    AsyncEventHandler,
    HandlerConfig,
    HandlerRegistry,
    LoggingHandler,
    FilterHandler,
    CompositeHandler,
    RetryHandler,
    get_handler_registry,
)

# Compatibility
from .compat import (
    FileEventAdapter,
    PlanFileHandler,
    create_file_adapter,
)


__all__ = [
    # Enums
    "EventCategory",
    "EventType",
    "JobPriority",
    "JobStatus",
    # Data classes
    "BaseEvent",
    "Event",
    "Job",
    "EventSubscription",
    "EventMetrics",
    "JobMetrics",
    "SystemHealth",
    # Vector clock
    "VectorClock",
    "merge_vector_clocks",
    "happened_before",
    "are_concurrent",
    # Event Bus
    "EventBus",
    "EventBusConfig",
    "get_event_bus",
    "create_event_bus",
    "init_event_bus",
    "shutdown_event_bus",
    # Supabase Client
    "SupabaseConfig",
    "SupabaseEventClient",
    "get_supabase_client",
    "create_supabase_client",
    # Handlers
    "EventHandler",
    "AsyncEventHandler",
    "HandlerConfig",
    "HandlerRegistry",
    "LoggingHandler",
    "FilterHandler",
    "CompositeHandler",
    "RetryHandler",
    "get_handler_registry",
    # Compatibility
    "FileEventAdapter",
    "PlanFileHandler",
    "create_file_adapter",
]
