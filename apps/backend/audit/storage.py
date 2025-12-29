"""
Persistence layer for audit logging.

Provides dual-write capability to local JSONL files and Supabase event_log table.
Supports querying and causality chain reconstruction.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from .models import (
    AuditQuery,
    ApprovalRecord,
    ConsensusResult,
    DecisionRecord,
    ReflectionResult,
    ToolUsageRecord,
)


# =============================================================================
# CONFIGURATION
# =============================================================================


def is_supabase_enabled() -> bool:
    """Check if Supabase sync is enabled for audit logging."""
    return os.getenv("SUPABASE_SYNC_ENABLED", "true").lower() == "true"


def get_supabase_url() -> str | None:
    """Get Supabase URL from environment."""
    return os.getenv("SUPABASE_URL")


def get_supabase_key() -> str | None:
    """Get Supabase anon key from environment."""
    return os.getenv("SUPABASE_ANON_KEY")


# =============================================================================
# LOCAL STORAGE
# =============================================================================


class LocalAuditStorage:
    """
    Local file storage for audit records using JSONL format.

    Provides fast, atomic writes and efficient querying for local analysis.
    """

    def __init__(self, audit_dir: Path):
        """
        Initialize local audit storage.

        Args:
            audit_dir: Directory to store audit files
        """
        self.audit_dir = Path(audit_dir)
        self.audit_dir.mkdir(parents=True, exist_ok=True)

    def _get_file_path(self, session_id: str) -> Path:
        """Get the JSONL file path for a session."""
        return self.audit_dir / f"decisions_{session_id}.jsonl"

    def _get_tool_file_path(self, session_id: str) -> Path:
        """Get the JSONL file path for tool usage records."""
        return self.audit_dir / f"tools_{session_id}.jsonl"

    def _append_jsonl(self, file_path: Path, record: dict[str, Any]) -> None:
        """
        Append a record to a JSONL file atomically.

        Args:
            file_path: Path to the JSONL file
            record: Record to append
        """
        try:
            file_path.parent.mkdir(parents=True, exist_ok=True)

            # Write to temp file first, then append
            fd, tmp_path = tempfile.mkstemp(
                dir=self.audit_dir,
                prefix=".audit_",
                suffix=".tmp",
            )
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    json.dump(record, f, ensure_ascii=False, default=str)
                    f.write("\n")

                # Append to main file
                with open(file_path, "a", encoding="utf-8") as main_f:
                    with open(tmp_path, encoding="utf-8") as tmp_f:
                        main_f.write(tmp_f.read())
            finally:
                if os.path.exists(tmp_path):
                    os.unlink(tmp_path)

        except OSError as e:
            print(f"Warning: Failed to write audit log: {e}", file=sys.stderr)

    def write_decision(self, record: DecisionRecord) -> None:
        """Write a decision record to local storage."""
        file_path = self._get_file_path(record.session_id)
        self._append_jsonl(file_path, record.to_dict())

    def write_tool_usage(self, record: ToolUsageRecord) -> None:
        """Write a tool usage record to local storage."""
        # Extract session_id from the linked decision if available
        session_id = record.decision_id.split("-")[0] if record.decision_id else "default"
        file_path = self._get_tool_file_path(session_id)
        self._append_jsonl(file_path, record.to_dict())

    def read_decisions(
        self,
        session_id: str,
        filters: dict[str, Any] | None = None,
    ) -> list[DecisionRecord]:
        """
        Read decision records from a session file.

        Args:
            session_id: Session ID to read
            filters: Optional filters to apply

        Returns:
            List of matching decision records
        """
        file_path = self._get_file_path(session_id)
        if not file_path.exists():
            return []

        records = []
        try:
            with open(file_path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        data = json.loads(line)
                        record = DecisionRecord.from_dict(data)

                        # Apply filters
                        if filters and not self._matches_filters(record, filters):
                            continue

                        records.append(record)
                    except json.JSONDecodeError:
                        continue
        except OSError:
            pass

        return records

    def read_tool_usage(
        self,
        session_id: str,
        decision_id: str | None = None,
    ) -> list[ToolUsageRecord]:
        """
        Read tool usage records from a session file.

        Args:
            session_id: Session ID to read
            decision_id: Optional decision ID filter

        Returns:
            List of matching tool usage records
        """
        file_path = self._get_tool_file_path(session_id)
        if not file_path.exists():
            return []

        records = []
        try:
            with open(file_path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        data = json.loads(line)
                        record = ToolUsageRecord.from_dict(data)

                        if decision_id and record.decision_id != decision_id:
                            continue

                        records.append(record)
                    except json.JSONDecodeError:
                        continue
        except OSError:
            pass

        return records

    def _matches_filters(
        self,
        record: DecisionRecord,
        filters: dict[str, Any],
    ) -> bool:
        """Check if a record matches the given filters."""
        for key, value in filters.items():
            if key == "task_id" and record.task_id != value:
                return False
            if key == "decision_type":
                if isinstance(value, list):
                    if record.decision_type not in value:
                        return False
                elif record.decision_type != value:
                    return False
            if key == "agent_type":
                if isinstance(value, list):
                    if record.agent_type not in value:
                        return False
                elif record.agent_type != value:
                    return False
            if key == "outcome":
                if isinstance(value, list):
                    if record.outcome not in value:
                        return False
                elif record.outcome != value:
                    return False
            if key == "start_time" and record.timestamp < value:
                return False
            if key == "end_time" and record.timestamp > value:
                return False
            if key == "tags" and isinstance(value, list):
                if not any(tag in record.tags for tag in value):
                    return False
        return True

    def get_decision_chain(
        self,
        decision_id: str,
        session_id: str,
    ) -> list[DecisionRecord]:
        """
        Get the full causality chain for a decision.

        Traverses parent_decision_id links to reconstruct the chain.

        Args:
            decision_id: Decision ID to start from
            session_id: Session ID containing the decision

        Returns:
            List of decisions in causal order (oldest first)
        """
        all_decisions = self.read_decisions(session_id)
        decisions_by_id = {d.id: d for d in all_decisions}

        chain = []
        current_id = decision_id

        # Traverse backward through parent links
        visited = set()
        while current_id and current_id not in visited:
            visited.add(current_id)
            if current_id in decisions_by_id:
                chain.insert(0, decisions_by_id[current_id])
                current_id = decisions_by_id[current_id].parent_decision_id
            else:
                break

        return chain

    def list_sessions(self) -> list[str]:
        """List all session IDs with audit logs."""
        sessions = set()
        for file_path in self.audit_dir.glob("decisions_*.jsonl"):
            session_id = file_path.stem.replace("decisions_", "")
            sessions.add(session_id)
        return sorted(sessions)


# =============================================================================
# SUPABASE STORAGE
# =============================================================================


class SupabaseAuditStorage:
    """
    Supabase storage for audit records.

    Syncs to the event_log table for centralized audit trail.
    """

    def __init__(self, project_id: str | None = None):
        """
        Initialize Supabase audit storage.

        Args:
            project_id: Optional Supabase project ID for filtering
        """
        self.project_id = project_id
        self._client = None

    def _get_client(self):
        """Get or create Supabase client."""
        if self._client is not None:
            return self._client

        url = get_supabase_url()
        key = get_supabase_key()

        if not url or not key:
            return None

        try:
            from supabase import create_client

            self._client = create_client(url, key)
            return self._client
        except ImportError:
            print(
                "Warning: supabase-py not installed, skipping sync",
                file=sys.stderr,
            )
            return None
        except Exception as e:
            print(f"Warning: Failed to create Supabase client: {e}", file=sys.stderr)
            return None

    async def write_decision(self, record: DecisionRecord) -> bool:
        """
        Write a decision record to Supabase event_log.

        Args:
            record: Decision record to write

        Returns:
            True if successful, False otherwise
        """
        if not is_supabase_enabled():
            return False

        client = self._get_client()
        if not client:
            return False

        try:
            event_data = {
                "event_type": f"decision.{record.decision_type}",
                "task_id": record.task_id,
                "session_id": record.session_id,
                "decision_id": record.id,
                "parent_decision_id": record.parent_decision_id,
                "agent_type": record.agent_type,
                "model_used": record.model_used,
                "input_data": record.input_data,
                "context": record.context,
                "decision": record.decision,
                "rationale": record.rationale,
                "confidence": record.confidence,
                "outcome": record.outcome,
                "outcome_details": record.outcome_details,
                "duration_ms": record.duration_ms,
                "tool_calls_count": len(record.tool_calls),
                "tags": record.tags,
                "metadata": record.metadata,
                "created_at": record.timestamp,
            }

            if self.project_id:
                event_data["project_id"] = self.project_id

            result = client.table("event_log").insert(event_data).execute()
            return bool(result.data)

        except Exception as e:
            print(f"Warning: Failed to sync decision to Supabase: {e}", file=sys.stderr)
            return False

    async def write_tool_usage(self, record: ToolUsageRecord) -> bool:
        """
        Write a tool usage record to Supabase.

        Args:
            record: Tool usage record to write

        Returns:
            True if successful, False otherwise
        """
        if not is_supabase_enabled():
            return False

        client = self._get_client()
        if not client:
            return False

        try:
            event_data = {
                "event_type": f"tool.{record.tool_name}",
                "decision_id": record.decision_id,
                "tool_name": record.tool_name,
                "tool_input": record.tool_input,
                "tool_output_preview": record.tool_output_preview,
                "success": record.success,
                "error_message": record.error_message,
                "duration_ms": record.duration_ms,
                "phase": record.phase,
                "subtask_id": record.subtask_id,
                "created_at": record.timestamp,
            }

            if self.project_id:
                event_data["project_id"] = self.project_id

            result = client.table("event_log").insert(event_data).execute()
            return bool(result.data)

        except Exception as e:
            print(
                f"Warning: Failed to sync tool usage to Supabase: {e}",
                file=sys.stderr,
            )
            return False

    async def query_decisions(
        self,
        query: AuditQuery,
    ) -> list[dict[str, Any]]:
        """
        Query decisions from Supabase.

        Args:
            query: Query parameters

        Returns:
            List of matching decision records as dicts
        """
        if not is_supabase_enabled():
            return []

        client = self._get_client()
        if not client:
            return []

        try:
            q = client.table("event_log").select("*")

            # Apply filters
            if query.task_id:
                q = q.eq("task_id", query.task_id)
            if query.session_id:
                q = q.eq("session_id", query.session_id)
            if query.decision_types:
                event_types = [f"decision.{dt}" for dt in query.decision_types]
                q = q.in_("event_type", event_types)
            if query.agent_types:
                q = q.in_("agent_type", query.agent_types)
            if query.outcomes:
                q = q.in_("outcome", query.outcomes)
            if query.start_time:
                q = q.gte("created_at", query.start_time)
            if query.end_time:
                q = q.lte("created_at", query.end_time)
            if self.project_id:
                q = q.eq("project_id", self.project_id)

            # Apply pagination
            q = q.order("created_at", desc=True)
            q = q.range(query.offset, query.offset + query.limit - 1)

            result = q.execute()
            return result.data or []

        except Exception as e:
            print(
                f"Warning: Failed to query decisions from Supabase: {e}",
                file=sys.stderr,
            )
            return []

    async def get_decision_chain(
        self,
        decision_id: str,
    ) -> list[dict[str, Any]]:
        """
        Get the full causality chain for a decision from Supabase.

        Args:
            decision_id: Decision ID to start from

        Returns:
            List of decisions in causal order (oldest first)
        """
        if not is_supabase_enabled():
            return []

        client = self._get_client()
        if not client:
            return []

        try:
            # First get the target decision
            result = (
                client.table("event_log")
                .select("*")
                .eq("decision_id", decision_id)
                .single()
                .execute()
            )

            if not result.data:
                return []

            chain = [result.data]
            current = result.data

            # Traverse backward through parent links
            while current.get("parent_decision_id"):
                parent_result = (
                    client.table("event_log")
                    .select("*")
                    .eq("decision_id", current["parent_decision_id"])
                    .single()
                    .execute()
                )

                if not parent_result.data:
                    break

                chain.insert(0, parent_result.data)
                current = parent_result.data

            return chain

        except Exception as e:
            print(
                f"Warning: Failed to get decision chain from Supabase: {e}",
                file=sys.stderr,
            )
            return []


# =============================================================================
# UNIFIED AUDIT STORE
# =============================================================================


class AuditStore:
    """
    Unified audit storage with local + Supabase dual-write.

    Writes to local JSONL for immediate availability and reliability,
    with async sync to Supabase for centralized auditing.
    """

    def __init__(
        self,
        spec_dir: Path,
        session_id: str,
        project_id: str | None = None,
    ):
        """
        Initialize the audit store.

        Args:
            spec_dir: Spec directory for local storage
            session_id: Current session ID
            project_id: Optional Supabase project ID
        """
        self.spec_dir = Path(spec_dir)
        self.session_id = session_id
        self.audit_dir = self.spec_dir / "audit"

        self._local = LocalAuditStorage(self.audit_dir)
        self._supabase = SupabaseAuditStorage(project_id)

        # Event subscribers for integration with event bus
        self._subscribers: list[Callable[[DecisionRecord], None]] = []

    def subscribe(self, callback: Callable[[DecisionRecord], None]) -> None:
        """Subscribe to decision events."""
        self._subscribers.append(callback)

    def unsubscribe(self, callback: Callable[[DecisionRecord], None]) -> None:
        """Unsubscribe from decision events."""
        if callback in self._subscribers:
            self._subscribers.remove(callback)

    def _notify_subscribers(self, record: DecisionRecord) -> None:
        """Notify all subscribers of a new decision."""
        for callback in self._subscribers:
            try:
                callback(record)
            except Exception as e:
                print(
                    f"Warning: Subscriber notification failed: {e}",
                    file=sys.stderr,
                )

    def write_decision(self, record: DecisionRecord) -> None:
        """
        Write a decision record to both local and Supabase storage.

        Local write is synchronous for reliability.
        Supabase write is async and non-blocking.
        """
        # Ensure session_id is set
        if not record.session_id:
            record.session_id = self.session_id

        # Local write (synchronous, reliable)
        self._local.write_decision(record)

        # Notify subscribers
        self._notify_subscribers(record)

        # Supabase write (async, best-effort)
        if is_supabase_enabled():
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    # Schedule async task without blocking
                    asyncio.create_task(self._supabase.write_decision(record))
                else:
                    # Run synchronously if no event loop
                    loop.run_until_complete(self._supabase.write_decision(record))
            except RuntimeError:
                # No event loop, try to create one
                asyncio.run(self._supabase.write_decision(record))

    def write_tool_usage(self, record: ToolUsageRecord) -> None:
        """
        Write a tool usage record to both local and Supabase storage.
        """
        # Local write (synchronous)
        self._local.write_tool_usage(record)

        # Supabase write (async, best-effort)
        if is_supabase_enabled():
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    asyncio.create_task(self._supabase.write_tool_usage(record))
                else:
                    loop.run_until_complete(self._supabase.write_tool_usage(record))
            except RuntimeError:
                asyncio.run(self._supabase.write_tool_usage(record))

    async def write_decision_async(self, record: DecisionRecord) -> tuple[bool, bool]:
        """
        Write a decision record asynchronously to both stores.

        Returns:
            Tuple of (local_success, supabase_success)
        """
        if not record.session_id:
            record.session_id = self.session_id

        # Local write
        local_success = True
        try:
            self._local.write_decision(record)
            self._notify_subscribers(record)
        except Exception:
            local_success = False

        # Supabase write
        supabase_success = await self._supabase.write_decision(record)

        return local_success, supabase_success

    async def write_tool_usage_async(
        self,
        record: ToolUsageRecord,
    ) -> tuple[bool, bool]:
        """
        Write a tool usage record asynchronously to both stores.

        Returns:
            Tuple of (local_success, supabase_success)
        """
        local_success = True
        try:
            self._local.write_tool_usage(record)
        except Exception:
            local_success = False

        supabase_success = await self._supabase.write_tool_usage(record)

        return local_success, supabase_success

    def query_decisions(
        self,
        query: AuditQuery | None = None,
    ) -> list[DecisionRecord]:
        """
        Query decisions from local storage.

        Args:
            query: Optional query parameters

        Returns:
            List of matching decision records
        """
        filters = query.to_filter_dict() if query else None
        return self._local.read_decisions(self.session_id, filters)

    async def query_decisions_supabase(
        self,
        query: AuditQuery,
    ) -> list[dict[str, Any]]:
        """
        Query decisions from Supabase.

        Args:
            query: Query parameters

        Returns:
            List of matching decision records as dicts
        """
        return await self._supabase.query_decisions(query)

    def get_decision_chain(self, decision_id: str) -> list[DecisionRecord]:
        """
        Get the full causality chain for a decision from local storage.

        Args:
            decision_id: Decision ID to start from

        Returns:
            List of decisions in causal order (oldest first)
        """
        return self._local.get_decision_chain(decision_id, self.session_id)

    async def get_decision_chain_supabase(
        self,
        decision_id: str,
    ) -> list[dict[str, Any]]:
        """
        Get the full causality chain for a decision from Supabase.

        Args:
            decision_id: Decision ID to start from

        Returns:
            List of decisions in causal order (oldest first)
        """
        return await self._supabase.get_decision_chain(decision_id)

    def get_tool_usage(
        self,
        decision_id: str | None = None,
    ) -> list[ToolUsageRecord]:
        """
        Get tool usage records from local storage.

        Args:
            decision_id: Optional decision ID filter

        Returns:
            List of tool usage records
        """
        return self._local.read_tool_usage(self.session_id, decision_id)

    def list_sessions(self) -> list[str]:
        """List all session IDs with audit logs."""
        return self._local.list_sessions()

    def get_session_stats(self) -> dict[str, Any]:
        """
        Get statistics for the current session.

        Returns:
            Dictionary with session statistics
        """
        decisions = self.query_decisions()
        tools = self.get_tool_usage()

        decision_types: dict[str, int] = {}
        outcomes: dict[str, int] = {}
        total_duration = 0

        for d in decisions:
            decision_types[d.decision_type] = decision_types.get(d.decision_type, 0) + 1
            outcomes[d.outcome] = outcomes.get(d.outcome, 0) + 1
            total_duration += d.duration_ms

        tool_usage: dict[str, int] = {}
        tool_success: dict[str, int] = {}
        tool_failures: dict[str, int] = {}

        for t in tools:
            tool_usage[t.tool_name] = tool_usage.get(t.tool_name, 0) + 1
            if t.success:
                tool_success[t.tool_name] = tool_success.get(t.tool_name, 0) + 1
            else:
                tool_failures[t.tool_name] = tool_failures.get(t.tool_name, 0) + 1

        return {
            "session_id": self.session_id,
            "total_decisions": len(decisions),
            "decision_types": decision_types,
            "outcomes": outcomes,
            "total_duration_ms": total_duration,
            "avg_duration_ms": total_duration // len(decisions) if decisions else 0,
            "total_tool_calls": len(tools),
            "tool_usage": tool_usage,
            "tool_success": tool_success,
            "tool_failures": tool_failures,
        }
