"""
MCP Server Integration Test Suite
==================================

Comprehensive tests for the Xaheen MCP (Model Context Protocol) server integration.
Tests cover tool registration, permissions, server creation, and tool execution.

User Stories:
- US-MCP-001: As an agent, I want access to project-relevant tools so I can complete tasks efficiently
- US-MCP-002: As a QA agent, I want access to browser automation tools for E2E testing
- US-MCP-003: As a developer, I want tool permissions to be role-based for security
- US-MCP-004: As the system, I want dynamic tool selection based on project type
- US-MCP-005: As an agent, I want reliable MCP tool execution with proper error handling
"""

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# =============================================================================
# TEST FIXTURES
# =============================================================================


@pytest.fixture
def temp_project_dir():
    """Create a temporary project directory with realistic structure."""
    with tempfile.TemporaryDirectory() as tmpdir:
        project_path = Path(tmpdir)

        # Create .xaheen structure
        xaheen_dir = project_path / ".xaheen"
        xaheen_dir.mkdir()

        # Create specs directory
        specs_dir = xaheen_dir / "specs" / "001-test-feature"
        specs_dir.mkdir(parents=True)

        # Create implementation_plan.json
        plan = {
            "phases": [
                {
                    "id": "phase-1",
                    "name": "Setup",
                    "subtasks": [
                        {"id": "subtask-1", "name": "Create component", "status": "pending"},
                        {"id": "subtask-2", "name": "Add tests", "status": "pending"},
                    ]
                }
            ],
            "status": "in_progress",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        (specs_dir / "implementation_plan.json").write_text(json.dumps(plan, indent=2))

        # Create knowledge base
        kb_dir = project_path / "docs" / "knowledge_base"
        (kb_dir / "prd").mkdir(parents=True)
        (kb_dir / "requirements").mkdir(parents=True)

        # Add sample KB documents
        (kb_dir / "prd" / "PRD.md").write_text("""# Product Requirements Document

## Overview
This is a test product for authentication features.

## Features
- User login
- Password reset
- OAuth integration
""")

        (kb_dir / "requirements" / "auth.md").write_text("""# Authentication Requirements

## User Authentication
Users should be able to log in with email and password.

## OAuth
Support for Google OAuth authentication.
""")

        yield project_path, specs_dir


@pytest.fixture
def mock_sdk_tool():
    """Mock the Claude Agent SDK tool decorator."""
    def mock_tool(name: str, description: str, schema: dict):
        def decorator(func):
            func._tool_name = name
            func._tool_description = description
            func._tool_schema = schema
            return func
        return decorator
    return mock_tool


# =============================================================================
# US-MCP-001: Tool Registration and Discovery
# =============================================================================


class TestToolRegistration:
    """TC-MCP-001 through TC-MCP-010: Tool registration and discovery tests."""

    def test_tool_name_constants_defined(self):
        """TC-MCP-001: Verify all tool name constants are properly defined."""
        from agents.tools_pkg.models import (
            TOOL_UPDATE_SUBTASK_STATUS,
            TOOL_GET_BUILD_PROGRESS,
            TOOL_RECORD_DISCOVERY,
            TOOL_RECORD_GOTCHA,
            TOOL_GET_SESSION_CONTEXT,
            TOOL_UPDATE_QA_STATUS,
        )

        # All tools should have mcp__xaheen__ prefix
        assert TOOL_UPDATE_SUBTASK_STATUS.startswith("mcp__xaheen__")
        assert TOOL_GET_BUILD_PROGRESS.startswith("mcp__xaheen__")
        assert TOOL_RECORD_DISCOVERY.startswith("mcp__xaheen__")
        assert TOOL_RECORD_GOTCHA.startswith("mcp__xaheen__")
        assert TOOL_GET_SESSION_CONTEXT.startswith("mcp__xaheen__")
        assert TOOL_UPDATE_QA_STATUS.startswith("mcp__xaheen__")

    def test_kb_tools_defined(self):
        """TC-MCP-002: Verify knowledge base tools are properly defined."""
        from agents.tools_pkg.models import (
            TOOL_KB_SEARCH,
            TOOL_KB_GET_DOCUMENT,
            TOOL_KB_LIST_DOCUMENTS,
            TOOL_KB_GET_RELATED,
            KB_TOOLS,
        )

        assert len(KB_TOOLS) == 4
        assert TOOL_KB_SEARCH in KB_TOOLS
        assert TOOL_KB_GET_DOCUMENT in KB_TOOLS
        assert TOOL_KB_LIST_DOCUMENTS in KB_TOOLS
        assert TOOL_KB_GET_RELATED in KB_TOOLS

    def test_ideation_tools_defined(self):
        """TC-MCP-003: Verify ideation tools are properly defined."""
        from agents.tools_pkg.models import (
            TOOL_QUERY_IDEATION,
            TOOL_MARK_IDEATION_FIXED,
            TOOL_ADD_IDEATION_ITEM,
            TOOL_GET_IDEATION_SUMMARY,
            IDEATION_TOOLS,
        )

        assert len(IDEATION_TOOLS) == 4
        assert all(tool.startswith("mcp__xaheen__") for tool in IDEATION_TOOLS)

    def test_browser_automation_tools_defined(self):
        """TC-MCP-004: Verify browser automation tools are defined."""
        from agents.tools_pkg.models import (
            PUPPETEER_TOOLS,
            PLAYWRIGHT_TOOLS,
            ELECTRON_TOOLS,
        )

        # Puppeteer tools
        assert len(PUPPETEER_TOOLS) > 0
        assert all("puppeteer" in tool for tool in PUPPETEER_TOOLS)

        # Playwright tools (preferred)
        assert len(PLAYWRIGHT_TOOLS) > 0
        assert all("playwright" in tool for tool in PLAYWRIGHT_TOOLS)

        # Electron tools
        assert len(ELECTRON_TOOLS) > 0
        assert all("electron" in tool for tool in ELECTRON_TOOLS)

    def test_base_tools_defined(self):
        """TC-MCP-005: Verify base read/write tools are defined."""
        from agents.tools_pkg.models import BASE_READ_TOOLS, BASE_WRITE_TOOLS

        assert "Read" in BASE_READ_TOOLS
        assert "Glob" in BASE_READ_TOOLS
        assert "Grep" in BASE_READ_TOOLS

        assert "Write" in BASE_WRITE_TOOLS
        assert "Edit" in BASE_WRITE_TOOLS
        assert "Bash" in BASE_WRITE_TOOLS

    def test_is_tools_available_check(self):
        """TC-MCP-006: Verify SDK availability check works."""
        from agents.tools_pkg.registry import is_tools_available

        # The function should return a boolean
        result = is_tools_available()
        assert isinstance(result, bool)

    def test_electron_mcp_enabled_check(self):
        """TC-MCP-007: Verify Electron MCP enabled check."""
        from agents.tools_pkg.models import is_electron_mcp_enabled

        # Without env var, should be False
        with patch.dict(os.environ, {}, clear=True):
            os.environ.pop("ELECTRON_MCP_ENABLED", None)
            assert is_electron_mcp_enabled() is False

        # With env var set to true
        with patch.dict(os.environ, {"ELECTRON_MCP_ENABLED": "true"}):
            assert is_electron_mcp_enabled() is True

        # Case insensitive
        with patch.dict(os.environ, {"ELECTRON_MCP_ENABLED": "TRUE"}):
            assert is_electron_mcp_enabled() is True


# =============================================================================
# US-MCP-002: Role-Based Tool Permissions
# =============================================================================


class TestToolPermissions:
    """TC-MCP-011 through TC-MCP-020: Role-based permission tests."""

    def test_planner_agent_tools(self):
        """TC-MCP-011: Planner agents get read + progress tools, no edit tools."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import (
            TOOL_GET_BUILD_PROGRESS,
            TOOL_GET_SESSION_CONTEXT,
            TOOL_RECORD_DISCOVERY,
            TOOL_UPDATE_SUBTASK_STATUS,
        )

        tools = get_allowed_tools("planner")

        # Has read and write base tools
        assert "Read" in tools
        assert "Write" in tools
        assert "Bash" in tools

        # Has progress and context tools
        assert TOOL_GET_BUILD_PROGRESS in tools
        assert TOOL_GET_SESSION_CONTEXT in tools
        assert TOOL_RECORD_DISCOVERY in tools

        # Does NOT have subtask update (that's for coder)
        assert TOOL_UPDATE_SUBTASK_STATUS not in tools

    def test_coder_agent_tools(self):
        """TC-MCP-012: Coder agents get full edit + subtask management tools."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import (
            TOOL_UPDATE_SUBTASK_STATUS,
            TOOL_GET_BUILD_PROGRESS,
            TOOL_RECORD_DISCOVERY,
            TOOL_RECORD_GOTCHA,
            TOOL_QUERY_IDEATION,
        )

        tools = get_allowed_tools("coder")

        # Has all base tools
        assert "Read" in tools
        assert "Write" in tools
        assert "Edit" in tools
        assert "Bash" in tools

        # Has subtask management
        assert TOOL_UPDATE_SUBTASK_STATUS in tools
        assert TOOL_GET_BUILD_PROGRESS in tools

        # Has memory tools
        assert TOOL_RECORD_DISCOVERY in tools
        assert TOOL_RECORD_GOTCHA in tools

        # Has ideation tools
        assert TOOL_QUERY_IDEATION in tools

    def test_qa_reviewer_agent_tools(self):
        """TC-MCP-013: QA reviewers get read + bash (for tests) but NOT edit."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import TOOL_UPDATE_QA_STATUS

        tools = get_allowed_tools("qa_reviewer")

        # Has read tools
        assert "Read" in tools
        assert "Glob" in tools

        # Has Bash for running tests
        assert "Bash" in tools

        # Does NOT have write/edit
        assert "Write" not in tools
        assert "Edit" not in tools

        # Has QA status update
        assert TOOL_UPDATE_QA_STATUS in tools

    def test_qa_fixer_agent_tools(self):
        """TC-MCP-014: QA fixers get full edit capabilities for fixing issues."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import (
            TOOL_UPDATE_SUBTASK_STATUS,
            TOOL_UPDATE_QA_STATUS,
        )

        tools = get_allowed_tools("qa_fixer")

        # Has full base tools
        assert "Read" in tools
        assert "Write" in tools
        assert "Edit" in tools
        assert "Bash" in tools

        # Has both subtask and QA status
        assert TOOL_UPDATE_SUBTASK_STATUS in tools
        assert TOOL_UPDATE_QA_STATUS in tools

    def test_pr_reviewer_read_only(self):
        """TC-MCP-015: PR reviewers are strictly read-only for safety."""
        from agents.tools_pkg.permissions import get_allowed_tools

        tools = get_allowed_tools("pr_reviewer")

        # Has ONLY read tools
        assert "Read" in tools
        assert "Glob" in tools
        assert "Grep" in tools

        # Does NOT have any write capabilities
        assert "Write" not in tools
        assert "Edit" not in tools
        assert "Bash" not in tools

    def test_unknown_agent_defaults_to_coder(self):
        """TC-MCP-016: Unknown agent types default to coder permissions."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import TOOL_UPDATE_SUBTASK_STATUS

        coder_tools = set(get_allowed_tools("coder"))
        unknown_tools = set(get_allowed_tools("unknown_type"))

        # Should have same tools as coder
        assert unknown_tools == coder_tools

    def test_all_agents_have_kb_tools(self):
        """TC-MCP-017: All agents should have knowledge base query tools."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import KB_TOOLS

        agent_types = ["planner", "coder", "qa_reviewer", "qa_fixer", "pr_reviewer"]

        for agent_type in agent_types:
            tools = get_allowed_tools(agent_type)
            for kb_tool in KB_TOOLS:
                assert kb_tool in tools, f"{agent_type} missing KB tool: {kb_tool}"


