"""
Token Usage & Cost Tracking Test Suite
=======================================

Comprehensive tests for token usage tracking, cost calculation, and KPI metrics.
Based on test cases TC-050, TC-051 from the master test plan.

User Stories:
- US-TOKEN-001: As a developer, I can track token usage per API call
- US-TOKEN-002: As a developer, I can calculate costs based on model pricing
- US-TOKEN-003: As a developer, I can set and enforce cost limits
- US-TOKEN-004: As a developer, I can view session usage summaries
- US-TOKEN-005: As a developer, I can receive alerts when thresholds are breached
"""

import json
import tempfile
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest


# =============================================================================
# FIXTURES
# =============================================================================


@pytest.fixture
def temp_spec_dir():
    """Create a temporary spec directory for session tracking."""
    with tempfile.TemporaryDirectory() as tmpdir:
        spec_dir = Path(tmpdir) / "001-test-feature"
        spec_dir.mkdir(parents=True)
        yield spec_dir


@pytest.fixture
def cost_tracker():
    """Create a CostTracker with default settings."""
    from runners.github.rate_limiter import CostTracker

    return CostTracker(cost_limit=10.0)


@pytest.fixture
def session_tracker(temp_spec_dir):
    """Create a SessionTracker for the temp spec directory."""
    from planner_lib.session_summary import SessionTracker

    return SessionTracker(temp_spec_dir)


# =============================================================================
# TC-050: KPI GENERATION (METRICS)
# =============================================================================


class TestCostCalculation:
    """
    TC-050: Token usage and cost calculation tests.
    Tests accurate cost computation based on model pricing.
    """

    def test_sonnet_model_pricing(self):
        """TC-TOKEN-001: Sonnet model uses correct pricing."""
        from runners.github.rate_limiter import AI_PRICING

        pricing = AI_PRICING.get("claude-sonnet-4-20250514")
        assert pricing is not None
        assert pricing["input"] == 3.00  # $3 per 1M input tokens
        assert pricing["output"] == 15.00  # $15 per 1M output tokens

    def test_opus_model_pricing(self):
        """TC-TOKEN-002: Opus model uses correct (higher) pricing."""
        from runners.github.rate_limiter import AI_PRICING

        pricing = AI_PRICING.get("claude-opus-4-20250514")
        assert pricing is not None
        assert pricing["input"] == 15.00  # $15 per 1M input tokens
        assert pricing["output"] == 75.00  # $75 per 1M output tokens

    def test_haiku_model_pricing(self):
        """TC-TOKEN-003: Haiku model uses correct (lower) pricing."""
        from runners.github.rate_limiter import AI_PRICING

        pricing = AI_PRICING.get("claude-haiku-3-5-20241022")
        assert pricing is not None
        assert pricing["input"] == 0.80  # $0.80 per 1M input tokens
        assert pricing["output"] == 4.00  # $4 per 1M output tokens

    def test_default_pricing_fallback(self):
        """TC-TOKEN-004: Unknown models fall back to default pricing."""
        from runners.github.rate_limiter import AI_PRICING

        default = AI_PRICING.get("default")
        assert default is not None
        assert default["input"] == 3.00
        assert default["output"] == 15.00

    def test_calculate_cost_sonnet(self):
        """TC-TOKEN-005: Cost calculation for Sonnet model is accurate."""
        from runners.github.rate_limiter import CostTracker

        # 1M input tokens = $3, 1M output tokens = $15
        cost = CostTracker.calculate_cost(
            input_tokens=1_000_000,
            output_tokens=1_000_000,
            model="claude-sonnet-4-20250514",
        )

        assert cost == pytest.approx(18.00, rel=0.01)

    def test_calculate_cost_opus(self):
        """TC-TOKEN-006: Cost calculation for Opus model is accurate."""
        from runners.github.rate_limiter import CostTracker

        # 1M input = $15, 1M output = $75
        cost = CostTracker.calculate_cost(
            input_tokens=1_000_000,
            output_tokens=1_000_000,
            model="claude-opus-4-20250514",
        )

        assert cost == pytest.approx(90.00, rel=0.01)

    def test_calculate_cost_haiku(self):
        """TC-TOKEN-007: Cost calculation for Haiku model is accurate."""
        from runners.github.rate_limiter import CostTracker

        # 1M input = $0.80, 1M output = $4.00
        cost = CostTracker.calculate_cost(
            input_tokens=1_000_000,
            output_tokens=1_000_000,
            model="claude-haiku-3-5-20241022",
        )

        assert cost == pytest.approx(4.80, rel=0.01)

    def test_calculate_cost_unknown_model(self):
        """TC-TOKEN-008: Unknown model uses default pricing."""
        from runners.github.rate_limiter import CostTracker

        cost = CostTracker.calculate_cost(
            input_tokens=1_000_000,
            output_tokens=1_000_000,
            model="unknown-future-model",
        )

        # Should use default: $3 + $15 = $18
        assert cost == pytest.approx(18.00, rel=0.01)

    def test_calculate_cost_small_token_count(self):
        """TC-TOKEN-009: Small token counts calculate correctly."""
        from runners.github.rate_limiter import CostTracker

        # 1000 input tokens, 500 output tokens
        cost = CostTracker.calculate_cost(
            input_tokens=1000,
            output_tokens=500,
            model="claude-sonnet-4-20250514",
        )

        # (1000/1M) * $3 + (500/1M) * $15 = $0.003 + $0.0075 = $0.0105
        assert cost == pytest.approx(0.0105, rel=0.01)


