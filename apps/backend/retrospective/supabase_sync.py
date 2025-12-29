"""
Supabase Sync for Retrospectives
================================

Syncs retrospectives to Supabase knowledge base:
1. Creates task_retrospectives entry
2. Extracts and stores task_insights
3. Creates ideation_items from improvements
4. Generates embeddings for semantic search
"""

import os
import json
from datetime import datetime
from pathlib import Path
from typing import Optional, Any

from debug import debug, debug_error, debug_success, debug_warning

from .schemas import (
    Retrospective,
    Decision,
    Issue,
    Improvement,
    CodebaseInsight,
    retrospective_to_dict,
)


# =============================================================================
# CONFIGURATION
# =============================================================================


def is_supabase_sync_enabled() -> bool:
    """Check if Supabase sync is enabled."""
    return os.getenv("SUPABASE_SYNC_ENABLED", "true").lower() == "true"


def get_supabase_url() -> Optional[str]:
    """Get Supabase URL from environment."""
    return os.getenv("SUPABASE_URL")


def get_supabase_key() -> Optional[str]:
    """Get Supabase anon key from environment."""
    return os.getenv("SUPABASE_ANON_KEY")


# =============================================================================
# EMBEDDING GENERATION
# =============================================================================


async def generate_embedding(text: str) -> Optional[list[float]]:
    """
    Generate embedding for text using OpenAI.
    
    Args:
        text: Text to embed
        
    Returns:
        Embedding vector or None on failure
    """
    openai_key = os.getenv("OPENAI_API_KEY")
    if not openai_key:
        debug_warning("supabase_sync", "No OpenAI key for embeddings")
        return None
    
    try:
        import httpx
        
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.openai.com/v1/embeddings",
                headers={
                    "Authorization": f"Bearer {openai_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "text-embedding-ada-002",
                    "input": text[:8000],  # Limit text length
                },
                timeout=30.0,
            )
            
            if response.status_code == 200:
                data = response.json()
                return data["data"][0]["embedding"]
            else:
                debug_error("supabase_sync", f"Embedding API error: {response.status_code}")
                return None
                
    except Exception as e:
        debug_error("supabase_sync", f"Embedding generation failed: {e}")
        return None


# =============================================================================
# INSIGHT EXTRACTION
# =============================================================================


def extract_insights_from_retrospective(
    retro: Retrospective,
) -> list[dict[str, Any]]:
    """
    Extract individual insights from retrospective for task_insights table.
    
    Args:
        retro: The retrospective to extract from
        
    Returns:
        List of insight dictionaries ready for insertion
    """
    insights = []
    
    # Extract from decisions
    for decision in retro.decisions:
        insights.append({
            "task_id": retro.task_id,
            "type": "decision",
            "category": decision.type.value if hasattr(decision.type, 'value') else decision.type,
            "severity": "info",
            "title": decision.title,
            "description": decision.description,
            "rationale": decision.rationale,
            "affected_files": decision.affected_files,
            "tags": ["decision", decision.type.value if hasattr(decision.type, 'value') else decision.type],
        })
    
    # Extract from issues
    for issue in retro.issues:
        severity = issue.severity.value if hasattr(issue.severity, 'value') else issue.severity
        insights.append({
            "task_id": retro.task_id,
            "type": "issue",
            "category": issue.category,
            "severity": severity,
            "title": issue.title,
            "description": issue.description,
            "rationale": issue.resolution or issue.workaround or "",
            "affected_files": issue.related_files,
            "tags": ["issue", issue.category, severity],
        })
    
    # Extract from improvements
    for imp in retro.improvements:
        category = imp.category.value if hasattr(imp.category, 'value') else imp.category
        insights.append({
            "task_id": retro.task_id,
            "type": "improvement",
            "category": category,
            "severity": imp.priority,
            "title": imp.title,
            "description": imp.description,
            "rationale": imp.rationale or "",
            "affected_files": imp.affected_files,
            "tags": ["improvement", category, imp.priority],
        })
    
    # Extract from codebase insights
    for ci in retro.codebase_insights:
        category = ci.category.value if hasattr(ci.category, 'value') else ci.category
        insights.append({
            "task_id": retro.task_id,
            "type": "codebase_insight",
            "category": category,
            "severity": ci.severity,
            "title": ci.title,
            "description": ci.description,
            "rationale": ci.recommendation,
            "affected_files": ci.affected_files,
            "tags": ["codebase", category, ci.industry_standard or ""],
        })
    
    return insights