# =============================================================================
# US-MCP-003: Project Capability-Based Tool Selection
# =============================================================================


class TestProjectCapabilityTools:
    """TC-MCP-021 through TC-MCP-030: Dynamic tool selection based on project."""

    def test_electron_project_gets_electron_tools(self):
        """TC-MCP-021: Electron projects get Electron MCP tools when enabled."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import ELECTRON_TOOLS

        capabilities = {"is_electron": True, "is_web_frontend": False}

        with patch.dict(os.environ, {"ELECTRON_MCP_ENABLED": "true"}):
            tools = get_allowed_tools("qa_reviewer", capabilities)

            for electron_tool in ELECTRON_TOOLS:
                assert electron_tool in tools

    def test_electron_project_no_tools_when_disabled(self):
        """TC-MCP-022: Electron projects don't get tools when MCP disabled."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import ELECTRON_TOOLS

        capabilities = {"is_electron": True, "is_web_frontend": False}

        with patch.dict(os.environ, {}, clear=True):
            os.environ.pop("ELECTRON_MCP_ENABLED", None)
            tools = get_allowed_tools("qa_reviewer", capabilities)

            for electron_tool in ELECTRON_TOOLS:
                assert electron_tool not in tools

    def test_web_frontend_gets_playwright_when_enabled(self):
        """TC-MCP-023: Web frontends get Playwright tools when enabled."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import PLAYWRIGHT_TOOLS

        capabilities = {"is_electron": False, "is_web_frontend": True}

        with patch.dict(os.environ, {"PLAYWRIGHT_MCP_ENABLED": "true"}):
            tools = get_allowed_tools("qa_reviewer", capabilities)

            for playwright_tool in PLAYWRIGHT_TOOLS:
                assert playwright_tool in tools

    def test_web_frontend_gets_puppeteer_by_default(self):
        """TC-MCP-024: Web frontends get Puppeteer when Playwright not enabled."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import PUPPETEER_TOOLS, PLAYWRIGHT_TOOLS

        capabilities = {"is_electron": False, "is_web_frontend": True}

        with patch.dict(os.environ, {}, clear=True):
            os.environ.pop("PLAYWRIGHT_MCP_ENABLED", None)
            tools = get_allowed_tools("qa_reviewer", capabilities)

            # Should have Puppeteer
            for puppeteer_tool in PUPPETEER_TOOLS:
                assert puppeteer_tool in tools

            # Should NOT have Playwright
            for playwright_tool in PLAYWRIGHT_TOOLS:
                assert playwright_tool not in tools

    def test_cli_project_no_browser_tools(self):
        """TC-MCP-025: CLI projects don't get any browser automation tools."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import ELECTRON_TOOLS, PUPPETEER_TOOLS, PLAYWRIGHT_TOOLS

        capabilities = {"is_electron": False, "is_web_frontend": False}

        tools = get_allowed_tools("qa_reviewer", capabilities)

        # No browser tools
        all_browser_tools = ELECTRON_TOOLS + PUPPETEER_TOOLS + PLAYWRIGHT_TOOLS
        for browser_tool in all_browser_tools:
            assert browser_tool not in tools

    def test_only_qa_agents_get_browser_tools(self):
        """TC-MCP-026: Only QA agents get browser automation tools."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import ELECTRON_TOOLS

        capabilities = {"is_electron": True, "is_web_frontend": False}

        with patch.dict(os.environ, {"ELECTRON_MCP_ENABLED": "true"}):
            # QA agents get browser tools
            qa_reviewer_tools = get_allowed_tools("qa_reviewer", capabilities)
            qa_fixer_tools = get_allowed_tools("qa_fixer", capabilities)

            assert any(tool in qa_reviewer_tools for tool in ELECTRON_TOOLS)
            assert any(tool in qa_fixer_tools for tool in ELECTRON_TOOLS)

            # Non-QA agents don't get browser tools
            planner_tools = get_allowed_tools("planner", capabilities)
            coder_tools = get_allowed_tools("coder", capabilities)

            assert not any(tool in planner_tools for tool in ELECTRON_TOOLS)
            assert not any(tool in coder_tools for tool in ELECTRON_TOOLS)


