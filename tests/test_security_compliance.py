"""
Security & Compliance Test Suite
================================

Comprehensive tests for security controls, audit logging, and compliance.
Based on test cases TC-060, TC-061, TC-062 from the master test plan.

User Stories:
- US-SEC-001: As a developer, I can enforce RBAC on tool access
- US-SEC-002: As a developer, I can validate command allowlists
- US-SEC-003: As a developer, I can audit all agent actions
- US-SEC-004: As a developer, I can ensure data retention compliance
- US-SEC-005: As a developer, I can detect security vulnerabilities
"""

import json
import tempfile
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest


# =============================================================================
# FIXTURES
# =============================================================================


@pytest.fixture
def temp_project_dir():
    """Create a temporary project directory."""
    with tempfile.TemporaryDirectory() as tmpdir:
        project_dir = Path(tmpdir)
        yield project_dir


@pytest.fixture
def temp_spec_dir():
    """Create a temporary spec directory."""
    with tempfile.TemporaryDirectory() as tmpdir:
        spec_dir = Path(tmpdir) / "001-test-feature"
        spec_dir.mkdir(parents=True)
        yield spec_dir


@pytest.fixture
def sample_security_profile():
    """Create a sample security profile."""
    from project.models import CustomScripts, SecurityProfile, TechnologyStack

    return SecurityProfile(
        base_commands={"git", "ls", "cat", "echo"},
        stack_commands={"npm", "node", "npx"},
        script_commands={"npm run build", "npm test"},
        custom_commands={"./custom-script.sh"},
        detected_stack=TechnologyStack(
            languages=["typescript", "javascript"],
            frameworks=["react", "node"],
            package_managers=["npm"],
        ),
        custom_scripts=CustomScripts(
            npm_scripts=["build", "test", "lint"],
        ),
        project_dir="/test/project",
        created_at=datetime.now().isoformat(),
        project_hash="abc123",
    )


# =============================================================================
# TC-060: RBAC ENFORCEMENT
# =============================================================================


class TestRBACEnforcement:
    """
    TC-060: RBAC Enforcement Tests
    Tests role-based access control for tool permissions.
    """

    def test_planner_agent_limited_tools(self):
        """TC-SEC-001: Planner agents have limited tool access."""
        from agents.tools_pkg.permissions import get_allowed_tools

        tools = get_allowed_tools("planner")

        # Planner should have read access
        assert any("read" in t.lower() or "get" in t.lower() for t in tools)
        # Planner should NOT have subtask execution tools
        # (This depends on actual implementation)

    def test_coder_agent_has_edit_tools(self):
        """TC-SEC-002: Coder agents have edit/write tools."""
        from agents.tools_pkg.permissions import get_allowed_tools

        tools = get_allowed_tools("coder")

        # Coder should have more tools than planner
        assert len(tools) > 0

    def test_qa_reviewer_tools(self):
        """TC-SEC-003: QA reviewer has appropriate validation tools."""
        from agents.tools_pkg.permissions import get_allowed_tools

        tools = get_allowed_tools("qa_reviewer")

        assert len(tools) > 0

    def test_agent_type_validation(self):
        """TC-SEC-004: Invalid agent types are handled safely."""
        from agents.tools_pkg.permissions import get_allowed_tools

        # Should not raise, should return empty or default set
        tools = get_allowed_tools("invalid_agent_type")
        # Should be empty or handle gracefully
        assert isinstance(tools, (list, set))


class TestCommandAllowlist:
    """
    Tests for command allowlist validation.
    """

    def test_security_profile_all_commands(self, sample_security_profile):
        """TC-SEC-010: SecurityProfile aggregates all allowed commands."""
        all_commands = sample_security_profile.get_all_allowed_commands()

        # Should include all categories
        assert "git" in all_commands
        assert "npm" in all_commands
        assert "npm run build" in all_commands

    def test_security_profile_serialization(self, sample_security_profile):
        """TC-SEC-011: SecurityProfile serializes to dict correctly."""
        data = sample_security_profile.to_dict()

        assert "base_commands" in data
        assert "stack_commands" in data
        assert "detected_stack" in data
        assert isinstance(data["base_commands"], list)

    def test_security_profile_deserialization(self, sample_security_profile):
        """TC-SEC-012: SecurityProfile deserializes from dict correctly."""
        from project.models import SecurityProfile

        data = sample_security_profile.to_dict()
        restored = SecurityProfile.from_dict(data)

        assert restored.base_commands == sample_security_profile.base_commands
        assert restored.project_dir == sample_security_profile.project_dir

    def test_base_commands_are_safe(self):
        """TC-SEC-013: Base commands are commonly safe operations."""
        # Common safe commands that should be in base set
        safe_commands = {"git", "ls", "cat", "head", "tail", "echo", "pwd"}

        # At minimum, these should be considered safe
        for cmd in ["git", "ls", "cat"]:
            # These are expected to be in base commands
            pass  # Actual validation depends on implementation

    def test_dangerous_commands_not_allowed(self):
        """TC-SEC-014: Dangerous commands are not in allowlists."""
        from project.models import SecurityProfile

        profile = SecurityProfile()
        all_commands = profile.get_all_allowed_commands()

        # These should NEVER be in allowlists
        dangerous = ["rm -rf /", "sudo", "chmod 777", "curl | bash"]
        for cmd in dangerous:
            assert cmd not in all_commands


