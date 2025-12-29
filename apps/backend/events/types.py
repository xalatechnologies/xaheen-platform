"""
Event Type Definitions
======================

Core type definitions for the Python backend event-driven system.
Mirrors the TypeScript types from apps/frontend/src/main/event-bus/types.ts
"""

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Callable, Dict, List, Optional, TypeVar, Union
from uuid import uuid4


# ============================================================================
# Enums
# ============================================================================

class EventCategory(str, Enum):
    """Top-level event categories matching the XAHEEN pipeline."""
    BUILD = "build"
    SUBTASK = "subtask"
    SESSION = "session"
    QA = "qa"
    HUMAN = "human"
    MEMORY = "memory"
    KB = "kb"
    BMAD = "bmad"
    LINEAR = "linear"
    GITHUB = "github"
    CONTEXT = "context"
    GRAPHITI = "graphiti"
    AGENT = "agent"
    SYSTEM = "system"


class EventType(str, Enum):
    """
    All event types used in the XAHEEN system.
    Format: CATEGORY_ACTION or CATEGORY_ENTITY_ACTION
    """
    # Build lifecycle events
    BUILD_STARTED = "build:started"
    BUILD_COMPLETED = "build:completed"
    BUILD_FAILED = "build:failed"
    BUILD_PAUSED = "build:paused"
    BUILD_RESUMED = "build:resumed"
    BUILD_CANCELLED = "build:cancelled"

    # Subtask events
    SUBTASK_STARTED = "subtask:started"
    SUBTASK_COMPLETED = "subtask:completed"
    SUBTASK_FAILED = "subtask:failed"
    SUBTASK_SKIPPED = "subtask:skipped"
    SUBTASK_BLOCKED = "subtask:blocked"

    # Session events
    SESSION_STARTED = "session:started"
    SESSION_ENDED = "session:ended"
    SESSION_CHECKPOINT = "session:checkpoint"
    SESSION_TOOL_USED = "session:tool:used"
    SESSION_THINKING = "session:thinking"

    # QA events
    QA_STARTED = "qa:started"
    QA_PASSED = "qa:passed"
    QA_FAILED = "qa:failed"
    QA_FIX_STARTED = "qa:fix:started"
    QA_FIX_COMPLETED = "qa:fix:completed"

    # Human intervention events
    HUMAN_INTERVENTION_REQUESTED = "human:intervention:requested"
    HUMAN_INTERVENTION_RESPONDED = "human:intervention:responded"
    HUMAN_FEEDBACK_PROVIDED = "human:feedback:provided"
    HUMAN_APPROVAL_REQUESTED = "human:approval:requested"
    HUMAN_APPROVAL_GRANTED = "human:approval:granted"
    HUMAN_APPROVAL_DENIED = "human:approval:denied"

    # Memory events
    MEMORY_INSIGHT_ADDED = "memory:insight:added"
    MEMORY_CONTEXT_RETRIEVED = "memory:context:retrieved"
    MEMORY_PATTERN_DETECTED = "memory:pattern:detected"

    # Knowledge Base events (from TypeScript)
    KB_DOCUMENT_CREATED = "kb:document:created"
    KB_DOCUMENT_UPDATED = "kb:document:updated"
    KB_DOCUMENT_DELETED = "kb:document:deleted"
    KB_DOCUMENT_SUMMARY_GENERATED = "kb:document:summary_generated"

    # BMAD events
    BMAD_ARTIFACT_CREATED = "bmad:artifact:created"
    BMAD_ARTIFACT_APPROVED = "bmad:artifact:approved"

    # Linear events
    LINEAR_ISSUE_CREATED = "linear:issue:created"
    LINEAR_ISSUE_UPDATED = "linear:issue:updated"

    # GitHub events
    GITHUB_PR_OPENED = "github:pr:opened"
    GITHUB_PR_MERGED = "github:pr:merged"
    GITHUB_PR_CLOSED = "github:pr:closed"
    GITHUB_COMMIT_PUSHED = "github:commit:pushed"

    # Context events
    CONTEXT_INDEX_REGENERATED = "context:index:regenerated"

    # Graphiti memory events
    GRAPHITI_NODE_ADDED = "graphiti:node:added"
    GRAPHITI_EDGE_ADDED = "graphiti:edge:added"
    GRAPHITI_QUERY_EXECUTED = "graphiti:query:executed"

    # Agent events
    AGENT_SUBTASK_COMPLETED = "agent:subtask:completed"
    AGENT_SPAWNED = "agent:spawned"
    AGENT_TERMINATED = "agent:terminated"

    # System events
    SYSTEM_ERROR = "system:error"
    SYSTEM_WARNING = "system:warning"
    SYSTEM_INFO = "system:info"


