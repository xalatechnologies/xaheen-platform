"""
Event Handlers Package
======================

Base handler interface and common handler implementations.
"""

from .base import (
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

__all__ = [
    # Base classes
    "EventHandler",
    "AsyncEventHandler",
    # Configuration
    "HandlerConfig",
    "HandlerRegistry",
    # Common handlers
    "LoggingHandler",
    "FilterHandler",
    "CompositeHandler",
    "RetryHandler",
    # Factory
    "get_handler_registry",
]
