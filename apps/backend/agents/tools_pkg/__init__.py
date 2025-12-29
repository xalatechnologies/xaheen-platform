"""
Custom MCP Tools for Xaheen Agents
========================================

This module provides custom MCP tools that agents can use for reliable
operations on xaheen data structures. These tools replace prompt-based
JSON manipulation with guaranteed-correct operations.

Benefits:
- 100% reliable JSON operations (no malformed output)
- Reduced context usage (tool definitions << prompt instructions)
- Type-safe with proper error handling
- Each agent only sees tools relevant to their role via allowed_tools

Usage:
    from auto_claude_tools import create_xaheen_mcp_server, get_allowed_tools

    # Create the MCP server
    mcp_server = create_xaheen_mcp_server(spec_dir, project_dir)

    # Get allowed tools for a specific agent type
    allowed_tools = get_allowed_tools("coder")

    # Use in ClaudeAgentOptions
    options = ClaudeAgentOptions(
        mcp_servers={"xaheen": mcp_server},
        allowed_tools=allowed_tools,
        ...
    )
"""

from .models import (
    ELECTRON_TOOLS,
    IDEATION_TOOLS,
    TOOL_ADD_IDEATION_ITEM,
    TOOL_GET_BUILD_PROGRESS,
    TOOL_GET_IDEATION_SUMMARY,
    TOOL_GET_SESSION_CONTEXT,
    TOOL_MARK_IDEATION_FIXED,
    TOOL_QUERY_IDEATION,
    TOOL_RECORD_DISCOVERY,
    TOOL_RECORD_GOTCHA,
    TOOL_UPDATE_QA_STATUS,
    TOOL_UPDATE_SUBTASK_STATUS,
    is_electron_mcp_enabled,
)
from .permissions import get_allowed_tools
from .registry import create_xaheen_mcp_server, is_tools_available

__all__ = [
    # Main API
    "create_xaheen_mcp_server",
    "get_allowed_tools",
    "is_tools_available",
    # Tool name constants
    "TOOL_UPDATE_SUBTASK_STATUS",
    "TOOL_GET_BUILD_PROGRESS",
    "TOOL_RECORD_DISCOVERY",
    "TOOL_RECORD_GOTCHA",
    "TOOL_GET_SESSION_CONTEXT",
    "TOOL_UPDATE_QA_STATUS",
    # Ideation tools
    "TOOL_QUERY_IDEATION",
    "TOOL_MARK_IDEATION_FIXED",
    "TOOL_ADD_IDEATION_ITEM",
    "TOOL_GET_IDEATION_SUMMARY",
    "IDEATION_TOOLS",
    # Electron MCP
    "ELECTRON_TOOLS",
    "is_electron_mcp_enabled",
]