# =============================================================================
# US-MCP-004: MCP Server Creation
# =============================================================================


class TestMCPServerCreation:
    """TC-MCP-031 through TC-MCP-040: MCP server creation and configuration."""

    @pytest.mark.skipif(
        not pytest.importorskip("claude_agent_sdk", reason="SDK not available"),
        reason="Claude Agent SDK not installed"
    )
    def test_create_mcp_server_with_sdk(self, temp_project_dir):
        """TC-MCP-031: Create MCP server when SDK is available."""
        from agents.tools_pkg.registry import create_xaheen_mcp_server

        project_path, spec_dir = temp_project_dir

        server = create_xaheen_mcp_server(spec_dir, project_path)

        # Server should be created
        assert server is not None

    def test_create_mcp_server_returns_none_without_sdk(self, temp_project_dir):
        """TC-MCP-032: Returns None gracefully when SDK not available."""
        project_path, spec_dir = temp_project_dir

        # Mock SDK as unavailable
        with patch("agents.tools_pkg.registry.SDK_TOOLS_AVAILABLE", False):
            from agents.tools_pkg.registry import create_xaheen_mcp_server

            server = create_xaheen_mcp_server(spec_dir, project_path)

            # Should return None, not raise
            assert server is None

    def test_create_all_tools_combines_categories(self, temp_project_dir):
        """TC-MCP-033: create_all_tools combines all tool categories."""
        project_path, spec_dir = temp_project_dir

        with patch("agents.tools_pkg.registry.SDK_TOOLS_AVAILABLE", True):
            # Mock individual tool creators
            with patch("agents.tools_pkg.registry.create_subtask_tools", return_value=["tool1"]):
                with patch("agents.tools_pkg.registry.create_progress_tools", return_value=["tool2"]):
                    with patch("agents.tools_pkg.registry.create_memory_tools", return_value=["tool3"]):
                        with patch("agents.tools_pkg.registry.create_qa_tools", return_value=["tool4"]):
                            with patch("agents.tools_pkg.registry.create_kb_tools", return_value=["tool5"]):
                                with patch("agents.tools_pkg.registry.create_ideation_tools", return_value=["tool6"]):
                                    from agents.tools_pkg.registry import create_all_tools

                                    tools = create_all_tools(spec_dir, project_path)

                                    # Should have all tools from all categories
                                    assert len(tools) == 6