class TestCostTrackerOperations:
    """
    Tests for CostTracker operation tracking.
    """

    def test_add_operation_tracks_correctly(self, cost_tracker):
        """TC-TOKEN-010: Operations are tracked with full details."""
        cost = cost_tracker.add_operation(
            input_tokens=100_000,
            output_tokens=50_000,
            model="claude-sonnet-4-20250514",
            operation_name="code_generation",
        )

        assert cost > 0
        assert len(cost_tracker.operations) == 1

        op = cost_tracker.operations[0]
        assert op["operation"] == "code_generation"
        assert op["model"] == "claude-sonnet-4-20250514"
        assert op["input_tokens"] == 100_000
        assert op["output_tokens"] == 50_000
        assert "timestamp" in op
        assert op["cost"] == cost

    def test_total_cost_accumulates(self, cost_tracker):
        """TC-TOKEN-011: Total cost accumulates across operations."""
        initial_total = cost_tracker.total_cost

        cost1 = cost_tracker.add_operation(
            input_tokens=100_000,
            output_tokens=50_000,
            model="claude-sonnet-4-20250514",
        )
        cost2 = cost_tracker.add_operation(
            input_tokens=200_000,
            output_tokens=100_000,
            model="claude-sonnet-4-20250514",
        )

        expected_total = initial_total + cost1 + cost2
        assert cost_tracker.total_cost == pytest.approx(expected_total, rel=0.01)

    def test_remaining_budget(self, cost_tracker):
        """TC-TOKEN-012: Remaining budget calculation is accurate."""
        initial_remaining = cost_tracker.remaining_budget()
        assert initial_remaining == cost_tracker.cost_limit

        cost_tracker.add_operation(
            input_tokens=100_000,
            output_tokens=50_000,
            model="claude-sonnet-4-20250514",
        )

        new_remaining = cost_tracker.remaining_budget()
        assert new_remaining < initial_remaining
        assert new_remaining == cost_tracker.cost_limit - cost_tracker.total_cost


# =============================================================================
# TC-051: KPI ALERTS (THRESHOLDS)
# =============================================================================