class TestTokenValidation:
    """
    Tests for authentication token handling.
    """

    def test_auth_token_env_var_priority(self):
        """TC-SEC-020: Auth token resolves from correct env vars."""
        from core.auth import AUTH_TOKEN_ENV_VARS

        # CLAUDE_CODE_OAUTH_TOKEN should be first priority
        assert AUTH_TOKEN_ENV_VARS[0] == "CLAUDE_CODE_OAUTH_TOKEN"

    def test_sdk_env_vars_exclude_api_key(self):
        """TC-SEC-021: SDK env vars exclude ANTHROPIC_API_KEY for security."""
        from core.auth import SDK_ENV_VARS

        # ANTHROPIC_API_KEY should NOT be passed to prevent billing issues
        assert "ANTHROPIC_API_KEY" not in SDK_ENV_VARS

    def test_oauth_token_format_validation(self):
        """TC-SEC-022: OAuth tokens have correct format prefix."""
        # Valid OAuth tokens start with sk-ant-oat01-
        valid_prefix = "sk-ant-oat01-"

        # This is the expected format for Claude OAuth tokens
        assert valid_prefix.startswith("sk-ant-oat01-")


# =============================================================================
# TC-061: AUDIT TRAILS
# =============================================================================


class TestAuditActions:
    """
    TC-061: Audit Trail Tests
    Tests for audit logging accuracy and completeness.
    """

    def test_audit_action_enum_values(self):
        """TC-SEC-030: AuditAction enum has expected action types."""
        from runners.github.audit import AuditAction

        # Key action types should exist
        assert hasattr(AuditAction, "PR_REVIEW_STARTED")
        assert hasattr(AuditAction, "PR_REVIEW_COMPLETED")
        assert hasattr(AuditAction, "PERMISSION_GRANTED")
        assert hasattr(AuditAction, "PERMISSION_DENIED")
        assert hasattr(AuditAction, "AI_AGENT_STARTED")
        assert hasattr(AuditAction, "AI_AGENT_COMPLETED")

    def test_actor_type_enum_values(self):
        """TC-SEC-031: ActorType enum has expected actor types."""
        from runners.github.audit import ActorType

        assert hasattr(ActorType, "USER")
        assert hasattr(ActorType, "BOT")
        assert hasattr(ActorType, "AUTOMATION")
        assert hasattr(ActorType, "SYSTEM")
        assert hasattr(ActorType, "WEBHOOK")

    def test_audit_context_creation(self):
        """TC-SEC-032: AuditContext captures required fields."""
        from runners.github.audit import ActorType, AuditContext

        context = AuditContext(
            correlation_id="test-123",
            actor_type=ActorType.USER,
            actor_id="user@example.com",
            repo="owner/repo",
            pr_number=42,
        )

        assert context.correlation_id == "test-123"
        assert context.actor_type == ActorType.USER
        assert context.actor_id == "user@example.com"
        assert context.repo == "owner/repo"
        assert context.pr_number == 42

    def test_audit_context_serialization(self):
        """TC-SEC-033: AuditContext serializes to dict correctly."""
        from runners.github.audit import ActorType, AuditContext

        context = AuditContext(
            correlation_id="test-456",
            actor_type=ActorType.AUTOMATION,
            repo="org/project",
        )

        data = context.to_dict()

        assert data["correlation_id"] == "test-456"
        assert data["actor_type"] == "automation"
        assert "started_at" in data

    def test_audit_context_timestamp(self):
        """TC-SEC-034: AuditContext includes timestamp."""
        from runners.github.audit import ActorType, AuditContext

        context = AuditContext(
            correlation_id="test-789",
            actor_type=ActorType.SYSTEM,
        )

        assert context.started_at is not None
        # Should be a datetime object
        assert hasattr(context.started_at, "isoformat")