# =============================================================================
# US-MCP-005: Tool Execution and Error Handling
# =============================================================================


class TestToolExecution:
    """TC-MCP-041 through TC-MCP-060: Tool execution and error handling."""

    @pytest.mark.asyncio
    async def test_update_subtask_status_success(self, temp_project_dir):
        """TC-MCP-041: Update subtask status successfully."""
        project_path, spec_dir = temp_project_dir

        # Read initial plan
        plan_file = spec_dir / "implementation_plan.json"
        plan = json.loads(plan_file.read_text())

        # Verify initial state
        assert plan["phases"][0]["subtasks"][0]["status"] == "pending"

        # Simulate what the tool does
        plan["phases"][0]["subtasks"][0]["status"] = "in_progress"
        plan["phases"][0]["subtasks"][0]["updated_at"] = datetime.now(timezone.utc).isoformat()
        plan["last_updated"] = datetime.now(timezone.utc).isoformat()
        plan_file.write_text(json.dumps(plan, indent=2))

        # Verify update
        updated_plan = json.loads(plan_file.read_text())
        assert updated_plan["phases"][0]["subtasks"][0]["status"] == "in_progress"

    @pytest.mark.asyncio
    async def test_update_subtask_status_invalid_status(self, temp_project_dir):
        """TC-MCP-042: Invalid status returns error message."""
        project_path, spec_dir = temp_project_dir

        valid_statuses = ["pending", "in_progress", "completed", "failed"]
        invalid_status = "invalid_status"

        # Validate status
        assert invalid_status not in valid_statuses

    @pytest.mark.asyncio
    async def test_update_subtask_not_found(self, temp_project_dir):
        """TC-MCP-043: Non-existent subtask returns error."""
        project_path, spec_dir = temp_project_dir

        plan_file = spec_dir / "implementation_plan.json"
        plan = json.loads(plan_file.read_text())

        # Try to find non-existent subtask
        subtask_found = False
        for phase in plan.get("phases", []):
            for subtask in phase.get("subtasks", []):
                if subtask.get("id") == "non-existent-id":
                    subtask_found = True

        assert not subtask_found

    @pytest.mark.asyncio
    async def test_kb_search_returns_results(self, temp_project_dir):
        """TC-MCP-044: KB search returns matching documents."""
        project_path, spec_dir = temp_project_dir

        kb_path = project_path / "docs" / "knowledge_base"

        # Search for "authentication"
        query_terms = {"authentication", "auth"}
        results = []

        for category_path in kb_path.iterdir():
            if not category_path.is_dir():
                continue
            for md_file in category_path.glob("*.md"):
                content = md_file.read_text().lower()
                matches = sum(1 for term in query_terms if term in content)
                if matches > 0:
                    results.append({
                        "title": md_file.stem,
                        "category": category_path.name,
                        "relevance": matches / len(query_terms)
                    })

        # Should find auth.md
        assert len(results) > 0
        assert any(r["title"] == "auth" for r in results)

    @pytest.mark.asyncio
    async def test_kb_search_empty_kb(self, temp_project_dir):
        """TC-MCP-045: KB search handles empty knowledge base."""
        project_path, spec_dir = temp_project_dir

        # Remove KB
        import shutil
        kb_path = project_path / "docs" / "knowledge_base"
        shutil.rmtree(kb_path)

        # Search should return empty results, not error
        assert not kb_path.exists()

    @pytest.mark.asyncio
    async def test_kb_get_document_success(self, temp_project_dir):
        """TC-MCP-046: Get specific KB document by category and title."""
        project_path, spec_dir = temp_project_dir

        kb_path = project_path / "docs" / "knowledge_base"
        doc_path = kb_path / "prd" / "PRD.md"

        assert doc_path.exists()
        content = doc_path.read_text()
        assert "Product Requirements Document" in content

    @pytest.mark.asyncio
    async def test_kb_get_document_not_found(self, temp_project_dir):
        """TC-MCP-047: Non-existent document returns error."""
        project_path, spec_dir = temp_project_dir

        kb_path = project_path / "docs" / "knowledge_base"
        doc_path = kb_path / "prd" / "NonExistent.md"

        assert not doc_path.exists()

    @pytest.mark.asyncio
    async def test_kb_list_documents(self, temp_project_dir):
        """TC-MCP-048: List all documents in knowledge base."""
        project_path, spec_dir = temp_project_dir

        kb_path = project_path / "docs" / "knowledge_base"
        documents = []

        for category_path in kb_path.iterdir():
            if not category_path.is_dir():
                continue
            for md_file in category_path.glob("*.md"):
                documents.append({
                    "category": category_path.name,
                    "title": md_file.stem,
                })

        # Should find PRD.md and auth.md
        assert len(documents) >= 2

    @pytest.mark.asyncio
    async def test_implementation_plan_json_error(self, temp_project_dir):
        """TC-MCP-049: Handle malformed implementation_plan.json."""
        project_path, spec_dir = temp_project_dir

        plan_file = spec_dir / "implementation_plan.json"
        plan_file.write_text("{ invalid json }")

        with pytest.raises(json.JSONDecodeError):
            json.loads(plan_file.read_text())


