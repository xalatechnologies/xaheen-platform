"""
Regression Memory
==================

Tracks historical failures using the Supabase task_insights table.
Provides vector similarity search to find similar past failures
and prevent regressions.

The task_insights table schema (from retrospective/supabase_sync.py):
- id: UUID
- project_id: UUID
- task_id: string
- retrospective_id: UUID (optional)
- type: string (decision, issue, improvement, codebase_insight)
- category: string
- severity: string (critical, high, medium, low)
- title: string
- description: string
- rationale: string
- affected_files: string[]
- tags: string[]
- embedding: vector(1536) - for semantic search
- status: string (active, resolved, archived)
- created_at: timestamp
"""

import logging
import os
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class FailureRecord:
    """
    A record of a past failure.

    Attributes:
        id: Unique identifier
        task_id: Task where failure occurred
        title: Brief title of the failure
        description: Detailed description
        category: Category of failure
        severity: Severity level
        affected_files: Files involved in the failure
        solution: How the failure was resolved
        similarity_score: Similarity to current query (0.0-1.0)
        created_at: When the failure was recorded
    """

    id: str
    task_id: str
    title: str
    description: str
    category: str = ""
    severity: str = "medium"
    affected_files: list[str] = field(default_factory=list)
    solution: str = ""
    similarity_score: float = 0.0
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "id": self.id,
            "task_id": self.task_id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "severity": self.severity,
            "affected_files": self.affected_files,
            "solution": self.solution,
            "similarity_score": self.similarity_score,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FailureRecord":
        """Create from dictionary."""
        return cls(
            id=data.get("id", ""),
            task_id=data.get("task_id", ""),
            title=data.get("title", ""),
            description=data.get("description", ""),
            category=data.get("category", ""),
            severity=data.get("severity", "medium"),
            affected_files=data.get("affected_files", []),
            solution=data.get("rationale", "") or data.get("solution", ""),
            similarity_score=data.get("similarity", 0.0),
            created_at=data.get("created_at", datetime.now(timezone.utc).isoformat()),
        )