class TestCostLimits:
    """
    TC-051: Cost limit enforcement and alerts.
    Tests threshold breach detection and alerting.
    """

    def test_cost_limit_exceeded_raises_exception(self):
        """TC-TOKEN-020: Exceeding cost limit raises CostLimitExceeded."""
        from runners.github.rate_limiter import CostLimitExceeded, CostTracker

        tracker = CostTracker(cost_limit=1.0)

        with pytest.raises(CostLimitExceeded):
            tracker.add_operation(
                input_tokens=1_000_000,  # $3 - exceeds $1 limit
                output_tokens=0,
                model="claude-sonnet-4-20250514",
            )

    def test_cost_limit_prevents_operation(self):
        """TC-TOKEN-021: Operation is NOT recorded when limit exceeded."""
        from runners.github.rate_limiter import CostLimitExceeded, CostTracker

        tracker = CostTracker(cost_limit=1.0)

        with pytest.raises(CostLimitExceeded):
            tracker.add_operation(
                input_tokens=1_000_000,
                output_tokens=1_000_000,
                model="claude-sonnet-4-20250514",
            )

        # Operation should NOT be recorded
        assert len(tracker.operations) == 0
        assert tracker.total_cost == 0.0

    def test_cost_limit_exception_message(self):
        """TC-TOKEN-022: Cost limit exception has informative message."""
        from runners.github.rate_limiter import CostLimitExceeded, CostTracker

        tracker = CostTracker(cost_limit=1.0)

        try:
            tracker.add_operation(
                input_tokens=1_000_000,
                output_tokens=0,
                model="claude-sonnet-4-20250514",
            )
            pytest.fail("Should have raised CostLimitExceeded")
        except CostLimitExceeded as e:
            message = str(e)
            assert "exceed" in message.lower()
            assert "$" in message  # Should mention dollar amounts

    def test_operations_within_limit_succeed(self):
        """TC-TOKEN-023: Operations within limit succeed without exception."""
        from runners.github.rate_limiter import CostTracker

        tracker = CostTracker(cost_limit=10.0)

        # Small operation should succeed
        cost = tracker.add_operation(
            input_tokens=10_000,  # ~$0.03
            output_tokens=5_000,  # ~$0.075
            model="claude-sonnet-4-20250514",
        )

        assert cost > 0
        assert len(tracker.operations) == 1

    def test_budget_approaches_limit_no_exception(self, cost_tracker):
        """TC-TOKEN-024: Near-limit operations succeed if within budget."""
        # Add operations until near limit
        while cost_tracker.remaining_budget() > 0.5:
            cost_tracker.add_operation(
                input_tokens=10_000,
                output_tokens=5_000,
                model="claude-sonnet-4-20250514",
            )

        # Should still have some budget remaining
        assert cost_tracker.remaining_budget() > 0
        assert cost_tracker.total_cost < cost_tracker.cost_limit


class TestUsageReport:
    """
    Tests for usage report generation.
    """

    def test_usage_report_format(self, cost_tracker):
        """TC-TOKEN-030: Usage report has expected format."""
        cost_tracker.add_operation(
            input_tokens=100_000,
            output_tokens=50_000,
            model="claude-sonnet-4-20250514",
            operation_name="test_operation",
        )

        report = cost_tracker.usage_report()

        assert "Cost Usage Report" in report
        assert "Total Cost" in report
        assert "Budget" in report
        assert "Remaining" in report
        assert "Operations" in report

    def test_usage_report_shows_percentages(self, cost_tracker):
        """TC-TOKEN-031: Usage report shows usage percentage."""
        cost_tracker.add_operation(
            input_tokens=100_000,
            output_tokens=50_000,
            model="claude-sonnet-4-20250514",
        )

        report = cost_tracker.usage_report()

        assert "%" in report  # Should show percentage

    def test_usage_report_shows_top_operations(self, cost_tracker):
        """TC-TOKEN-032: Usage report shows most expensive operations."""
        # Add multiple operations
        for i in range(3):
            cost_tracker.add_operation(
                input_tokens=50_000 * (i + 1),
                output_tokens=25_000 * (i + 1),
                model="claude-sonnet-4-20250514",
                operation_name=f"operation_{i}",
            )

        report = cost_tracker.usage_report()

        assert "Most Expensive Operations" in report


# =============================================================================
# SESSION TRACKING
# =============================================================================