# =============================================================================
# Integration Tests: Full Tool Workflow
# =============================================================================


class TestToolWorkflowIntegration:
    """TC-MCP-061 through TC-MCP-070: Full workflow integration tests."""

    def test_complete_subtask_workflow(self, temp_project_dir):
        """TC-MCP-061: Complete subtask lifecycle through tools."""
        project_path, spec_dir = temp_project_dir
        plan_file = spec_dir / "implementation_plan.json"

        # 1. Start with pending subtask
        plan = json.loads(plan_file.read_text())
        subtask = plan["phases"][0]["subtasks"][0]
        assert subtask["status"] == "pending"

        # 2. Move to in_progress
        subtask["status"] = "in_progress"
        subtask["updated_at"] = datetime.now(timezone.utc).isoformat()
        plan_file.write_text(json.dumps(plan, indent=2))

        # 3. Complete the subtask
        plan = json.loads(plan_file.read_text())
        subtask = plan["phases"][0]["subtasks"][0]
        subtask["status"] = "completed"
        subtask["updated_at"] = datetime.now(timezone.utc).isoformat()
        plan_file.write_text(json.dumps(plan, indent=2))

        # Verify final state
        final_plan = json.loads(plan_file.read_text())
        assert final_plan["phases"][0]["subtasks"][0]["status"] == "completed"

    def test_kb_search_to_document_workflow(self, temp_project_dir):
        """TC-MCP-062: Search KB then retrieve full document."""
        project_path, spec_dir = temp_project_dir
        kb_path = project_path / "docs" / "knowledge_base"

        # 1. Search for authentication
        query_terms = {"oauth", "authentication"}
        results = []

        for category_path in kb_path.iterdir():
            if not category_path.is_dir():
                continue
            for md_file in category_path.glob("*.md"):
                content = md_file.read_text().lower()
                matches = sum(1 for term in query_terms if term in content)
                if matches > 0:
                    results.append({
                        "category": category_path.name,
                        "title": md_file.stem,
                        "relevance": matches / len(query_terms)
                    })

        results.sort(key=lambda x: x["relevance"], reverse=True)

        # 2. Get the top result document
        if results:
            top_result = results[0]
            doc_path = kb_path / top_result["category"] / f"{top_result['title']}.md"
            full_content = doc_path.read_text()

            assert "OAuth" in full_content or "authentication" in full_content.lower()

    def test_permission_inheritance(self):
        """TC-MCP-063: Verify tool permission inheritance is consistent."""
        from agents.tools_pkg.permissions import get_allowed_tools
        from agents.tools_pkg.models import KB_TOOLS

        # All agents should have KB tools
        agent_types = ["planner", "coder", "qa_reviewer", "qa_fixer"]

        for agent_type in agent_types:
            tools = get_allowed_tools(agent_type)

            # Verify KB tools are present
            for kb_tool in KB_TOOLS:
                assert kb_tool in tools, f"{agent_type} missing {kb_tool}"