def create_ideation_from_improvements(
    retro: Retrospective,
) -> list[dict[str, Any]]:
    """
    Create ideation items from retrospective improvements.
    
    Args:
        retro: The retrospective to extract from
        
    Returns:
        List of ideation item dictionaries ready for insertion
    """
    ideations = []
    
    for imp in retro.improvements:
        category = imp.category.value if hasattr(imp.category, 'value') else imp.category
        effort = imp.estimated_effort.value if hasattr(imp.estimated_effort, 'value') else imp.estimated_effort
        
        ideations.append({
            "source_type": "task_discovery",
            "source_task_id": retro.task_id,
            "source_data": {
                "retrospective_task": retro.task_id,
                "discovered_at": retro.generated_at.isoformat(),
            },
            "title": imp.title,
            "description": imp.description,
            "category": category,
            "severity": imp.priority,
            "affected_files": imp.affected_files,
            "recommendation": imp.rationale or f"Discovered during task: {retro.task_name}",
            "estimated_effort": effort,
            "priority_score": _priority_to_score(imp.priority),
            "status": "draft",
            "tags": ["task_discovery", retro.task_id, category],
        })
    
    # Also create ideations from high-severity codebase insights
    for ci in retro.codebase_insights:
        if ci.severity in ["critical", "high"]:
            category = ci.category.value if hasattr(ci.category, 'value') else ci.category
            
            ideations.append({
                "source_type": "task_discovery",
                "source_task_id": retro.task_id,
                "source_data": {
                    "retrospective_task": retro.task_id,
                    "industry_standard": ci.industry_standard,
                    "reference_url": ci.reference_url,
                },
                "title": ci.title,
                "description": ci.description,
                "category": category,
                "severity": ci.severity,
                "affected_files": ci.affected_files,
                "recommendation": ci.recommendation,
                "estimated_effort": "medium",
                "priority_score": _severity_to_score(ci.severity),
                "status": "draft",
                "tags": ["codebase_insight", ci.industry_standard or "", category],
            })
    
    return ideations


def _priority_to_score(priority: str) -> float:
    """Convert priority to numeric score."""
    scores = {
        "critical": 1.0,
        "high": 0.8,
        "medium": 0.5,
        "low": 0.3,
    }
    return scores.get(priority.lower(), 0.5)


def _severity_to_score(severity: str) -> float:
    """Convert severity to numeric score."""
    return _priority_to_score(severity)


# =============================================================================
# SUPABASE SYNC
# =============================================================================


