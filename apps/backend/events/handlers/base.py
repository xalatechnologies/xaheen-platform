"""
Base Event Handler Interface
============================

Defines the base handler interface for event processing.
Handlers can be sync or async and are invoked by the EventBus.
"""

import asyncio
import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional, Set, Union

from ..types import Event, EventType

logger = logging.getLogger(__name__)


class EventHandler(ABC):
    """
    Abstract base class for event handlers.

    Handlers process events matching their subscribed patterns.
    """

    # Patterns this handler subscribes to
    patterns: List[str] = []

    # Handler priority (lower = earlier execution)
    priority: int = 50

    # Whether this handler is async
    is_async: bool = False

    def __init__(self):
        self._subscription_ids: List[str] = []

    @abstractmethod
    def handle(self, event: Event) -> None:
        """
        Handle an event synchronously.

        Override this for sync handlers.

        Args:
            event: The event to handle.
        """
        pass

    async def handle_async(self, event: Event) -> None:
        """
        Handle an event asynchronously.

        Override this for async handlers. Default implementation
        calls the sync handle() method.

        Args:
            event: The event to handle.
        """
        self.handle(event)

    def register(self, bus: "EventBus") -> List[str]:
        """
        Register this handler with an event bus.

        Args:
            bus: The EventBus to register with.

        Returns:
            List of subscription IDs.
        """
        from ..bus import EventBus

        for pattern in self.patterns:
            if self.is_async:
                sub_id = bus.on(pattern, self.handle_async, self.priority)
            else:
                sub_id = bus.on(pattern, self.handle, self.priority)
            self._subscription_ids.append(sub_id)

        logger.debug(
            f"Registered handler {self.__class__.__name__} "
            f"for patterns: {self.patterns}"
        )
        return self._subscription_ids

    def unregister(self, bus: "EventBus") -> None:
        """
        Unregister this handler from an event bus.

        Args:
            bus: The EventBus to unregister from.
        """
        from ..bus import EventBus

        bus.off_many(self._subscription_ids)
        self._subscription_ids.clear()
        logger.debug(f"Unregistered handler {self.__class__.__name__}")


class AsyncEventHandler(EventHandler):
    """Base class for async event handlers."""

    is_async: bool = True

    def handle(self, event: Event) -> None:
        """Sync handle - runs async handler in event loop."""
        asyncio.create_task(self.handle_async(event))

    @abstractmethod
    async def handle_async(self, event: Event) -> None:
        """Handle an event asynchronously."""
        pass


@dataclass
class HandlerConfig:
    """Configuration for a handler."""
    enabled: bool = True
    priority: int = 50
    patterns: List[str] = field(default_factory=list)
    options: Dict[str, object] = field(default_factory=dict)


class HandlerRegistry:
    """
    Registry for event handlers.

    Manages handler lifecycle and registration with the event bus.
    """

    def __init__(self):
        self._handlers: Dict[str, EventHandler] = {}
        self._bus: Optional["EventBus"] = None

    def register(
        self,
        name: str,
        handler: EventHandler,
        config: Optional[HandlerConfig] = None,
    ) -> None:
        """
        Register a handler.

        Args:
            name: Unique name for the handler.
            handler: The handler instance.
            config: Optional configuration.
        """
        if config:
            if config.patterns:
                handler.patterns = config.patterns
            handler.priority = config.priority

        self._handlers[name] = handler

        # Auto-register with bus if connected
        if self._bus:
            handler.register(self._bus)

        logger.info(f"Registered handler: {name}")

    def unregister(self, name: str) -> bool:
        """
        Unregister a handler.

        Args:
            name: Handler name.

        Returns:
            True if handler was found and unregistered.
        """
        if name in self._handlers:
            handler = self._handlers.pop(name)
            if self._bus:
                handler.unregister(self._bus)
            logger.info(f"Unregistered handler: {name}")
            return True
        return False

    def connect(self, bus: "EventBus") -> None:
        """
        Connect all registered handlers to an event bus.

        Args:
            bus: The EventBus to connect to.
        """
        from ..bus import EventBus

        self._bus = bus
        for name, handler in self._handlers.items():
            handler.register(bus)
            logger.debug(f"Connected handler {name} to bus")

    def disconnect(self) -> None:
        """Disconnect all handlers from the event bus."""
        if self._bus:
            for name, handler in self._handlers.items():
                handler.unregister(self._bus)
            self._bus = None
            logger.info("Disconnected all handlers from bus")

    def get_handler(self, name: str) -> Optional[EventHandler]:
        """Get a handler by name."""
        return self._handlers.get(name)

    def list_handlers(self) -> List[str]:
        """List all registered handler names."""
        return list(self._handlers.keys())