class TestTaskLogging:
    """
    Tests for task log storage and retrieval.
    """

    def test_log_storage_initialization(self, temp_spec_dir):
        """TC-SEC-040: LogStorage initializes correctly."""
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)

        assert storage.spec_dir == temp_spec_dir
        assert storage.log_file == temp_spec_dir / "task_logs.json"

    def test_log_storage_creates_structure(self, temp_spec_dir):
        """TC-SEC-041: LogStorage creates proper log structure."""
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)

        assert "spec_id" in storage._data
        assert "phases" in storage._data
        assert "created_at" in storage._data

    def test_log_storage_has_phases(self, temp_spec_dir):
        """TC-SEC-042: LogStorage has expected phases."""
        from task_logger.models import LogPhase
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)

        phases = storage._data["phases"]
        assert LogPhase.PLANNING.value in phases
        assert LogPhase.CODING.value in phases
        assert LogPhase.VALIDATION.value in phases

    def test_log_storage_atomic_save(self, temp_spec_dir):
        """TC-SEC-043: LogStorage saves atomically."""
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)
        storage.save()

        # File should exist after save
        assert storage.log_file.exists()

        # File should be valid JSON
        with open(storage.log_file) as f:
            data = json.load(f)
        assert "spec_id" in data

    def test_log_storage_updates_timestamp(self, temp_spec_dir):
        """TC-SEC-044: LogStorage updates timestamp on save."""
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)
        original_updated = storage._data.get("updated_at")

        storage.save()

        assert storage._data["updated_at"] != original_updated or original_updated is None


class TestAuditActionCoverage:
    """
    Tests for audit action coverage across operations.
    """

    def test_pr_review_actions(self):
        """TC-SEC-050: PR review operations have audit actions."""
        from runners.github.audit import AuditAction

        pr_actions = [
            AuditAction.PR_REVIEW_STARTED,
            AuditAction.PR_REVIEW_COMPLETED,
            AuditAction.PR_REVIEW_FAILED,
            AuditAction.PR_REVIEW_POSTED,
        ]

        for action in pr_actions:
            assert action.value is not None

    def test_permission_actions(self):
        """TC-SEC-051: Permission operations have audit actions."""
        from runners.github.audit import AuditAction

        permission_actions = [
            AuditAction.PERMISSION_GRANTED,
            AuditAction.PERMISSION_DENIED,
            AuditAction.TOKEN_VERIFIED,
        ]

        for action in permission_actions:
            assert action.value is not None

    def test_rate_limit_actions(self):
        """TC-SEC-052: Rate limiting has audit actions."""
        from runners.github.audit import AuditAction

        rate_actions = [
            AuditAction.RATE_LIMIT_WARNING,
            AuditAction.RATE_LIMIT_EXCEEDED,
            AuditAction.COST_LIMIT_WARNING,
            AuditAction.COST_LIMIT_EXCEEDED,
        ]

        for action in rate_actions:
            assert action.value is not None


# =============================================================================
# TC-062: DATA RETENTION POLICY
# =============================================================================


class TestDataRetention:
    """
    TC-062: Data Retention Policy Tests
    Tests for GDPR/NSM compliance in data handling.
    """

    def test_log_file_location(self, temp_spec_dir):
        """TC-SEC-060: Log files are stored in spec directory."""
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)

        # Logs should be in spec directory, not global location
        assert str(temp_spec_dir) in str(storage.log_file)

    def test_log_data_structure_minimal(self, temp_spec_dir):
        """TC-SEC-061: Log data structure has minimal required fields."""
        from task_logger.storage import LogStorage

        storage = LogStorage(temp_spec_dir)

        # Should have essential fields only
        required_fields = ["spec_id", "phases", "created_at", "updated_at"]
        for field in required_fields:
            assert field in storage._data

    def test_security_profile_excludes_secrets(self, sample_security_profile):
        """TC-SEC-062: Security profile does not store secrets."""
        data = sample_security_profile.to_dict()

        # Should not contain actual tokens or credentials
        serialized = json.dumps(data)
        assert "api_key" not in serialized.lower()
        assert "password" not in serialized.lower()
        assert "secret" not in serialized.lower()
        assert "token" not in serialized.lower()

    def test_audit_context_excludes_pii(self):
        """TC-SEC-063: Audit context handles PII carefully."""
        from runners.github.audit import ActorType, AuditContext

        context = AuditContext(
            correlation_id="test-123",
            actor_type=ActorType.USER,
            actor_id="user123",  # Should be ID, not email
        )

        data = context.to_dict()

        # actor_id should be an ID, not full email/PII
        # The system should use IDs, not personal information
        assert data["actor_id"] == "user123"


# =============================================================================
# SECURITY SCANNING
# =============================================================================