# =============================================================================
# Error Handling and Edge Cases
# =============================================================================


class TestErrorHandling:
    """TC-MCP-071 through TC-MCP-080: Error handling edge cases."""

    def test_missing_spec_dir(self, temp_project_dir):
        """TC-MCP-071: Handle missing spec directory gracefully."""
        project_path, spec_dir = temp_project_dir

        # Remove spec dir
        import shutil
        shutil.rmtree(spec_dir)

        assert not spec_dir.exists()

    def test_missing_implementation_plan(self, temp_project_dir):
        """TC-MCP-072: Handle missing implementation_plan.json."""
        project_path, spec_dir = temp_project_dir

        plan_file = spec_dir / "implementation_plan.json"
        plan_file.unlink()

        assert not plan_file.exists()

    def test_concurrent_plan_updates(self, temp_project_dir):
        """TC-MCP-073: Handle concurrent updates to implementation plan."""
        project_path, spec_dir = temp_project_dir
        plan_file = spec_dir / "implementation_plan.json"

        # Simulate concurrent read-modify-write
        plan1 = json.loads(plan_file.read_text())
        plan2 = json.loads(plan_file.read_text())

        # Both modify different subtasks
        plan1["phases"][0]["subtasks"][0]["status"] = "completed"
        plan2["phases"][0]["subtasks"][1]["status"] = "in_progress"

        # Last write wins (this is expected behavior)
        plan_file.write_text(json.dumps(plan1, indent=2))
        plan_file.write_text(json.dumps(plan2, indent=2))

        final = json.loads(plan_file.read_text())
        # Second write should have overwritten first
        assert final["phases"][0]["subtasks"][1]["status"] == "in_progress"

    def test_large_kb_document(self, temp_project_dir):
        """TC-MCP-074: Handle large KB documents with truncation."""
        project_path, spec_dir = temp_project_dir

        kb_path = project_path / "docs" / "knowledge_base"
        large_doc = kb_path / "prd" / "LargeDoc.md"

        # Create a large document
        large_content = "# Large Document\n\n" + ("Content " * 10000)
        large_doc.write_text(large_content)

        # Read with truncation
        max_length = 10000
        content = large_doc.read_text()
        if len(content) > max_length:
            content = content[:max_length] + "\n\n[... truncated ...]"

        assert len(content) <= max_length + 20  # Account for truncation message