# =========================================================================
# Common Handler Implementations
# =========================================================================

class LoggingHandler(EventHandler):
    """Handler that logs all events."""

    patterns = ["*"]
    priority = 100  # Low priority - runs last

    def __init__(self, log_level: int = logging.INFO):
        super().__init__()
        self.log_level = log_level

    def handle(self, event: Event) -> None:
        logger.log(
            self.log_level,
            f"Event: {event.type} | Source: {event.source} | "
            f"Project: {event.project_id}"
        )


class FilterHandler(EventHandler):
    """Handler that filters events based on a predicate."""

    def __init__(
        self,
        predicate: Callable[[Event], bool],
        inner_handler: EventHandler,
    ):
        super().__init__()
        self.predicate = predicate
        self.inner_handler = inner_handler
        self.patterns = inner_handler.patterns
        self.priority = inner_handler.priority
        self.is_async = inner_handler.is_async

    def handle(self, event: Event) -> None:
        if self.predicate(event):
            self.inner_handler.handle(event)

    async def handle_async(self, event: Event) -> None:
        if self.predicate(event):
            await self.inner_handler.handle_async(event)


class CompositeHandler(EventHandler):
    """Handler that delegates to multiple handlers."""

    def __init__(self, handlers: List[EventHandler]):
        super().__init__()
        self.handlers = handlers

        # Collect all patterns
        all_patterns: Set[str] = set()
        for h in handlers:
            all_patterns.update(h.patterns)
        self.patterns = list(all_patterns)

        # Use lowest priority
        self.priority = min(h.priority for h in handlers) if handlers else 50

        # Async if any handler is async
        self.is_async = any(h.is_async for h in handlers)

    def handle(self, event: Event) -> None:
        for handler in self.handlers:
            try:
                handler.handle(event)
            except Exception as e:
                logger.error(
                    f"Handler {handler.__class__.__name__} failed: {e}"
                )

    async def handle_async(self, event: Event) -> None:
        for handler in self.handlers:
            try:
                if handler.is_async:
                    await handler.handle_async(event)
                else:
                    handler.handle(event)
            except Exception as e:
                logger.error(
                    f"Handler {handler.__class__.__name__} failed: {e}"
                )


class RetryHandler(AsyncEventHandler):
    """Handler that retries on failure with exponential backoff."""

    def __init__(
        self,
        inner_handler: AsyncEventHandler,
        max_retries: int = 3,
        base_delay_seconds: float = 1.0,
    ):
        super().__init__()
        self.inner_handler = inner_handler
        self.max_retries = max_retries
        self.base_delay_seconds = base_delay_seconds
        self.patterns = inner_handler.patterns
        self.priority = inner_handler.priority

    async def handle_async(self, event: Event) -> None:
        last_error: Optional[Exception] = None

        for attempt in range(self.max_retries + 1):
            try:
                await self.inner_handler.handle_async(event)
                return
            except Exception as e:
                last_error = e
                if attempt < self.max_retries:
                    delay = self.base_delay_seconds * (2 ** attempt)
                    logger.warning(
                        f"Handler failed (attempt {attempt + 1}), "
                        f"retrying in {delay}s: {e}"
                    )
                    await asyncio.sleep(delay)

        logger.error(
            f"Handler failed after {self.max_retries + 1} attempts: {last_error}"
        )
        raise last_error  # type: ignore


# Global registry instance
_global_registry: Optional[HandlerRegistry] = None


def get_handler_registry() -> HandlerRegistry:
    """Get the global handler registry."""
    global _global_registry

    if _global_registry is None:
        _global_registry = HandlerRegistry()

    return _global_registry
