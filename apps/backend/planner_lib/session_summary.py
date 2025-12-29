"""
Session Summary Metadata

Persists session metadata for observability and trend analysis.
Helps diagnose stuck patterns and identify successful tool patterns.

Based on: docs/recommendations/overview.md
"""

import json
import os
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any


@dataclass
class ToolUsage:
    """Track usage of a specific tool."""
    name: str
    count: int = 0
    total_duration_ms: int = 0
    errors: int = 0


@dataclass
class SessionSummary:
    """Complete session summary metadata."""
    
    # Session identification
    session_id: int
    spec_id: str
    subtask_id: str | None = None
    
    # Model configuration
    model: str = "claude-sonnet-4-20250514"
    thinking_budget: int = 0
    max_tokens: int = 8192
    
    # Timing
    started_at: str = ""
    ended_at: str = ""
    elapsed_seconds: float = 0.0
    
    # Tool usage
    tool_counts: dict[str, int] = field(default_factory=dict)
    total_tool_calls: int = 0
    
    # Status
    completion_status: str = "in_progress"  # in_progress, completed, failed, blocked
    blocked_reason: str | None = None
    blocked_commands: list[str] = field(default_factory=list)
    
    # Changes made
    files_modified: list[str] = field(default_factory=list)
    commits_made: list[str] = field(default_factory=list)
    
    # Diagnostics
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    
    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "session_id": self.session_id,
            "spec_id": self.spec_id,
            "subtask_id": self.subtask_id,
            "model": self.model,
            "thinking_budget": self.thinking_budget,
            "max_tokens": self.max_tokens,
            "started_at": self.started_at,
            "ended_at": self.ended_at,
            "elapsed_seconds": self.elapsed_seconds,
            "tool_counts": self.tool_counts,
            "total_tool_calls": self.total_tool_calls,
            "completion_status": self.completion_status,
            "blocked_reason": self.blocked_reason,
            "blocked_commands": self.blocked_commands,
            "files_modified": self.files_modified,
            "commits_made": self.commits_made,
            "errors": self.errors,
            "warnings": self.warnings,
        }
    
    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SessionSummary":
        """Create SessionSummary from dictionary."""
        return cls(
            session_id=data.get("session_id", 0),
            spec_id=data.get("spec_id", ""),
            subtask_id=data.get("subtask_id"),
            model=data.get("model", "claude-sonnet-4-20250514"),
            thinking_budget=data.get("thinking_budget", 0),
            max_tokens=data.get("max_tokens", 8192),
            started_at=data.get("started_at", ""),
            ended_at=data.get("ended_at", ""),
            elapsed_seconds=data.get("elapsed_seconds", 0.0),
            tool_counts=data.get("tool_counts", {}),
            total_tool_calls=data.get("total_tool_calls", 0),
            completion_status=data.get("completion_status", "in_progress"),
            blocked_reason=data.get("blocked_reason"),
            blocked_commands=data.get("blocked_commands", []),
            files_modified=data.get("files_modified", []),
            commits_made=data.get("commits_made", []),
            errors=data.get("errors", []),
            warnings=data.get("warnings", []),
        )


