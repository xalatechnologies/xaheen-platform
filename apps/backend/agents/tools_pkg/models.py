"""
Tool Models and Constants
==========================

Defines tool name constants and configuration for xaheen MCP tools.
"""

import os

# =============================================================================
# Tool Name Constants
# =============================================================================

# Xaheen MCP tool names (prefixed with mcp__xaheen__)
TOOL_UPDATE_SUBTASK_STATUS = "mcp__xaheen__update_subtask_status"
TOOL_GET_BUILD_PROGRESS = "mcp__xaheen__get_build_progress"
TOOL_RECORD_DISCOVERY = "mcp__xaheen__record_discovery"
TOOL_RECORD_GOTCHA = "mcp__xaheen__record_gotcha"
TOOL_GET_SESSION_CONTEXT = "mcp__xaheen__get_session_context"
TOOL_UPDATE_QA_STATUS = "mcp__xaheen__update_qa_status"

# Knowledge Base query tools (available to all agents)
TOOL_KB_SEARCH = "mcp__xaheen__kb_search"
TOOL_KB_GET_DOCUMENT = "mcp__xaheen__kb_get_document"
TOOL_KB_LIST_DOCUMENTS = "mcp__xaheen__kb_list_documents"
TOOL_KB_GET_RELATED = "mcp__xaheen__kb_get_related"

# All KB tools as a list
KB_TOOLS = [
    TOOL_KB_SEARCH,
    TOOL_KB_GET_DOCUMENT,
    TOOL_KB_LIST_DOCUMENTS,
    TOOL_KB_GET_RELATED,
]

# Ideation tools (for querying and updating ideation backlog)
TOOL_QUERY_IDEATION = "mcp__xaheen__query_ideation"
TOOL_MARK_IDEATION_FIXED = "mcp__xaheen__mark_ideation_fixed"
TOOL_ADD_IDEATION_ITEM = "mcp__xaheen__add_ideation_item"
TOOL_GET_IDEATION_SUMMARY = "mcp__xaheen__get_ideation_summary"

# All ideation tools as a list
IDEATION_TOOLS = [
    TOOL_QUERY_IDEATION,
    TOOL_MARK_IDEATION_FIXED,
    TOOL_ADD_IDEATION_ITEM,
    TOOL_GET_IDEATION_SUMMARY,
]

# Puppeteer MCP tools for web browser automation
# Used for web frontend validation (non-Electron web apps)
PUPPETEER_TOOLS = [
    "mcp__puppeteer__puppeteer_connect_active_tab",
    "mcp__puppeteer__puppeteer_navigate",
    "mcp__puppeteer__puppeteer_screenshot",
    "mcp__puppeteer__puppeteer_click",
    "mcp__puppeteer__puppeteer_fill",
    "mcp__puppeteer__puppeteer_select",
    "mcp__puppeteer__puppeteer_hover",
    "mcp__puppeteer__puppeteer_evaluate",
]

# Playwright MCP tools for web browser automation (preferred over Puppeteer)
# Better selector engine, improved cross-browser coverage, more stable E2E automation
# Enable with PLAYWRIGHT_MCP_ENABLED=true
PLAYWRIGHT_TOOLS = [
    "mcp__playwright__browser_navigate",
    "mcp__playwright__browser_snapshot",
    "mcp__playwright__browser_click",
    "mcp__playwright__browser_type",
    "mcp__playwright__browser_select_option",
    "mcp__playwright__browser_hover",
    "mcp__playwright__browser_evaluate",
    "mcp__playwright__browser_take_screenshot",
    "mcp__playwright__browser_wait_for",
    "mcp__playwright__browser_press_key",
    "mcp__playwright__browser_tabs",
    "mcp__playwright__browser_close",
]

# Electron MCP tools for desktop app automation (when ELECTRON_MCP_ENABLED is set)
# Uses electron-mcp-server to connect to Electron apps via Chrome DevTools Protocol.
# Electron app must be started with --remote-debugging-port=9222 (or ELECTRON_DEBUG_PORT).
# These tools are only available to QA agents (qa_reviewer, qa_fixer), not Coder/Planner.
ELECTRON_TOOLS = [
    "mcp__electron__get_electron_window_info",  # Get info about running Electron windows
    "mcp__electron__take_screenshot",  # Capture screenshot of Electron window
    "mcp__electron__send_command_to_electron",  # Send commands (click, fill, evaluate JS)
    "mcp__electron__read_electron_logs",  # Read console logs from Electron app
]

# Base tools available to all agents
BASE_READ_TOOLS = ["Read", "Glob", "Grep"]
BASE_WRITE_TOOLS = ["Write", "Edit", "Bash"]

# =============================================================================
# Configuration
# =============================================================================


def is_electron_mcp_enabled() -> bool:
    """
    Check if Electron MCP server integration is enabled.

    Requires ELECTRON_MCP_ENABLED to be set to 'true'.
    When enabled, QA agents can use Electron MCP tools to connect to Electron apps
    via Chrome DevTools Protocol on the configured debug port.
    """
    return os.environ.get("ELECTRON_MCP_ENABLED", "").lower() == "true"