class TestSessionTracking:
    """
    Tests for session-level usage tracking.
    """

    def test_start_session_creates_summary(self, session_tracker):
        """TC-TOKEN-040: Starting a session creates a SessionSummary."""
        summary = session_tracker.start_session(
            spec_id="001-test",
            subtask_id="subtask-1-1",
            model="claude-sonnet-4-20250514",
            thinking_budget=5000,
        )

        assert summary is not None
        assert summary.spec_id == "001-test"
        assert summary.subtask_id == "subtask-1-1"
        assert summary.model == "claude-sonnet-4-20250514"
        assert summary.thinking_budget == 5000
        assert summary.started_at != ""

    def test_record_tool_use(self, session_tracker):
        """TC-TOKEN-041: Tool usage is recorded correctly."""
        session_tracker.start_session(spec_id="001-test")

        session_tracker.record_tool_use("Bash")
        session_tracker.record_tool_use("Bash")
        session_tracker.record_tool_use("Read")

        summary = session_tracker.current_session
        assert summary.tool_counts["Bash"] == 2
        assert summary.tool_counts["Read"] == 1
        assert summary.total_tool_calls == 3

    def test_record_file_modified(self, session_tracker):
        """TC-TOKEN-042: File modifications are tracked."""
        session_tracker.start_session(spec_id="001-test")

        session_tracker.record_file_modified("src/app.py")
        session_tracker.record_file_modified("src/utils.py")
        session_tracker.record_file_modified("src/app.py")  # Duplicate

        summary = session_tracker.current_session
        assert len(summary.files_modified) == 2  # Duplicates ignored

    def test_record_commit(self, session_tracker):
        """TC-TOKEN-043: Git commits are tracked."""
        session_tracker.start_session(spec_id="001-test")

        session_tracker.record_commit("abc123")
        session_tracker.record_commit("def456")

        summary = session_tracker.current_session
        assert "abc123" in summary.commits_made
        assert "def456" in summary.commits_made

    def test_record_blocked_command(self, session_tracker):
        """TC-TOKEN-044: Blocked commands are tracked with reason."""
        session_tracker.start_session(spec_id="001-test")

        session_tracker.record_blocked_command("rm -rf /", "Dangerous command")

        summary = session_tracker.current_session
        assert "rm -rf /" in summary.blocked_commands
        assert summary.blocked_reason == "Dangerous command"

    def test_record_error(self, session_tracker):
        """TC-TOKEN-045: Errors are recorded."""
        session_tracker.start_session(spec_id="001-test")

        session_tracker.record_error("Failed to compile")

        summary = session_tracker.current_session
        assert "Failed to compile" in summary.errors

    def test_record_warning(self, session_tracker):
        """TC-TOKEN-046: Warnings are recorded."""
        session_tracker.start_session(spec_id="001-test")

        session_tracker.record_warning("Deprecated API usage")

        summary = session_tracker.current_session
        assert "Deprecated API usage" in summary.warnings


class TestSessionCompletion:
    """
    Tests for session completion and status.
    """

    def test_end_session_completed(self, session_tracker):
        """TC-TOKEN-050: Completed session has correct status."""
        session_tracker.start_session(spec_id="001-test")
        session_tracker.record_tool_use("Bash")

        summary = session_tracker.end_session(status="completed")

        assert summary.completion_status == "completed"
        assert summary.ended_at != ""
        assert summary.elapsed_seconds >= 0

    def test_end_session_blocked_status(self, session_tracker):
        """TC-TOKEN-051: Session with blocked commands gets blocked status."""
        session_tracker.start_session(spec_id="001-test")
        session_tracker.record_blocked_command("dangerous_cmd", "Not allowed")

        summary = session_tracker.end_session()

        assert summary.completion_status == "blocked"

    def test_end_session_failed_status(self, session_tracker):
        """TC-TOKEN-052: Session with errors gets failed status."""
        session_tracker.start_session(spec_id="001-test")
        session_tracker.record_error("Build failed")

        summary = session_tracker.end_session()

        assert summary.completion_status == "failed"

    def test_session_cleared_after_end(self, session_tracker):
        """TC-TOKEN-053: Current session is cleared after end."""
        session_tracker.start_session(spec_id="001-test")
        session_tracker.end_session()

        assert session_tracker.current_session is None


class TestSessionSummaryModel:
    """
    Tests for the SessionSummary data model.
    """

    def test_session_summary_to_dict(self):
        """TC-TOKEN-055: SessionSummary serializes to dict correctly."""
        from planner_lib.session_summary import SessionSummary

        summary = SessionSummary(
            session_id=1,
            spec_id="001-test",
            subtask_id="subtask-1-1",
            model="claude-sonnet-4-20250514",
            thinking_budget=5000,
            max_tokens=8192,
            started_at="2025-01-01T00:00:00",
            tool_counts={"Bash": 5, "Read": 3},
            total_tool_calls=8,
            completion_status="completed",
        )

        data = summary.to_dict()

        assert data["session_id"] == 1
        assert data["spec_id"] == "001-test"
        assert data["tool_counts"]["Bash"] == 5
        assert data["total_tool_calls"] == 8

    def test_session_summary_from_dict(self):
        """TC-TOKEN-056: SessionSummary deserializes from dict correctly."""
        from planner_lib.session_summary import SessionSummary

        data = {
            "session_id": 2,
            "spec_id": "002-feature",
            "subtask_id": "subtask-2-1",
            "model": "claude-opus-4-20250514",
            "thinking_budget": 10000,
            "max_tokens": 16384,
            "started_at": "2025-01-02T00:00:00",
            "ended_at": "2025-01-02T01:00:00",
            "elapsed_seconds": 3600.0,
            "tool_counts": {"Write": 2},
            "total_tool_calls": 2,
            "completion_status": "completed",
            "files_modified": ["src/main.py"],
        }

        summary = SessionSummary.from_dict(data)

        assert summary.session_id == 2
        assert summary.spec_id == "002-feature"
        assert summary.model == "claude-opus-4-20250514"
        assert summary.elapsed_seconds == 3600.0
        assert "src/main.py" in summary.files_modified


