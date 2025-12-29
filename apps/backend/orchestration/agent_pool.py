"""
Agent Pool Module
=================

Registry and lifecycle management for agents.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Callable

from .config import OrchestrationConfig, get_orchestration_config
from .models import AgentType, RoutingDecision, TaskContext

logger = logging.getLogger(__name__)


class AgentStatus(str, Enum):
    """Status of an agent instance."""

    IDLE = "idle"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    TIMEOUT = "timeout"
    CANCELLED = "cancelled"


@dataclass
class AgentInstance:
    """
    Represents a running or completed agent instance.
    """

    id: str
    agent_type: AgentType
    status: AgentStatus = AgentStatus.IDLE
    task_id: str = ""
    started_at: str | None = None
    completed_at: str | None = None
    error: str | None = None
    result: Any = None

    # Resource tracking
    tokens_used: int = 0
    cost_usd: float = 0.0
    duration_ms: int = 0

    def mark_running(self, task_id: str) -> None:
        """Mark agent as running."""
        self.status = AgentStatus.RUNNING
        self.task_id = task_id
        self.started_at = datetime.now(timezone.utc).isoformat()

    def mark_completed(self, result: Any = None) -> None:
        """Mark agent as completed."""
        self.status = AgentStatus.COMPLETED
        self.completed_at = datetime.now(timezone.utc).isoformat()
        self.result = result
        if self.started_at:
            start = datetime.fromisoformat(self.started_at)
            end = datetime.fromisoformat(self.completed_at)
            self.duration_ms = int((end - start).total_seconds() * 1000)

    def mark_failed(self, error: str) -> None:
        """Mark agent as failed."""
        self.status = AgentStatus.FAILED
        self.completed_at = datetime.now(timezone.utc).isoformat()
        self.error = error
        if self.started_at:
            start = datetime.fromisoformat(self.started_at)
            end = datetime.fromisoformat(self.completed_at)
            self.duration_ms = int((end - start).total_seconds() * 1000)


@dataclass
class AgentPoolStats:
    """Statistics for the agent pool."""

    total_agents: int = 0
    idle_agents: int = 0
    running_agents: int = 0
    completed_agents: int = 0
    failed_agents: int = 0
    total_tasks_executed: int = 0
    total_tokens_used: int = 0
    total_cost_usd: float = 0.0
    average_duration_ms: float = 0.0


class AgentFactory:
    """
    Factory for creating agent instances.

    Integrates with the Claude SDK client to create actual agents.
    """

    def __init__(
        self,
        project_dir: Path,
        spec_dir: Path,
    ):
        """
        Initialize the agent factory.

        Args:
            project_dir: Project root directory
            spec_dir: Spec directory
        """
        self.project_dir = project_dir
        self.spec_dir = spec_dir

    def create_agent(
        self,
        agent_type: AgentType,
        routing: RoutingDecision,
    ) -> AgentInstance:
        """
        Create a new agent instance.

        Args:
            agent_type: Type of agent to create
            routing: Routing decision with model configuration

        Returns:
            AgentInstance ready to execute
        """
        agent_id = f"{agent_type.value}-{uuid.uuid4().hex[:8]}"

        return AgentInstance(
            id=agent_id,
            agent_type=agent_type,
            status=AgentStatus.IDLE,
        )


class AgentPool:
    """
    Registry and lifecycle management for agents.

    Manages:
    - Agent creation and registration
    - Concurrent execution limits
    - Resource tracking
    - Cleanup and lifecycle
    """

    def __init__(
        self,
        config: OrchestrationConfig | None = None,
        factory: AgentFactory | None = None,
    ):
        """
        Initialize the agent pool.

        Args:
            config: Orchestration configuration
            factory: Agent factory for creating instances
        """
        self.config = config or get_orchestration_config()
        self._factory = factory

        # Agent registry
        self._agents: dict[str, AgentInstance] = {}
        self._agents_by_type: dict[AgentType, list[str]] = {
            t: [] for t in AgentType
        }

        # Concurrency control
        self._semaphore = asyncio.Semaphore(self.config.max_parallel_agents)
        self._running_count = 0

        # Statistics
        self._total_tasks = 0
        self._total_tokens = 0
        self._total_cost = 0.0
        self._total_duration_ms = 0

    def set_factory(self, factory: AgentFactory) -> None:
        """Set the agent factory."""
        self._factory = factory

    def get_agent(self, agent_type: str | AgentType) -> AgentInstance | None:
        """
        Get or create an agent of the specified type.

        Args:
            agent_type: Type of agent needed

        Returns:
            AgentInstance or None if pool is at capacity
        """
        if isinstance(agent_type, str):
            agent_type = AgentType(agent_type)

        # Check for idle agent of this type
        type_agents = self._agents_by_type.get(agent_type, [])
        for agent_id in type_agents:
            agent = self._agents.get(agent_id)
            if agent and agent.status == AgentStatus.IDLE:
                return agent

        # Create new agent if under limit
        if self._running_count >= self.config.max_parallel_agents:
            logger.warning(
                f"Agent pool at capacity ({self.config.max_parallel_agents})"
            )
            return None

        if not self._factory:
            raise ValueError("Agent factory not set. Call set_factory first.")

        # Create with default routing (will be overridden when executing)
        from .models import MODEL_SONNET

        default_routing = RoutingDecision(
            model_id=MODEL_SONNET,
            thinking_budget=4096,
            agent_type=agent_type.value,
        )

        agent = self._factory.create_agent(agent_type, default_routing)
        self._register_agent(agent)

        return agent

    def _register_agent(self, agent: AgentInstance) -> None:
        """Register an agent in the pool."""
        self._agents[agent.id] = agent
        self._agents_by_type[agent.agent_type].append(agent.id)

    def release_agent(self, agent_id: str) -> None:
        """
        Release an agent back to the pool.

        Args:
            agent_id: ID of agent to release
        """
        agent = self._agents.get(agent_id)
        if not agent:
            return

        if agent.status == AgentStatus.RUNNING:
            self._running_count -= 1

        # Update statistics
        self._total_tokens += agent.tokens_used
        self._total_cost += agent.cost_usd
        self._total_duration_ms += agent.duration_ms

        # Reset agent for reuse
        agent.status = AgentStatus.IDLE
        agent.task_id = ""
        agent.started_at = None
        agent.completed_at = None
        agent.error = None
        agent.result = None
        agent.tokens_used = 0
        agent.cost_usd = 0.0
        agent.duration_ms = 0

    def remove_agent(self, agent_id: str) -> None:
        """
        Remove an agent from the pool.

        Args:
            agent_id: ID of agent to remove
        """
        agent = self._agents.pop(agent_id, None)
        if not agent:
            return

        if agent.status == AgentStatus.RUNNING:
            self._running_count -= 1

        # Remove from type index
        type_list = self._agents_by_type.get(agent.agent_type, [])
        if agent_id in type_list:
            type_list.remove(agent_id)

    async def acquire(self) -> None:
        """Acquire a slot in the pool (for concurrency limiting)."""
        await self._semaphore.acquire()
        self._running_count += 1

    def release(self) -> None:
        """Release a slot in the pool."""
        self._running_count -= 1
        self._semaphore.release()

    def mark_agent_running(self, agent_id: str, task_id: str) -> None:
        """Mark an agent as running a task."""
        agent = self._agents.get(agent_id)
        if agent:
            agent.mark_running(task_id)
            self._running_count += 1
            self._total_tasks += 1

    def mark_agent_completed(
        self,
        agent_id: str,
        result: Any = None,
        tokens_used: int = 0,
        cost_usd: float = 0.0,
    ) -> None:
        """Mark an agent as completed."""
        agent = self._agents.get(agent_id)
        if agent:
            agent.mark_completed(result)
            agent.tokens_used = tokens_used
            agent.cost_usd = cost_usd
            self._running_count = max(0, self._running_count - 1)

    def mark_agent_failed(self, agent_id: str, error: str) -> None:
        """Mark an agent as failed."""
        agent = self._agents.get(agent_id)
        if agent:
            agent.mark_failed(error)
            self._running_count = max(0, self._running_count - 1)

    def get_stats(self) -> AgentPoolStats:
        """Get pool statistics."""
        idle = sum(
            1 for a in self._agents.values() if a.status == AgentStatus.IDLE
        )
        running = sum(
            1 for a in self._agents.values() if a.status == AgentStatus.RUNNING
        )
        completed = sum(
            1 for a in self._agents.values() if a.status == AgentStatus.COMPLETED
        )
        failed = sum(
            1 for a in self._agents.values() if a.status == AgentStatus.FAILED
        )

        avg_duration = 0.0
        if self._total_tasks > 0:
            avg_duration = self._total_duration_ms / self._total_tasks

        return AgentPoolStats(
            total_agents=len(self._agents),
            idle_agents=idle,
            running_agents=running,
            completed_agents=completed,
            failed_agents=failed,
            total_tasks_executed=self._total_tasks,
            total_tokens_used=self._total_tokens,
            total_cost_usd=self._total_cost,
            average_duration_ms=avg_duration,
        )

    def get_running_agents(self) -> list[AgentInstance]:
        """Get list of currently running agents."""
        return [
            a for a in self._agents.values() if a.status == AgentStatus.RUNNING
        ]

    def get_idle_agents(self) -> list[AgentInstance]:
        """Get list of idle agents."""
        return [a for a in self._agents.values() if a.status == AgentStatus.IDLE]

    def get_agents_by_type(self, agent_type: AgentType) -> list[AgentInstance]:
        """Get all agents of a specific type."""
        agent_ids = self._agents_by_type.get(agent_type, [])
        return [self._agents[aid] for aid in agent_ids if aid in self._agents]

    def clear_completed(self) -> int:
        """
        Clear completed agents from the pool.

        Returns:
            Number of agents cleared
        """
        to_remove = [
            aid
            for aid, a in self._agents.items()
            if a.status in (AgentStatus.COMPLETED, AgentStatus.FAILED)
        ]

        for agent_id in to_remove:
            self.remove_agent(agent_id)

        return len(to_remove)

    def clear_all(self) -> None:
        """Clear all agents from the pool."""
        self._agents.clear()
        self._agents_by_type = {t: [] for t in AgentType}
        self._running_count = 0

    async def shutdown(self, timeout: float = 30.0) -> None:
        """
        Shutdown the pool, waiting for running agents.

        Args:
            timeout: Maximum time to wait for agents to complete
        """
        if not self._running_count:
            self.clear_all()
            return

        logger.info(
            f"Waiting for {self._running_count} agents to complete..."
        )

        # Wait for running agents with timeout
        start = datetime.now(timezone.utc)
        while self._running_count > 0:
            elapsed = (datetime.now(timezone.utc) - start).total_seconds()
            if elapsed > timeout:
                logger.warning(
                    f"Timeout waiting for agents, {self._running_count} still running"
                )
                break
            await asyncio.sleep(0.5)

        self.clear_all()


def create_agent_pool(
    project_dir: Path,
    spec_dir: Path,
    config: OrchestrationConfig | None = None,
) -> AgentPool:
    """
    Factory function to create an AgentPool with factory.

    Args:
        project_dir: Project root directory
        spec_dir: Spec directory
        config: Optional orchestration configuration

    Returns:
        Configured AgentPool
    """
    factory = AgentFactory(project_dir, spec_dir)
    pool = AgentPool(config=config, factory=factory)
    return pool