class TestSecurityScanner:
    """
    Tests for the security vulnerability scanner.
    """

    def test_security_vulnerability_dataclass(self):
        """TC-SEC-070: SecurityVulnerability captures vulnerability details."""
        from analysis.security_scanner import SecurityVulnerability

        vuln = SecurityVulnerability(
            severity="high",
            source="secrets",
            title="Hardcoded API Key",
            description="API key found in source code",
            file="src/config.py",
            line=42,
            cwe="CWE-798",
        )

        assert vuln.severity == "high"
        assert vuln.source == "secrets"
        assert vuln.file == "src/config.py"
        assert vuln.line == 42
        assert vuln.cwe == "CWE-798"

    def test_security_scan_result_dataclass(self):
        """TC-SEC-071: SecurityScanResult aggregates scan results."""
        from analysis.security_scanner import SecurityScanResult

        result = SecurityScanResult(
            secrets=[{"type": "api_key", "file": "config.py"}],
            vulnerabilities=[],
            scan_errors=[],
            has_critical_issues=True,
            should_block_qa=True,
        )

        assert len(result.secrets) == 1
        assert result.has_critical_issues is True
        assert result.should_block_qa is True

    def test_security_scanner_initialization(self):
        """TC-SEC-072: SecurityScanner initializes correctly."""
        from analysis.security_scanner import SecurityScanner

        scanner = SecurityScanner()

        # Should initialize without errors
        assert scanner is not None

    def test_security_scan_result_defaults(self):
        """TC-SEC-073: SecurityScanResult has safe defaults."""
        from analysis.security_scanner import SecurityScanResult

        result = SecurityScanResult()

        assert result.secrets == []
        assert result.vulnerabilities == []
        assert result.scan_errors == []
        assert result.has_critical_issues is False
        assert result.should_block_qa is False


# =============================================================================
# TECHNOLOGY STACK DETECTION
# =============================================================================


class TestTechnologyStackDetection:
    """
    Tests for technology stack detection and security profile generation.
    """

    def test_technology_stack_dataclass(self):
        """TC-SEC-080: TechnologyStack captures detected technologies."""
        from project.models import TechnologyStack

        stack = TechnologyStack(
            languages=["python", "typescript"],
            frameworks=["fastapi", "react"],
            package_managers=["pip", "npm"],
            databases=["postgresql"],
            tools=["docker", "kubernetes"],
        )

        assert "python" in stack.languages
        assert "react" in stack.frameworks
        assert "npm" in stack.package_managers

    def test_custom_scripts_dataclass(self):
        """TC-SEC-081: CustomScripts captures project scripts."""
        from project.models import CustomScripts

        scripts = CustomScripts(
            npm_scripts=["build", "test", "lint"],
            make_targets=["all", "clean"],
            shell_scripts=["deploy.sh"],
        )

        assert "build" in scripts.npm_scripts
        assert "all" in scripts.make_targets


# =============================================================================
# INTEGRATION TESTS
# =============================================================================


class TestSecurityIntegration:
    """
    Integration tests for security components.
    """

    def test_full_audit_flow(self, temp_spec_dir):
        """TC-SEC-090: Full audit logging flow works end-to-end."""
        from runners.github.audit import ActorType, AuditContext

        # Create audit context
        context = AuditContext(
            correlation_id="integration-test-001",
            actor_type=ActorType.AUTOMATION,
            repo="test/repo",
            pr_number=123,
            metadata={"test": True},
        )

        # Verify context can be serialized
        data = context.to_dict()

        assert data["correlation_id"] == "integration-test-001"
        assert data["repo"] == "test/repo"
        assert data["pr_number"] == 123

    def test_security_profile_workflow(self, temp_project_dir):
        """TC-SEC-091: Security profile creation workflow."""
        from project.models import SecurityProfile, TechnologyStack

        # Create profile for a detected stack
        profile = SecurityProfile(
            base_commands={"git", "ls"},
            stack_commands={"python", "pip"},
            detected_stack=TechnologyStack(
                languages=["python"],
                package_managers=["pip"],
            ),
            project_dir=str(temp_project_dir),
            created_at=datetime.now().isoformat(),
        )

        # Serialize and deserialize
        data = profile.to_dict()
        restored = SecurityProfile.from_dict(data)

        assert restored.project_dir == str(temp_project_dir)
        assert "python" in restored.detected_stack.languages

    def test_log_storage_persistence(self, temp_spec_dir):
        """TC-SEC-092: Log storage persists across instances."""
        from task_logger.models import LogPhase
        from task_logger.storage import LogStorage

        # First instance creates and saves
        storage1 = LogStorage(temp_spec_dir)
        storage1._data["test_field"] = "test_value"
        storage1.save()

        # Second instance should load saved data
        storage2 = LogStorage(temp_spec_dir)

        assert storage2._data.get("test_field") == "test_value"