class TestToolUsageModel:
    """
    Tests for the ToolUsage data model.
    """

    def test_tool_usage_dataclass(self):
        """TC-TOKEN-060: ToolUsage dataclass works correctly."""
        from planner_lib.session_summary import ToolUsage

        usage = ToolUsage(
            name="Bash",
            count=10,
            total_duration_ms=5000,
            errors=2,
        )

        assert usage.name == "Bash"
        assert usage.count == 10
        assert usage.total_duration_ms == 5000
        assert usage.errors == 2

    def test_tool_usage_defaults(self):
        """TC-TOKEN-061: ToolUsage has correct defaults."""
        from planner_lib.session_summary import ToolUsage

        usage = ToolUsage(name="Read")

        assert usage.name == "Read"
        assert usage.count == 0
        assert usage.total_duration_ms == 0
        assert usage.errors == 0


# =============================================================================
# RATE LIMITER INTEGRATION
# =============================================================================


class TestTokenBucket:
    """
    Tests for token bucket rate limiting.
    """

    def test_token_bucket_initialization(self):
        """TC-TOKEN-070: TokenBucket initializes correctly."""
        from runners.github.rate_limiter import TokenBucket

        bucket = TokenBucket(capacity=100, refill_rate=10.0)

        assert bucket.capacity == 100
        assert bucket.tokens == 100  # Starts full
        assert bucket.refill_rate == 10.0

    def test_token_bucket_consume(self):
        """TC-TOKEN-071: TokenBucket consumes tokens correctly."""
        from runners.github.rate_limiter import TokenBucket

        bucket = TokenBucket(capacity=100, refill_rate=10.0)

        result = bucket.consume(50)

        assert result is True
        assert bucket.tokens == 50

    def test_token_bucket_insufficient_tokens(self):
        """TC-TOKEN-072: TokenBucket rejects when insufficient tokens."""
        from runners.github.rate_limiter import TokenBucket

        bucket = TokenBucket(capacity=10, refill_rate=1.0)

        result = bucket.consume(20)  # More than capacity

        assert result is False

    def test_token_bucket_available(self):
        """TC-TOKEN-073: TokenBucket reports available tokens."""
        from runners.github.rate_limiter import TokenBucket

        bucket = TokenBucket(capacity=100, refill_rate=10.0)
        bucket.consume(30)

        available = bucket.available()

        # May have refilled slightly, but should be close to 70
        assert available >= 70

    def test_token_bucket_time_until_available(self):
        """TC-TOKEN-074: TokenBucket calculates wait time correctly."""
        from runners.github.rate_limiter import TokenBucket

        bucket = TokenBucket(capacity=100, refill_rate=10.0)
        bucket.consume(100)  # Empty the bucket

        wait_time = bucket.time_until_available(50)

        # Need 50 tokens at 10/sec = 5 seconds
        assert wait_time <= 5.0  # May be less due to partial refill


# =============================================================================
# KPI METRICS AGGREGATION
# =============================================================================


