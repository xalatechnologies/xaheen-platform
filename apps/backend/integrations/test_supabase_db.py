"""
Backend Supabase Integration Tests

Tests the Backend responsibilities:
- Agent execution logging to Supabase
- Task repository operations
- Spec repository operations

Run: pytest integrations/test_supabase_db.py -v
"""

import os
import pytest
from datetime import datetime
from typing import Generator

# Skip all tests if supabase not installed
pytest.importorskip("supabase")


@pytest.fixture
def supabase_config():
    """Get Supabase config from environment."""
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY")
    
    if not url or not key:
        pytest.skip("SUPABASE_URL and SUPABASE_SERVICE_KEY not set")
    
    return {"url": url, "key": key}


@pytest.fixture
def supabase_client(supabase_config):
    """Create Supabase client for tests."""
    from supabase import create_client
    return create_client(supabase_config["url"], supabase_config["key"])


@pytest.fixture
def test_project(supabase_client) -> Generator[str, None, None]:
    """Create test project and cleanup after."""
    project_data = {
        "user_id": "test-backend-user",
        "name": "Backend Integration Test",
        "source": "local",
        "local_path": "/tmp/backend-test",
        "status": "active",
    }
    
    result = supabase_client.table("projects").insert(project_data).execute()
    project_id = result.data[0]["id"]
    
    yield project_id
    
    # Cleanup
    supabase_client.table("agent_executions").delete().eq("project_id", project_id).execute()
    supabase_client.table("tasks").delete().eq("project_id", project_id).execute()
    supabase_client.table("specs").delete().eq("project_id", project_id).execute()
    supabase_client.table("projects").delete().eq("id", project_id).execute()


class TestAgentExecutionLogger:
    """Tests for AgentExecutionLogger."""
    
    def test_start_execution(self, supabase_client, test_project):
        """Test logging execution start."""
        from integrations.supabase_db import AgentExecutionLogger
        
        logger = AgentExecutionLogger(test_project)
        execution_id = logger.start_execution(
            agent_type="planner",
            description="Test execution",
            model="claude-3-sonnet",
        )
        
        assert execution_id is not None
        
        result = supabase_client.table("agent_executions").select("*").eq(
            "id", execution_id
        ).execute()
        
        assert len(result.data) == 1
        assert result.data[0]["status"] == "running"
    
    def test_complete_execution(self, supabase_client, test_project):
        """Test logging execution completion."""
        from integrations.supabase_db import AgentExecutionLogger
        
        logger = AgentExecutionLogger(test_project)
        execution_id = logger.start_execution(agent_type="qa")
        
        success = logger.complete_execution(
            execution_id,
            status="success",
            result_summary="All tests passed",
            tokens_used=3500,
        )
        
        assert success is True


class TestTaskRepository:
    """Tests for TaskRepository."""
    
    def test_create_and_get_tasks(self, supabase_client, test_project):
        """Test creating and getting tasks."""
        from integrations.supabase_db import TaskRepository
        
        repo = TaskRepository(test_project)
        task = repo.create_task(
            spec_id="spec-001",
            title="New Task",
            description="Created from backend",
        )
        
        assert task is not None
        
        tasks = repo.get_tasks()
        assert len(tasks) >= 1


class TestDataFlowIntegration:
    """Tests for complete data flow scenarios."""
    
    def test_full_task_lifecycle(self, supabase_client, test_project):
        """Test complete task lifecycle from backend perspective."""
        from integrations.supabase_db import AgentExecutionLogger, TaskRepository
        
        task_repo = TaskRepository(test_project)
        exec_logger = AgentExecutionLogger(test_project)
        
        # Create task
        task = task_repo.create_task(
            spec_id="lifecycle-spec",
            title="Full Lifecycle Task",
        )
        task_id = task["id"]
        
        # Start execution
        execution_id = exec_logger.start_execution(
            agent_type="planner",
            task_id=task_id,
        )
        
        # Update task status
        task_repo.update_task_status(task_id, "in_progress")
        
        # Complete execution
        exec_logger.complete_execution(execution_id, status="success")
        
        # Mark task done
        task_repo.update_task_status(task_id, "done")
        
        # Verify
        task_result = supabase_client.table("tasks").select("status").eq("id", task_id).execute()
        assert task_result.data[0]["status"] == "done"
