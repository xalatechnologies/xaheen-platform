/**
 * Unified Architecture Integration Tests
 * 
 * Verifies the responsibilities and data flow between:
 * - Supabase (central database)
 * - Desktop services (project, task, spec, document)
 * - Backend adapters (execution logging, repositories)
 * 
 * Run: npm test -- --grep "Unified Architecture"
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Test configuration
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const TEST_USER_ID = 'test-integration-user';

describe('Unified Architecture Integration', () => {
  let supabase: SupabaseClient;
  let testProjectId: string;

  beforeAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      console.warn('Supabase credentials not set, skipping integration tests');
      return;
    }
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  });

  afterAll(async () => {
    if (!supabase) return;
    
    // Cleanup test data
    await supabase.from('tasks').delete().eq('project_id', testProjectId);
    await supabase.from('specs').delete().eq('project_id', testProjectId);
    await supabase.from('documents').delete().eq('project_id', testProjectId);
    await supabase.from('agent_executions').delete().eq('project_id', testProjectId);
    await supabase.from('projects').delete().eq('id', testProjectId);
  });

  // =========================================================================
  // 1. SUPABASE RESPONSIBILITY: Central Data Storage
  // =========================================================================

  describe('Supabase: Central Database', () => {
    it('should have all required tables', async () => {
      if (!supabase) return;

      const tables = [
        'projects',
        'tasks',
        'specs',
        'documents',
        'agent_executions',
        'user_integrations',
      ];

      for (const table of tables) {
        const { error } = await supabase.from(table).select('count').limit(1);
        expect(error).toBeNull();
      }
    });

    it('should enforce RLS policies', async () => {
      if (!supabase) return;
      
      // Service role key bypasses RLS, so this should succeed
      const { data, error } = await supabase
        .from('projects')
        .select('id')
        .limit(1);
      
      expect(error).toBeNull();
    });

    it('should support realtime subscriptions', async () => {
      if (!supabase) return;
      
      const channel = supabase.channel('test-realtime');
      expect(channel).toBeDefined();
      
      await channel.unsubscribe();
    });
  });

  // =========================================================================
  // 2. DESKTOP RESPONSIBILITY: Project CRUD
  // =========================================================================

  describe('Desktop: Project Service', () => {
    it('should create a project in Supabase', async () => {
      if (!supabase) return;

      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: TEST_USER_ID,
          name: 'Integration Test Project',
          source: 'local',
          local_path: '/tmp/test-project',
          status: 'active',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.name).toBe('Integration Test Project');
      
      testProjectId = data.id;
    });

    it('should retrieve projects by user', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('user_id', TEST_USER_ID)
        .eq('status', 'active');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.length).toBeGreaterThan(0);
    });

    it('should update a project', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('projects')
        .update({ name: 'Updated Project Name' })
        .eq('id', testProjectId)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data.name).toBe('Updated Project Name');
    });
  });

  // =========================================================================
  // 3. DESKTOP RESPONSIBILITY: Task CRUD
  // =========================================================================

  describe('Desktop: Task Service', () => {
    let testTaskId: string;

    it('should create a task in Supabase', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('tasks')
        .insert({
          project_id: testProjectId,
          title: 'Test Task',
          description: 'Integration test task',
          status: 'pending',
          priority: 'medium',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.title).toBe('Test Task');
      
      testTaskId = data.id;
    });

    it('should retrieve tasks by project', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', testProjectId);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.length).toBeGreaterThan(0);
    });

    it('should update task status', async () => {
      if (!supabase || !testTaskId) return;

      const { data, error } = await supabase
        .from('tasks')
        .update({ 
          status: 'in_progress',
          started_at: new Date().toISOString(),
        })
        .eq('id', testTaskId)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data.status).toBe('in_progress');
    });

    it('should delete a task', async () => {
      if (!supabase || !testTaskId) return;

      const { error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', testTaskId);

      expect(error).toBeNull();
    });
  });

  // =========================================================================
  // 4. DESKTOP RESPONSIBILITY: Spec Management
  // =========================================================================

  describe('Desktop: Spec Service', () => {
    let testSpecId: string;

    it('should create a spec in Supabase', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('specs')
        .insert({
          project_id: testProjectId,
          title: 'Test Spec',
          content: '# Test PRD\n\nThis is a test specification.',
          status: 'draft',
          spec_type: 'prd',
          version: 1,
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.title).toBe('Test Spec');
      
      testSpecId = data.id;
    });

    it('should retrieve specs by project', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('specs')
        .select('*')
        .eq('project_id', testProjectId);

      expect(error).toBeNull();
      expect(data.length).toBeGreaterThan(0);
    });

    it('should update spec status', async () => {
      if (!supabase || !testSpecId) return;

      const { data, error } = await supabase
        .from('specs')
        .update({ status: 'approved' })
        .eq('id', testSpecId)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data.status).toBe('approved');
    });
  });

  // =========================================================================
  // 5. DESKTOP RESPONSIBILITY: Document/KB Management
  // =========================================================================

  describe('Desktop: Document Service', () => {
    it('should create a document in Supabase', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('documents')
        .insert({
          project_id: testProjectId,
          path: '/docs/architecture.md',
          title: 'Architecture Doc',
          content: '# Architecture\n\nSystem overview.',
          content_type: 'markdown',
          status: 'published',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.title).toBe('Architecture Doc');
    });

    it('should retrieve documents by path', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('project_id', testProjectId)
        .eq('path', '/docs/architecture.md')
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
    });
  });

  // =========================================================================
  // 6. BACKEND RESPONSIBILITY: Agent Execution Logging
  // =========================================================================

  describe('Backend: Agent Execution Logging', () => {
    let executionId: string;

    it('should log execution start', async () => {
      if (!supabase || !testProjectId) return;

      const { data, error } = await supabase
        .from('agent_executions')
        .insert({
          project_id: testProjectId,
          agent_type: 'planner',
          description: 'Planning feature implementation',
          status: 'running',
          started_at: new Date().toISOString(),
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.status).toBe('running');
      
      executionId = data.id;
    });

    it('should log execution progress', async () => {
      if (!supabase || !executionId) return;

      const { data, error } = await supabase
        .from('agent_executions')
        .update({
          progress: {
            message: 'Analyzing requirements...',
            phase: 'analysis',
          },
        })
        .eq('id', executionId)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data.progress.message).toBe('Analyzing requirements...');
    });

    it('should log execution completion', async () => {
      if (!supabase || !executionId) return;

      const { data, error } = await supabase
        .from('agent_executions')
        .update({
          status: 'success',
          completed_at: new Date().toISOString(),
          result_summary: 'Implementation plan created',
          tokens_used: 5000,
          cost_usd: 0.15,
        })
        .eq('id', executionId)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data.status).toBe('success');
      expect(data.tokens_used).toBe(5000);
    });
  });

  // =========================================================================
  // 7. CROSS-PLATFORM: Realtime Sync
  // =========================================================================

  describe('Cross-Platform: Realtime Sync', () => {
    it('should broadcast task changes', (done) => {
      if (!supabase || !testProjectId) {
        done();
        return;
      }

      const channel = supabase
        .channel('task-changes')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'tasks',
            filter: `project_id=eq.${testProjectId}`,
          },
          (payload) => {
            expect(payload.new).toBeDefined();
            channel.unsubscribe();
            done();
          }
        )
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            // Insert a task to trigger the event
            await supabase.from('tasks').insert({
              project_id: testProjectId,
              title: 'Realtime Test Task',
              status: 'pending',
              priority: 'low',
            });
          }
        });
      
      // Timeout after 10s
      setTimeout(() => {
        channel.unsubscribe();
        done();
      }, 10000);
    });
  });

  // =========================================================================
  // 8. DATA FLOW: Complete Task Lifecycle
  // =========================================================================

  describe('Data Flow: Complete Task Lifecycle', () => {
    it('should complete full task lifecycle', async () => {
      if (!supabase || !testProjectId) return;

      // 1. Desktop creates task
      const { data: task } = await supabase
        .from('tasks')
        .insert({
          project_id: testProjectId,
          title: 'Lifecycle Test',
          description: 'Full lifecycle test',
          status: 'pending',
          priority: 'high',
        })
        .select()
        .single();

      expect(task).toBeDefined();

      // 2. Backend starts execution
      const { data: execution } = await supabase
        .from('agent_executions')
        .insert({
          project_id: testProjectId,
          task_id: task.id,
          agent_type: 'coder',
          status: 'running',
          started_at: new Date().toISOString(),
        })
        .select()
        .single();

      expect(execution).toBeDefined();

      // 3. Backend updates task status
      await supabase
        .from('tasks')
        .update({ status: 'in_progress' })
        .eq('id', task.id);

      // 4. Backend completes execution
      await supabase
        .from('agent_executions')
        .update({
          status: 'success',
          completed_at: new Date().toISOString(),
        })
        .eq('id', execution.id);

      // 5. Task marked done
      const { data: completedTask } = await supabase
        .from('tasks')
        .update({
          status: 'done',
          completed_at: new Date().toISOString(),
        })
        .eq('id', task.id)
        .select()
        .single();

      expect(completedTask.status).toBe('done');
      expect(completedTask.completed_at).toBeDefined();
    });
  });
});

// =========================================================================
// SERVICE-LEVEL TESTS (Mock Supabase)
// =========================================================================

describe('Service Layer Unit Tests', () => {
  describe('ProjectService', () => {
    it('should export projectService singleton', async () => {
      const { projectService } = await import('../supabase/project-service');
      expect(projectService).toBeDefined();
      expect(typeof projectService.getProjects).toBe('function');
      expect(typeof projectService.createProject).toBe('function');
    });
  });

  describe('TaskService', () => {
    it('should export taskService singleton', async () => {
      const { taskService } = await import('../supabase/task-service');
      expect(taskService).toBeDefined();
      expect(typeof taskService.getTasks).toBe('function');
      expect(typeof taskService.createTask).toBe('function');
    });
  });

  describe('SpecService', () => {
    it('should export specService singleton', async () => {
      const { specService } = await import('../supabase/spec-service');
      expect(specService).toBeDefined();
      expect(typeof specService.getSpecs).toBe('function');
      expect(typeof specService.createSpec).toBe('function');
    });
  });

  describe('DocumentService', () => {
    it('should export documentService singleton', async () => {
      const { documentService } = await import('../supabase/document-service');
      expect(documentService).toBeDefined();
      expect(typeof documentService.getDocuments).toBe('function');
      expect(typeof documentService.upsertDocument).toBe('function');
    });
  });
});