async def sync_retrospective(
    project_dir: Path,
    retro: Retrospective,
    project_id: Optional[str] = None,
) -> bool:
    """
    Sync retrospective to Supabase.
    
    Args:
        project_dir: Project directory (for config lookup)
        retro: The retrospective to sync
        project_id: Optional Supabase project ID
        
    Returns:
        True if sync successful, False otherwise
    """
    if not is_supabase_sync_enabled():
        debug("supabase_sync", "Supabase sync disabled")
        return False
    
    url = get_supabase_url()
    key = get_supabase_key()
    
    if not url or not key:
        debug_warning("supabase_sync", "Supabase not configured")
        return False
    
    debug("supabase_sync", "Syncing retrospective to Supabase", task_id=retro.task_id)
    
    try:
        from supabase import create_client
        
        client = create_client(url, key)
        
        # Get or create project
        if not project_id:
            project_name = project_dir.name
            result = client.table("projects").select("id").eq("name", project_name).single().execute()
            if result.data:
                project_id = result.data["id"]
            else:
                debug_warning("supabase_sync", f"Project not found in Supabase: {project_name}")
                return False
        
        # Insert retrospective
        retro_data = {
            "project_id": project_id,
            "task_id": retro.task_id,
            "task_name": retro.task_name,
            "duration_minutes": retro.duration_minutes,
            "qa_iterations": retro.qa_iterations,
            "files_modified": retro.files_modified,
            "lines_added": retro.lines_added,
            "lines_removed": retro.lines_removed,
            "subtasks_completed": retro.subtasks_completed,
            "subtasks_total": retro.subtasks_total,
            "content": retro.markdown_content,
            "sections": retrospective_to_dict(retro),
            "decisions": [
                {"type": d.type.value if hasattr(d.type, 'value') else d.type, "title": d.title}
                for d in retro.decisions
            ],
            "issues_encountered": [
                {"title": i.title, "severity": i.severity.value if hasattr(i.severity, 'value') else i.severity}
                for i in retro.issues
            ],
            "improvements": [
                {"title": imp.title, "category": imp.category.value if hasattr(imp.category, 'value') else imp.category}
                for imp in retro.improvements
            ],
            "acceptance_criteria": [
                {"criterion": ac.criterion, "status": ac.status.value if hasattr(ac.status, 'value') else ac.status}
                for ac in retro.acceptance_criteria
            ],
            "codebase_insights": [
                {"title": ci.title, "category": ci.category.value if hasattr(ci.category, 'value') else ci.category}
                for ci in retro.codebase_insights
            ],
            "model_used": retro.model_used,
            "spec_directory": retro.spec_directory,
            "generated_at": retro.generated_at.isoformat(),
        }
        
        result = client.table("task_retrospectives").insert(retro_data).execute()
        
        if not result.data:
            debug_error("supabase_sync", "Failed to insert retrospective")
            return False
        
        retrospective_id = result.data[0]["id"]
        debug("supabase_sync", "Retrospective inserted", id=retrospective_id)
        
        # Extract and insert insights
        insights = extract_insights_from_retrospective(retro)
        
        for insight in insights:
            insight["project_id"] = project_id
            insight["retrospective_id"] = retrospective_id
            
            # Generate embedding for semantic search
            embed_text = f"{insight['title']} {insight['description']} {insight.get('rationale', '')}"
            embedding = await generate_embedding(embed_text)
            if embedding:
                insight["embedding"] = embedding
            
            try:
                client.table("task_insights").insert(insight).execute()
            except Exception as e:
                debug_warning("supabase_sync", f"Failed to insert insight: {e}")
        
        debug("supabase_sync", f"Inserted {len(insights)} insights")
        
        # Create ideation items from improvements
        ideations = create_ideation_from_improvements(retro)
        
        for ideation in ideations:
            ideation["project_id"] = project_id
            
            # Generate embedding
            embed_text = f"{ideation['title']} {ideation['description']} {ideation.get('recommendation', '')}"
            embedding = await generate_embedding(embed_text)
            if embedding:
                ideation["embedding"] = embedding
            
            try:
                client.table("ideation_items").insert(ideation).execute()
            except Exception as e:
                debug_warning("supabase_sync", f"Failed to insert ideation: {e}")
        
        debug("supabase_sync", f"Inserted {len(ideations)} ideation items")
        
        debug_success(
            "supabase_sync",
            "Retrospective synced to Supabase",
            task_id=retro.task_id,
            insights=len(insights),
            ideations=len(ideations),
        )
        
        return True
        
    except ImportError:
        debug_error("supabase_sync", "supabase-py not installed")
        return False
    except Exception as e:
        debug_error("supabase_sync", f"Supabase sync failed: {e}")
        return False


async def get_relevant_insights(
    project_dir: Path,
    query: str,
    categories: Optional[list[str]] = None,
    max_results: int = 10,
) -> list[dict[str, Any]]:
    """
    Query relevant insights from Supabase using semantic search.
    
    Args:
        project_dir: Project directory
        query: Search query
        categories: Optional category filter
        max_results: Maximum results to return
        
    Returns:
        List of relevant insight dictionaries
    """
    url = get_supabase_url()
    key = get_supabase_key()
    
    if not url or not key:
        return []
    
    try:
        from supabase import create_client
        
        client = create_client(url, key)
        
        # Get project ID
        project_name = project_dir.name
        result = client.table("projects").select("id").eq("name", project_name).single().execute()
        
        if not result.data:
            return []
        
        project_id = result.data["id"]
        
        # Generate embedding for query
        embedding = await generate_embedding(query)
        
        if embedding:
            # Use vector search
            result = client.rpc(
                "search_task_insights",
                {
                    "query_embedding": embedding,
                    "match_project_id": project_id,
                    "match_categories": categories,
                    "match_threshold": 0.7,
                    "match_count": max_results,
                }
            ).execute()
            
            return result.data or []
        else:
            # Fall back to simple query
            query_builder = client.table("task_insights")\
                .select("*")\
                .eq("project_id", project_id)\
                .eq("status", "active")
            
            if categories:
                query_builder = query_builder.in_("category", categories)
            
            result = query_builder.limit(max_results).execute()
            
            return result.data or []
            
    except Exception as e:
        debug_error("supabase_sync", f"Failed to query insights: {e}")
        return []