class RegressionMemory:
    """
    Regression memory using Supabase task_insights table.

    Provides:
    1. check_for_regressions() - Find similar past failures
    2. record_failure() - Store new failures for future reference

    Uses vector similarity search when embeddings are available,
    falls back to keyword matching otherwise.
    """

    def __init__(
        self,
        project_dir: Path,
        supabase_url: str | None = None,
        supabase_key: str | None = None,
        similarity_threshold: float = 0.7,
        max_results: int = 5,
    ):
        """
        Initialize regression memory.

        Args:
            project_dir: Project directory
            supabase_url: Supabase project URL (or from env)
            supabase_key: Supabase anon key (or from env)
            similarity_threshold: Minimum similarity for matches
            max_results: Maximum results to return
        """
        self.project_dir = project_dir
        self.supabase_url = supabase_url or os.getenv("SUPABASE_URL", "")
        self.supabase_key = supabase_key or os.getenv("SUPABASE_ANON_KEY", "")
        self.similarity_threshold = similarity_threshold
        self.max_results = max_results

        self._client = None
        self._project_id: str | None = None

    def is_available(self) -> bool:
        """Check if Supabase is configured."""
        return bool(self.supabase_url and self.supabase_key)

    async def _get_client(self):
        """Get or create Supabase client."""
        if self._client is not None:
            return self._client

        if not self.is_available():
            return None

        try:
            from supabase import create_client

            self._client = create_client(self.supabase_url, self.supabase_key)
            return self._client
        except ImportError:
            logger.warning("supabase-py not installed")
            return None
        except Exception as e:
            logger.warning(f"Failed to create Supabase client: {e}")
            return None

    async def _get_project_id(self) -> str | None:
        """Get the project ID from Supabase."""
        if self._project_id is not None:
            return self._project_id

        client = await self._get_client()
        if not client:
            return None

        try:
            project_name = self.project_dir.name
            result = (
                client.table("projects")
                .select("id")
                .eq("name", project_name)
                .single()
                .execute()
            )

            if result.data:
                self._project_id = result.data["id"]
                return self._project_id

        except Exception as e:
            logger.debug(f"Failed to get project ID: {e}")

        return None

    async def _generate_embedding(self, text: str) -> list[float] | None:
        """
        Generate embedding for text using OpenAI.

        Args:
            text: Text to embed

        Returns:
            Embedding vector or None
        """
        openai_key = os.getenv("OPENAI_API_KEY")
        if not openai_key:
            return None

        try:
            import httpx

            async with httpx.AsyncClient() as http_client:
                response = await http_client.post(
                    "https://api.openai.com/v1/embeddings",
                    headers={
                        "Authorization": f"Bearer {openai_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "text-embedding-ada-002",
                        "input": text[:8000],
                    },
                    timeout=30.0,
                )

                if response.status_code == 200:
                    data = response.json()
                    return data["data"][0]["embedding"]

        except Exception as e:
            logger.debug(f"Failed to generate embedding: {e}")

        return None

    async def check_for_regressions(
        self,
        subtask: dict[str, Any],
        files_to_modify: list[str],
    ) -> list[dict[str, Any]]:
        """
        Check for potential regressions based on similar past failures.

        Args:
            subtask: Current subtask dictionary
            files_to_modify: Files that will be modified

        Returns:
            List of similar past failures
        """
        client = await self._get_client()
        if not client:
            return []

        project_id = await self._get_project_id()
        if not project_id:
            return []

        # Build search query from subtask
        subtask_desc = subtask.get("description", "")
        subtask_id = subtask.get("id", "")
        query_text = f"{subtask_desc} {subtask_id} {' '.join(files_to_modify)}"

        try:
            # Try vector search first
            embedding = await self._generate_embedding(query_text)

            if embedding:
                # Use vector similarity search
                result = client.rpc(
                    "search_task_insights",
                    {
                        "query_embedding": embedding,
                        "match_project_id": project_id,
                        "match_categories": ["issue"],  # Only look at issues
                        "match_threshold": self.similarity_threshold,
                        "match_count": self.max_results,
                    },
                ).execute()

                if result.data:
                    return [
                        FailureRecord.from_dict(item).to_dict()
                        for item in result.data
                    ]

            # Fall back to keyword search
            return await self._keyword_search(
                client, project_id, subtask_desc, files_to_modify
            )

        except Exception as e:
            logger.warning(f"Failed to check for regressions: {e}")
            return []

    async def _keyword_search(
        self,
        client,
        project_id: str,
        description: str,
        files: list[str],
    ) -> list[dict[str, Any]]:
        """
        Fall back to keyword-based search.

        Args:
            client: Supabase client
            project_id: Project ID
            description: Subtask description
            files: Files to search for

        Returns:
            List of matching failures
        """
        try:
            # Search by type=issue for the project
            query = (
                client.table("task_insights")
                .select("*")
                .eq("project_id", project_id)
                .eq("type", "issue")
                .eq("status", "active")
                .order("created_at", desc=True)
                .limit(self.max_results * 2)
            )

            result = query.execute()

            if not result.data:
                return []

            # Filter by relevance
            relevant = []
            description_words = set(description.lower().split())
            file_names = set(f.split("/")[-1].lower() for f in files)

            for item in result.data:
                score = 0.0

                # Check title/description overlap
                item_text = (
                    f"{item.get('title', '')} {item.get('description', '')}"
                ).lower()
                item_words = set(item_text.split())
                overlap = len(description_words & item_words)
                if overlap > 0:
                    score += 0.3 * min(1.0, overlap / 5)

                # Check file overlap
                item_files = item.get("affected_files", [])
                item_file_names = set(
                    f.split("/")[-1].lower() for f in item_files
                )
                file_overlap = len(file_names & item_file_names)
                if file_overlap > 0:
                    score += 0.5 * min(1.0, file_overlap / len(files) if files else 0)

                # Check severity boost
                if item.get("severity") in ["critical", "high"]:
                    score += 0.2

                if score >= 0.3:  # Lower threshold for keyword search
                    item["similarity"] = score
                    relevant.append(item)

            # Sort by score and return top results
            relevant.sort(key=lambda x: x.get("similarity", 0), reverse=True)
            return [
                FailureRecord.from_dict(item).to_dict()
                for item in relevant[: self.max_results]
            ]

        except Exception as e:
            logger.warning(f"Keyword search failed: {e}")
            return []

    async def record_failure(
        self,
        failure_type: str,
        description: str,
        affected_files: list[str],
        solution: str | None = None,
        severity: str = "medium",
        category: str = "implementation",
        task_id: str | None = None,
    ) -> bool:
        """
        Record a failure for future regression checking.

        Args:
            failure_type: Type of failure (e.g., "build_error", "test_failure")
            description: Detailed description of the failure
            affected_files: Files involved in the failure
            solution: How the failure was resolved
            severity: Severity level (critical, high, medium, low)
            category: Category (implementation, integration, security, etc.)
            task_id: Optional task ID for context

        Returns:
            True if recorded successfully
        """
        client = await self._get_client()
        if not client:
            return False

        project_id = await self._get_project_id()
        if not project_id:
            return False

        try:
            # Build insight data
            insight_data = {
                "project_id": project_id,
                "task_id": task_id or "reflection",
                "type": "issue",
                "category": category,
                "severity": severity,
                "title": f"{failure_type}: {description[:100]}",
                "description": description,
                "rationale": solution or "",
                "affected_files": affected_files,
                "tags": ["regression_memory", failure_type, category],
                "status": "active",
            }

            # Generate embedding for future similarity search
            embed_text = f"{insight_data['title']} {description} {' '.join(affected_files)}"
            embedding = await self._generate_embedding(embed_text)
            if embedding:
                insight_data["embedding"] = embedding

            # Insert into task_insights
            result = client.table("task_insights").insert(insight_data).execute()

            if result.data:
                logger.info(f"Recorded failure: {failure_type}")
                return True

            return False

        except Exception as e:
            logger.warning(f"Failed to record failure: {e}")
            return False

    async def get_recent_failures(
        self,
        limit: int = 10,
        severity_filter: list[str] | None = None,
    ) -> list[FailureRecord]:
        """
        Get recent failures from the project.

        Args:
            limit: Maximum number of results
            severity_filter: Optional severity filter

        Returns:
            List of recent failures
        """
        client = await self._get_client()
        if not client:
            return []

        project_id = await self._get_project_id()
        if not project_id:
            return []

        try:
            query = (
                client.table("task_insights")
                .select("*")
                .eq("project_id", project_id)
                .eq("type", "issue")
                .eq("status", "active")
                .order("created_at", desc=True)
                .limit(limit)
            )

            if severity_filter:
                query = query.in_("severity", severity_filter)

            result = query.execute()

            if result.data:
                return [FailureRecord.from_dict(item) for item in result.data]

            return []

        except Exception as e:
            logger.warning(f"Failed to get recent failures: {e}")
            return []

    async def mark_resolved(self, failure_id: str) -> bool:
        """
        Mark a failure as resolved.

        Args:
            failure_id: ID of the failure to resolve

        Returns:
            True if updated successfully
        """
        client = await self._get_client()
        if not client:
            return False

        try:
            result = (
                client.table("task_insights")
                .update({"status": "resolved"})
                .eq("id", failure_id)
                .execute()
            )

            return bool(result.data)

        except Exception as e:
            logger.warning(f"Failed to mark failure resolved: {e}")
            return False


async def create_regression_memory(
    project_dir: Path,
    supabase_url: str | None = None,
    supabase_key: str | None = None,
) -> RegressionMemory | None:
    """
    Create a RegressionMemory instance if Supabase is configured.

    Args:
        project_dir: Project directory
        supabase_url: Optional Supabase URL
        supabase_key: Optional Supabase key

    Returns:
        RegressionMemory instance or None
    """
    memory = RegressionMemory(
        project_dir=project_dir,
        supabase_url=supabase_url,
        supabase_key=supabase_key,
    )

    if memory.is_available():
        return memory

    return None