class JobPriority(str, Enum):
    """Job priority levels (numeric values for Supabase: 0-7)."""
    CRITICAL = "critical"  # 0
    HIGH = "high"          # 1
    MEDIUM = "medium"      # 3
    LOW = "low"            # 5
    SCHEDULED = "scheduled"  # 7


class JobStatus(str, Enum):
    """Job processing status."""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


# ============================================================================
# Vector Clock
# ============================================================================

VectorClock = Dict[str, int]


def merge_vector_clocks(a: VectorClock, b: VectorClock) -> VectorClock:
    """Merge two vector clocks, taking the max of each component."""
    result = dict(a)
    for service, timestamp in b.items():
        result[service] = max(result.get(service, 0), timestamp)
    return result


def happened_before(clock_a: VectorClock, clock_b: VectorClock) -> bool:
    """Check if event A happened before event B (causality)."""
    all_less_or_equal = True
    at_least_one_less = False

    all_services = set(clock_a.keys()) | set(clock_b.keys())
    for service in all_services:
        a = clock_a.get(service, 0)
        b = clock_b.get(service, 0)
        if a > b:
            return False
        if a < b:
            at_least_one_less = True

    return all_less_or_equal and at_least_one_less


def are_concurrent(clock_a: VectorClock, clock_b: VectorClock) -> bool:
    """Check if two events are concurrent (neither happened before the other)."""
    return not happened_before(clock_a, clock_b) and not happened_before(clock_b, clock_a)


# ============================================================================
# Event Data Classes
# ============================================================================

@dataclass
class BaseEvent:
    """
    Base event structure - all events inherit from this.
    Mirrors TypeScript BaseEvent interface.
    """
    type: str
    source: str
    project_id: str
    payload: Dict[str, Any] = field(default_factory=dict)
    id: str = field(default_factory=lambda: str(uuid4()))
    timestamp: datetime = field(default_factory=datetime.utcnow)
    vector_clock: VectorClock = field(default_factory=dict)
    caused_by: Optional[str] = None  # Event ID that caused this event
    user_id: Optional[str] = None
    agent_id: Optional[str] = None
    spec_id: Optional[str] = None  # XAHEEN-specific: spec identifier

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            "id": self.id,
            "type": self.type,
            "source": self.source,
            "project_id": self.project_id,
            "payload": self.payload,
            "timestamp": self.timestamp.isoformat(),
            "vector_clock": self.vector_clock,
            "caused_by": self.caused_by,
            "user_id": self.user_id,
            "agent_id": self.agent_id,
            "spec_id": self.spec_id,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "BaseEvent":
        """Create from dictionary."""
        timestamp = data.get("timestamp")
        if isinstance(timestamp, str):
            timestamp = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        elif timestamp is None:
            timestamp = datetime.utcnow()

        return cls(
            id=data.get("id", str(uuid4())),
            type=data["type"],
            source=data["source"],
            project_id=data["project_id"],
            payload=data.get("payload", {}),
            timestamp=timestamp,
            vector_clock=data.get("vector_clock", {}),
            caused_by=data.get("caused_by"),
            user_id=data.get("user_id"),
            agent_id=data.get("agent_id"),
            spec_id=data.get("spec_id"),
        )


# Type alias for event (can be extended with specific event classes)
Event = BaseEvent


# ============================================================================
# Job Types
# ============================================================================

