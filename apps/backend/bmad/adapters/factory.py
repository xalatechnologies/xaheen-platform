"""
Adapter Factory

Provides factory functions for creating and managing framework adapters.
"""

from typing import Dict, Optional, Type

from bmad.adapters.base import FrameworkAdapter


_adapters: Dict[str, Type[FrameworkAdapter]] = {}


def register_adapter(name: str, adapter_class: Type[FrameworkAdapter]) -> None:
    """
    Register a framework adapter.
    
    Args:
        name: The adapter name (e.g., 'bmad', 'native')
        adapter_class: The adapter class to register
        
    Raises:
        ValueError: If an adapter with the same name is already registered
    """
    if name in _adapters:
        raise ValueError(f"Adapter '{name}' is already registered")
    
    if not issubclass(adapter_class, FrameworkAdapter):
        raise TypeError(f"Adapter class must inherit from FrameworkAdapter")
    
    _adapters[name] = adapter_class


def unregister_adapter(name: str) -> bool:
    """
    Unregister a framework adapter.
    
    Args:
        name: The adapter name to unregister
        
    Returns:
        True if the adapter was unregistered, False if it wasn't registered
    """
    if name in _adapters:
        del _adapters[name]
        return True
    return False


def get_adapter(name: str) -> Optional[FrameworkAdapter]:
    """
    Get a framework adapter instance by name.
    
    Args:
        name: The adapter name (e.g., 'bmad', 'native')
        
    Returns:
        An instance of the adapter, or None if not found
    """
    adapter_class = _adapters.get(name)
    if adapter_class is None:
        return None
    return adapter_class()


def list_adapters() -> list[str]:
    """
    List all registered adapter names.
    
    Returns:
        List of registered adapter names
    """
    return list(_adapters.keys())


def clear_adapters() -> None:
    """
    Clear all registered adapters.
    
    Primarily used for testing.
    """
    _adapters.clear()