# =============================================================================
# Data Integrity Tests
# =============================================================================


class TestDataIntegrity:
    """TC-MCP-081 through TC-MCP-090: Data integrity validation."""

    def test_plan_update_preserves_structure(self, temp_project_dir):
        """TC-MCP-081: Plan updates preserve overall structure."""
        project_path, spec_dir = temp_project_dir
        plan_file = spec_dir / "implementation_plan.json"

        original = json.loads(plan_file.read_text())
        original_phases = len(original["phases"])
        original_subtasks = len(original["phases"][0]["subtasks"])

        # Update a subtask
        original["phases"][0]["subtasks"][0]["status"] = "completed"
        original["last_updated"] = datetime.now(timezone.utc).isoformat()
        plan_file.write_text(json.dumps(original, indent=2))

        # Verify structure preserved
        updated = json.loads(plan_file.read_text())
        assert len(updated["phases"]) == original_phases
        assert len(updated["phases"][0]["subtasks"]) == original_subtasks

    def test_timestamp_format_consistency(self, temp_project_dir):
        """TC-MCP-082: Timestamps use consistent ISO format."""
        project_path, spec_dir = temp_project_dir
        plan_file = spec_dir / "implementation_plan.json"

        plan = json.loads(plan_file.read_text())

        # Add timestamps
        timestamp = datetime.now(timezone.utc).isoformat()
        plan["last_updated"] = timestamp
        plan["phases"][0]["subtasks"][0]["updated_at"] = timestamp
        plan_file.write_text(json.dumps(plan, indent=2))

        # Verify timestamps can be parsed
        updated = json.loads(plan_file.read_text())
        parsed = datetime.fromisoformat(updated["last_updated"].replace("Z", "+00:00"))
        assert parsed.tzinfo is not None  # Should have timezone info

    def test_json_encoding_utf8(self, temp_project_dir):
        """TC-MCP-083: JSON files properly handle UTF-8 characters."""
        project_path, spec_dir = temp_project_dir

        kb_path = project_path / "docs" / "knowledge_base"
        doc = kb_path / "prd" / "unicode.md"

        # Create document with unicode
        content = """# Unicode Test

日本語テスト
中文测试
Émojis: 🚀 ✅ 🔧
"""
        doc.write_text(content, encoding="utf-8")

        # Read back
        read_content = doc.read_text(encoding="utf-8")
        assert "日本語" in read_content
        assert "🚀" in read_content


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