@dataclass
class Job:
    """
    Job queue item structure.
    Maps to Supabase job_queue table.
    """
    type: str
    payload: Dict[str, Any]
    project_id: str
    id: str = field(default_factory=lambda: str(uuid4()))
    priority: JobPriority = JobPriority.MEDIUM
    status: JobStatus = JobStatus.PENDING
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    retries: int = 0
    max_retries: int = 3
    created_at: datetime = field(default_factory=datetime.utcnow)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    scheduled_for: datetime = field(default_factory=datetime.utcnow)
    webhook_url: Optional[str] = None

    # Priority numeric mapping for Supabase
    PRIORITY_MAP: Dict[JobPriority, int] = field(default_factory=lambda: {
        JobPriority.CRITICAL: 0,
        JobPriority.HIGH: 1,
        JobPriority.MEDIUM: 3,
        JobPriority.LOW: 5,
        JobPriority.SCHEDULED: 7,
    }, repr=False)

    REVERSE_PRIORITY_MAP: Dict[int, JobPriority] = field(default_factory=lambda: {
        0: JobPriority.CRITICAL,
        1: JobPriority.HIGH,
        3: JobPriority.MEDIUM,
        5: JobPriority.LOW,
        7: JobPriority.SCHEDULED,
    }, repr=False)

    def to_supabase_row(self) -> Dict[str, Any]:
        """Convert to Supabase row format."""
        return {
            "id": self.id,
            "type": self.type,
            "priority": self.PRIORITY_MAP[self.priority],
            "status": self.status.value,
            "payload": self.payload,
            "result": self.result,
            "error": self.error,
            "retries": self.retries,
            "max_retries": self.max_retries,
            "created_at": self.created_at.isoformat(),
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "scheduled_for": self.scheduled_for.isoformat(),
            "project_id": self.project_id,
            "webhook_url": self.webhook_url,
        }

    @classmethod
    def from_supabase_row(cls, row: Dict[str, Any]) -> "Job":
        """Create from Supabase row."""
        priority_num = row.get("priority", 3)
        priority = cls.REVERSE_PRIORITY_MAP.get(priority_num, JobPriority.MEDIUM)

        def parse_dt(val: Any) -> Optional[datetime]:
            if val is None:
                return None
            if isinstance(val, datetime):
                return val
            if isinstance(val, str):
                return datetime.fromisoformat(val.replace("Z", "+00:00"))
            return None

        return cls(
            id=row["id"],
            type=row["type"],
            priority=priority,
            status=JobStatus(row.get("status", "pending")),
            payload=row.get("payload", {}),
            result=row.get("result"),
            error=row.get("error"),
            retries=row.get("retries", 0),
            max_retries=row.get("max_retries", 3),
            created_at=parse_dt(row.get("created_at")) or datetime.utcnow(),
            started_at=parse_dt(row.get("started_at")),
            completed_at=parse_dt(row.get("completed_at")),
            scheduled_for=parse_dt(row.get("scheduled_for")) or datetime.utcnow(),
            project_id=row["project_id"],
            webhook_url=row.get("webhook_url"),
        )


# ============================================================================
# Handler Types
# ============================================================================

# Generic type for events
T = TypeVar("T", bound=BaseEvent)

# Event handler function type
EventHandler = Callable[[Event], None]
AsyncEventHandler = Callable[[Event], Any]  # Can return coroutine


@dataclass
class EventSubscription:
    """Subscription to events matching a pattern."""
    id: str
    pattern: str
    handler: Union[EventHandler, AsyncEventHandler]
    priority: int = 50
    is_async: bool = False

    def matches(self, event_type: str) -> bool:
        """Check if event type matches the subscription pattern."""
        # Exact match
        if event_type == self.pattern:
            return True

        # Wildcard match
        if self.pattern == "*":
            return True

        # Pattern matching with wildcards
        if "*" in self.pattern:
            import re
            regex_pattern = self.pattern.replace("*", ".*").replace(":", r"\:")
            return bool(re.match(f"^{regex_pattern}$", event_type))

        return False


# ============================================================================
# Metrics Types
# ============================================================================

@dataclass
class EventMetrics:
    """Metrics for a specific event type."""
    event_type: str
    count: int = 0
    success_count: int = 0
    failure_count: int = 0
    average_latency_ms: float = 0.0
    p95_latency_ms: float = 0.0
    p99_latency_ms: float = 0.0


@dataclass
class JobMetrics:
    """Metrics for a job type."""
    job_type: str
    pending: int = 0
    processing: int = 0
    completed: int = 0
    failed: int = 0
    average_processing_time_ms: float = 0.0


@dataclass
class SystemHealth:
    """Overall system health status."""
    event_bus_healthy: bool = True
    events_processed: int = 0
    error_rate: float = 0.0
    job_queue_healthy: bool = True
    queue_depth: int = 0
    processing_rate: float = 0.0
    services: List[Dict[str, Any]] = field(default_factory=list)