class TestMetricsAggregation:
    """
    Tests for KPI metrics aggregation.
    """

    def test_cost_tracker_operation_count(self, cost_tracker):
        """TC-TOKEN-080: Operation count is tracked correctly."""
        for i in range(5):
            cost_tracker.add_operation(
                input_tokens=1000,
                output_tokens=500,
                model="claude-sonnet-4-20250514",
                operation_name=f"op_{i}",
            )

        assert len(cost_tracker.operations) == 5

    def test_cost_tracker_operations_sorted_by_cost(self, cost_tracker):
        """TC-TOKEN-081: Operations can be sorted by cost."""
        # Add operations of varying sizes
        cost_tracker.add_operation(
            input_tokens=100_000,
            output_tokens=50_000,
            model="claude-sonnet-4-20250514",
            operation_name="large",
        )
        cost_tracker.add_operation(
            input_tokens=1_000,
            output_tokens=500,
            model="claude-sonnet-4-20250514",
            operation_name="small",
        )
        cost_tracker.add_operation(
            input_tokens=50_000,
            output_tokens=25_000,
            model="claude-sonnet-4-20250514",
            operation_name="medium",
        )

        sorted_ops = sorted(
            cost_tracker.operations, key=lambda x: x["cost"], reverse=True
        )

        assert sorted_ops[0]["operation"] == "large"
        assert sorted_ops[-1]["operation"] == "small"

    def test_session_tool_count_aggregation(self, session_tracker):
        """TC-TOKEN-082: Tool counts aggregate correctly."""
        session_tracker.start_session(spec_id="001-test")

        # Simulate realistic tool usage pattern
        for _ in range(10):
            session_tracker.record_tool_use("Bash")
        for _ in range(5):
            session_tracker.record_tool_use("Read")
        for _ in range(3):
            session_tracker.record_tool_use("Write")

        summary = session_tracker.current_session

        assert summary.tool_counts["Bash"] == 10
        assert summary.tool_counts["Read"] == 5
        assert summary.tool_counts["Write"] == 3
        assert summary.total_tool_calls == 18


# =============================================================================
# ERROR HANDLING
# =============================================================================


class TestErrorHandling:
    """
    Tests for error handling in tracking systems.
    """

    def test_record_tool_without_session(self, session_tracker):
        """TC-TOKEN-090: Recording tool use without session doesn't crash."""
        # Should handle gracefully without active session
        session_tracker.record_tool_use("Bash")  # Should not raise

    def test_record_error_without_session(self, session_tracker):
        """TC-TOKEN-091: Recording error without session doesn't crash."""
        session_tracker.record_error("Some error")  # Should not raise

    def test_end_session_without_start(self, session_tracker):
        """TC-TOKEN-092: Ending session without start returns None."""
        result = session_tracker.end_session()

        assert result is None

    def test_cost_limit_zero(self):
        """TC-TOKEN-093: Zero cost limit blocks all operations."""
        from runners.github.rate_limiter import CostLimitExceeded, CostTracker

        tracker = CostTracker(cost_limit=0.0)

        with pytest.raises(CostLimitExceeded):
            tracker.add_operation(
                input_tokens=1,
                output_tokens=1,
                model="claude-sonnet-4-20250514",
            )


# =============================================================================
# INTEGRATION TESTS
# =============================================================================


class TestFullTrackingFlow:
    """
    Integration tests for complete tracking flows.
    """

    def test_complete_session_tracking_flow(self, session_tracker):
        """TC-TOKEN-095: Complete session tracking flow works end-to-end."""
        # 1. Start session
        summary = session_tracker.start_session(
            spec_id="001-test",
            subtask_id="subtask-1-1",
            model="claude-sonnet-4-20250514",
            thinking_budget=5000,
        )
        assert summary.session_id >= 1

        # 2. Record various events
        session_tracker.record_tool_use("Bash")
        session_tracker.record_tool_use("Read")
        session_tracker.record_file_modified("src/app.py")
        session_tracker.record_commit("abc123")
        session_tracker.record_warning("Minor issue")

        # 3. End session
        final = session_tracker.end_session(status="completed")

        # 4. Verify all data captured
        assert final.completion_status == "completed"
        assert final.total_tool_calls == 2
        assert "src/app.py" in final.files_modified
        assert "abc123" in final.commits_made
        assert len(final.warnings) == 1
        assert final.elapsed_seconds >= 0

    def test_cost_tracking_with_multiple_models(self, cost_tracker):
        """TC-TOKEN-096: Cost tracking works across different models."""
        # Add operations with different models
        cost_tracker.add_operation(
            input_tokens=10_000,
            output_tokens=5_000,
            model="claude-sonnet-4-20250514",
            operation_name="sonnet_op",
        )
        cost_tracker.add_operation(
            input_tokens=10_000,
            output_tokens=5_000,
            model="claude-haiku-3-5-20241022",
            operation_name="haiku_op",
        )

        # Verify different costs
        sonnet_op = next(
            op for op in cost_tracker.operations if op["operation"] == "sonnet_op"
        )
        haiku_op = next(
            op for op in cost_tracker.operations if op["operation"] == "haiku_op"
        )

        assert haiku_op["cost"] < sonnet_op["cost"]  # Haiku is cheaper
