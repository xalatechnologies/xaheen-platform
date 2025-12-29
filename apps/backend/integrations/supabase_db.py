"""
Supabase Database Client

Provides unified database access to Supabase for all Python backend operations.
Enables agent executions, task updates, and project data to be stored in the
central database for cross-device synchronization.

Environment Variables:
    SUPABASE_URL: Supabase project URL
    SUPABASE_SERVICE_KEY: Service role key (bypasses RLS)
"""

import os
from typing import Optional, Dict, Any, List
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

# Lazy import to avoid dependency issues
_supabase_client = None


def _get_supabase_config() -> Optional[Dict[str, str]]:
    """Get Supabase configuration from environment variables."""
    url = os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY")
    
    if not url or not service_key:
        return None
    
    return {
        "url": url,
        "key": service_key,
    }


def get_supabase():
    """
    Get Supabase client instance.
    Uses service role key to bypass RLS for backend operations.
    """
    global _supabase_client
    
    if _supabase_client is not None:
        return _supabase_client
    
    config = _get_supabase_config()
    if not config:
        logger.warning(
            "[SupabaseDB] Not configured. Set SUPABASE_URL and SUPABASE_SERVICE_KEY."
        )
        return None
    
    try:
        from supabase import create_client, Client
        _supabase_client = create_client(config["url"], config["key"])
        logger.info("[SupabaseDB] Client initialized successfully")
        return _supabase_client
    except ImportError:
        logger.warning(
            "[SupabaseDB] supabase-py not installed. Run: pip install supabase"
        )
        return None
    except Exception as e:
        logger.error(f"[SupabaseDB] Failed to initialize: {e}")
        return None


def is_available() -> bool:
    """Check if Supabase is configured and available."""
    return get_supabase() is not None


class AgentExecutionLogger:
    """
    Logs agent executions to Supabase for cross-device visibility.
    
    Usage:
        logger = AgentExecutionLogger(project_id)
        execution_id = logger.start_execution(agent_type="coder", task="Build feature")
        logger.log_progress(execution_id, "Generating code...")
        logger.complete_execution(execution_id, status="success")
    """
    
    def __init__(self, project_id: str):
        self.project_id = project_id
        self.client = get_supabase()
    
    def start_execution(
        self,
        agent_type: str,
        task_id: Optional[str] = None,
        description: Optional[str] = None,
        model: Optional[str] = None,
    ) -> Optional[str]:
        """
        Log the start of an agent execution.
        
        Returns:
            Execution ID if successful, None otherwise
        """
        if not self.client:
            return None
        
        try:
            data = {
                "project_id": self.project_id,
                "agent_type": agent_type,
                "task_id": task_id,
                "description": description,
                "model": model,
                "status": "running",
                "started_at": datetime.utcnow().isoformat(),
            }
            
            result = self.client.table("agent_executions").insert(data).execute()
            
            if result.data:
                execution_id = result.data[0]["id"]
                logger.info(f"[SupabaseDB] Started execution: {execution_id}")
                return execution_id
            
            return None
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to start execution: {e}")
            return None
    
    def log_progress(
        self,
        execution_id: str,
        message: str,
        phase: Optional[str] = None,
        subtask_index: Optional[int] = None,
        total_subtasks: Optional[int] = None,
    ) -> bool:
        """Log progress update for an execution."""
        if not self.client:
            return False
        
        try:
            progress_data = {
                "message": message,
                "phase": phase,
                "subtask_index": subtask_index,
                "total_subtasks": total_subtasks,
                "timestamp": datetime.utcnow().isoformat(),
            }
            
            # Update the execution with latest progress
            self.client.table("agent_executions").update({
                "progress": progress_data,
                "updated_at": datetime.utcnow().isoformat(),
            }).eq("id", execution_id).execute()
            
            return True
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to log progress: {e}")
            return False
    
    def complete_execution(
        self,
        execution_id: str,
        status: str = "success",
        result_summary: Optional[str] = None,
        error_message: Optional[str] = None,
        tokens_used: Optional[int] = None,
        cost_usd: Optional[float] = None,
    ) -> bool:
        """Mark an execution as complete."""
        if not self.client:
            return False
        
        try:
            update_data = {
                "status": status,
                "completed_at": datetime.utcnow().isoformat(),
                "result_summary": result_summary,
                "error_message": error_message,
                "tokens_used": tokens_used,
                "cost_usd": cost_usd,
            }
            
            self.client.table("agent_executions").update(update_data).eq(
                "id", execution_id
            ).execute()
            
            logger.info(f"[SupabaseDB] Completed execution: {execution_id} ({status})")
            return True
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to complete execution: {e}")
            return False


class TaskRepository:
    """
    CRUD operations for tasks in Supabase.
    """
    
    def __init__(self, project_id: str):
        self.project_id = project_id
        self.client = get_supabase()
    
    def get_tasks(self) -> List[Dict[str, Any]]:
        """Get all tasks for the project."""
        if not self.client:
            return []
        
        try:
            result = self.client.table("tasks").select("*").eq(
                "project_id", self.project_id
            ).order("created_at", desc=True).execute()
            
            return result.data or []
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to get tasks: {e}")
            return []
    
    def create_task(
        self,
        spec_id: str,
        title: str,
        description: Optional[str] = None,
        status: str = "pending",
        priority: str = "normal",
    ) -> Optional[Dict[str, Any]]:
        """Create a new task."""
        if not self.client:
            return None
        
        try:
            data = {
                "project_id": self.project_id,
                "spec_id": spec_id,
                "title": title,
                "description": description,
                "status": status,
                "priority": priority,
            }
            
            result = self.client.table("tasks").insert(data).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to create task: {e}")
            return None
    
    def update_task_status(
        self,
        task_id: str,
        status: str,
        review_reason: Optional[str] = None,
    ) -> bool:
        """Update task status."""
        if not self.client:
            return False
        
        try:
            update_data = {
                "status": status,
                "updated_at": datetime.utcnow().isoformat(),
            }
            if review_reason:
                update_data["review_reason"] = review_reason
            
            self.client.table("tasks").update(update_data).eq(
                "id", task_id
            ).execute()
            
            return True
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to update task: {e}")
            return False


class SpecRepository:
    """
    CRUD operations for specs in Supabase.
    """
    
    def __init__(self, project_id: str):
        self.project_id = project_id
        self.client = get_supabase()
    
    def get_specs(self) -> List[Dict[str, Any]]:
        """Get all specs for the project."""
        if not self.client:
            return []
        
        try:
            result = self.client.table("specs").select("*").eq(
                "project_id", self.project_id
            ).order("created_at", desc=True).execute()
            
            return result.data or []
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to get specs: {e}")
            return []
    
    def create_spec(
        self,
        title: str,
        content: str,
        description: Optional[str] = None,
        spec_type: str = "prd",
        status: str = "draft",
    ) -> Optional[Dict[str, Any]]:
        """Create a new spec."""
        if not self.client:
            return None
        
        try:
            data = {
                "project_id": self.project_id,
                "title": title,
                "content": content,
                "description": description,
                "spec_type": spec_type,
                "status": status,
            }
            
            result = self.client.table("specs").insert(data).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            logger.error(f"[SupabaseDB] Failed to create spec: {e}")
            return None