class SessionTracker:
    """Tracks and persists session metadata."""
    
    def __init__(self, spec_dir: Path):
        self.spec_dir = spec_dir
        self.summary_dir = spec_dir / "session_summary"
        self.current_session: SessionSummary | None = None
        self._start_time: datetime | None = None
    
    def start_session(
        self,
        spec_id: str,
        subtask_id: str | None = None,
        model: str = "claude-sonnet-4-20250514",
        thinking_budget: int = 0,
        max_tokens: int = 8192,
    ) -> SessionSummary:
        """Start tracking a new session."""
        session_id = self._get_next_session_id()
        
        self.current_session = SessionSummary(
            session_id=session_id,
            spec_id=spec_id,
            subtask_id=subtask_id,
            model=model,
            thinking_budget=thinking_budget,
            max_tokens=max_tokens,
            started_at=datetime.now().isoformat(),
        )
        self._start_time = datetime.now()
        
        return self.current_session
    
    def record_tool_use(self, tool_name: str) -> None:
        """Record a tool usage."""
        if not self.current_session:
            return
            
        if tool_name not in self.current_session.tool_counts:
            self.current_session.tool_counts[tool_name] = 0
        self.current_session.tool_counts[tool_name] += 1
        self.current_session.total_tool_calls += 1
    
    def record_file_modified(self, file_path: str) -> None:
        """Record a file modification."""
        if not self.current_session:
            return
        if file_path not in self.current_session.files_modified:
            self.current_session.files_modified.append(file_path)
    
    def record_commit(self, commit_hash: str) -> None:
        """Record a git commit."""
        if not self.current_session:
            return
        self.current_session.commits_made.append(commit_hash)
    
    def record_blocked_command(self, command: str, reason: str) -> None:
        """Record a blocked command."""
        if not self.current_session:
            return
        self.current_session.blocked_commands.append(command)
        if not self.current_session.blocked_reason:
            self.current_session.blocked_reason = reason
    
    def record_error(self, error: str) -> None:
        """Record an error."""
        if not self.current_session:
            return
        self.current_session.errors.append(error)
    
    def record_warning(self, warning: str) -> None:
        """Record a warning."""
        if not self.current_session:
            return
        self.current_session.warnings.append(warning)
    
    def end_session(self, status: str = "completed") -> SessionSummary | None:
        """End the current session and save summary."""
        if not self.current_session:
            return None
        
        self.current_session.ended_at = datetime.now().isoformat()
        
        if self._start_time:
            elapsed = datetime.now() - self._start_time
            self.current_session.elapsed_seconds = elapsed.total_seconds()
        
        self.current_session.completion_status = status
        
        # Determine if blocked
        if self.current_session.blocked_commands:
            self.current_session.completion_status = "blocked"
        elif self.current_session.errors:
            self.current_session.completion_status = "failed"
        
        # Save the summary
        self._save_summary(self.current_session)
        
        summary = self.current_session
        self.current_session = None
        self._start_time = None
        
        return summary
    
    def _get_next_session_id(self) -> int:
        """Get the next session ID by counting existing summaries."""
        if not self.summary_dir.exists():
            return 1
        
        existing = list(self.summary_dir.glob("session_*.json"))
        return len(existing) + 1
    
    def _save_summary(self, summary: SessionSummary) -> Path:
        """Save session summary to JSON file."""
        self.summary_dir.mkdir(parents=True, exist_ok=True)
        
        output_path = self.summary_dir / f"session_{summary.session_id}.json"
        
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(summary.to_dict(), f, indent=2, ensure_ascii=False)
        
        print(f"Session summary saved to: {output_path}")
        return output_path
    
    def get_all_summaries(self) -> list[SessionSummary]:
        """Load all session summaries for analysis."""
        if not self.summary_dir.exists():
            return []
        
        summaries = []
        for summary_file in sorted(self.summary_dir.glob("session_*.json")):
            with open(summary_file, encoding="utf-8") as f:
                data = json.load(f)
                summaries.append(SessionSummary.from_dict(data))
        
        return summaries
    
    def get_analytics(self) -> dict[str, Any]:
        """Get analytics across all sessions."""
        summaries = self.get_all_summaries()
        
        if not summaries:
            return {"total_sessions": 0}
        
        total_time = sum(s.elapsed_seconds for s in summaries)
        total_tools = sum(s.total_tool_calls for s in summaries)
        
        # Aggregate tool counts
        tool_totals: dict[str, int] = {}
        for summary in summaries:
            for tool, count in summary.tool_counts.items():
                tool_totals[tool] = tool_totals.get(tool, 0) + count
        
        # Status breakdown
        status_counts: dict[str, int] = {}
        for summary in summaries:
            status = summary.completion_status
            status_counts[status] = status_counts.get(status, 0) + 1
        
        return {
            "total_sessions": len(summaries),
            "total_time_seconds": total_time,
            "avg_time_seconds": total_time / len(summaries),
            "total_tool_calls": total_tools,
            "avg_tools_per_session": total_tools / len(summaries),
            "tool_breakdown": tool_totals,
            "status_breakdown": status_counts,
            "total_files_modified": sum(len(s.files_modified) for s in summaries),
            "total_commits": sum(len(s.commits_made) for s in summaries),
            "total_errors": sum(len(s.errors) for s in summaries),
            "blocked_sessions": status_counts.get("blocked", 0),
        }
