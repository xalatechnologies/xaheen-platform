/**
 * User Story Tests
 * 
 * End-to-end tests based on real user workflows.
 * Tests the complete journey from user actions to Supabase storage.
 * 
 * Run: npm test -- --grep "User Story"
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const TEST_USER = 'user-story-test';

describe('User Story Tests', () => {
  let supabase: SupabaseClient;
  let projectId: string;

  beforeAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      console.warn('Supabase not configured, skipping user story tests');
      return;
    }
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  });

  afterAll(async () => {
    if (!supabase || !projectId) return;
    
    // Cleanup all test data
    await supabase.from('agent_executions').delete().eq('project_id', projectId);
    await supabase.from('task_learnings').delete().eq('project_id', projectId);
    await supabase.from('bmad_artifacts').delete().eq('project_id', projectId);
    await supabase.from('roadmap_items').delete().eq('project_id', projectId);
    await supabase.from('ideations').delete().eq('project_id', projectId);
    await supabase.from('documents').delete().eq('project_id', projectId);
    await supabase.from('tasks').delete().eq('project_id', projectId);
    await supabase.from('specs').delete().eq('project_id', projectId);
    await supabase.from('projects').delete().eq('id', projectId);
  });

  // =========================================================================
  // USER STORY 1: New user adds their first project
  // =========================================================================

  describe('US1: New user adds first project', () => {
    it('should create project and auto-scan content', async () => {
      if (!supabase) return;

      // User adds project
      const { data: project, error } = await supabase
        .from('projects')
        .insert({
          user_id: TEST_USER,
          name: 'My First Project',
          source: 'local',
          local_path: '/Users/test/projects/my-first',
          status: 'active',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(project.name).toBe('My First Project');
      projectId = project.id;

      // Simulate auto-scan: Add documents
      await supabase.from('documents').insert({
        project_id: projectId,
        path: '/README.md',
        title: 'README',
        content: '# My First Project\n\nWelcome to my project.',
        content_type: 'markdown',
        status: 'published',
      });

      // Verify documents stored
      const { data: docs } = await supabase
        .from('documents')
        .select('*')
        .eq('project_id', projectId);

      expect(docs?.length).toBe(1);
    });
  });

  // =========================================================================
  // USER STORY 2: User creates roadmap for project
  // =========================================================================

  describe('US2: User creates project roadmap', () => {
    it('should create roadmap phases and features', async () => {
      if (!supabase || !projectId) return;

      // User creates Phase 1
      const { data: phase1 } = await supabase
        .from('roadmap_items')
        .insert({
          project_id: projectId,
          title: 'Phase 1: Foundation',
          item_type: 'phase',
          status: 'planned',
          priority: 1,
        })
        .select()
        .single();

      expect(phase1).toBeDefined();

      // User adds features to phase
      await supabase.from('roadmap_items').insert([
        {
          project_id: projectId,
          title: 'User Authentication',
          item_type: 'feature',
          parent_id: phase1.id,
          status: 'planned',
          priority: 1,
        },
        {
          project_id: projectId,
          title: 'Database Setup',
          item_type: 'feature',
          parent_id: phase1.id,
          status: 'planned',
          priority: 2,
        },
      ]);

      // Verify roadmap created
      const { data: items } = await supabase
        .from('roadmap_items')
        .select('*')
        .eq('project_id', projectId);

      expect(items?.length).toBe(3);
    });
  });

  // =========================================================================
  // USER STORY 3: User generates tasks from roadmap
  // =========================================================================

  describe('US3: User generates tasks from roadmap', () => {
    it('should create tasks linked to roadmap features', async () => {
      if (!supabase || !projectId) return;

      // Create spec first
      const { data: spec } = await supabase
        .from('specs')
        .insert({
          project_id: projectId,
          title: 'Authentication Spec',
          content: '# Auth Spec\n\n## Requirements\n- Login\n- Register',
          spec_type: 'technical',
          status: 'approved',
          version: 1,
        })
        .select()
        .single();

      // Generate tasks from spec
      await supabase.from('tasks').insert([
        {
          project_id: projectId,
          spec_id: spec.id,
          title: 'Implement login form',
          description: 'Create login form with email/password',
          status: 'pending',
          priority: 'high',
        },
        {
          project_id: projectId,
          spec_id: spec.id,
          title: 'Add password reset',
          description: 'Allow users to reset forgotten passwords',
          status: 'pending',
          priority: 'medium',
        },
      ]);

      // Verify tasks created
      const { data: tasks } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', projectId);

      expect(tasks?.length).toBe(2);
    });
  });

  // =========================================================================
  // USER STORY 4: User runs agent on task
  // =========================================================================

  describe('US4: User runs agent on task', () => {
    it('should log agent execution and update task', async () => {
      if (!supabase || !projectId) return;

      // Get a task
      const { data: tasks } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', projectId)
        .limit(1);

      const task = tasks?.[0];
      if (!task) return;

      // Start agent execution
      const { data: execution } = await supabase
        .from('agent_executions')
        .insert({
          project_id: projectId,
          task_id: task.id,
          agent_type: 'coder',
          description: 'Implementing login form',
          status: 'running',
          started_at: new Date().toISOString(),
        })
        .select()
        .single();

      expect(execution.status).toBe('running');

      // Update task to in_progress
      await supabase
        .from('tasks')
        .update({ status: 'in_progress' })
        .eq('id', task.id);

      // Agent completes
      await supabase
        .from('agent_executions')
        .update({
          status: 'success',
          completed_at: new Date().toISOString(),
          result_summary: 'Login form implemented with validation',
          tokens_used: 5000,
          cost_usd: 0.15,
        })
        .eq('id', execution.id);

      // Verify execution logged
      const { data: execResult } = await supabase
        .from('agent_executions')
        .select('*')
        .eq('id', execution.id)
        .single();

      expect(execResult.status).toBe('success');
    });
  });

  // =========================================================================
  // USER STORY 5: User adds ideation items
  // =========================================================================

  describe('US5: User captures ideas during development', () => {
    it('should store ideation items for future reference', async () => {
      if (!supabase || !projectId) return;

      // User/agent adds ideas
      await supabase.from('ideations').insert([
        {
          project_id: projectId,
          title: 'Add dark mode',
          description: 'Users have requested dark mode support',
          type: 'enhancement',
          status: 'proposed',
          source: 'user',
        },
        {
          project_id: projectId,
          title: 'Potential security issue in auth',
          description: 'Review CSRF protection',
          type: 'bug',
          status: 'proposed',
          source: 'agent',
          severity: 'high',
        },
      ]);

      // Verify ideas stored
      const { data: ideas } = await supabase
        .from('ideations')
        .select('*')
        .eq('project_id', projectId);

      expect(ideas?.length).toBe(2);
    });
  });

  // =========================================================================
  // USER STORY 6: Agent learns from task execution
  // =========================================================================

  describe('US6: Agent stores learnings from task', () => {
    it('should capture insights for future context', async () => {
      if (!supabase || !projectId) return;

      // Get a task
      const { data: tasks } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', projectId)
        .limit(1);

      const task = tasks?.[0];

      // Agent stores learning
      await supabase.from('task_learnings').insert({
        project_id: projectId,
        task_id: task?.id,
        insight_type: 'pattern',
        title: 'Auth pattern discovered',
        content: 'Use JWT with short-lived access tokens and refresh tokens',
        category: 'security',
        confidence: 0.95,
        source_agent: 'coder',
      });

      // Verify learning stored
      const { data: learnings } = await supabase
        .from('task_learnings')
        .select('*')
        .eq('project_id', projectId);

      expect(learnings?.length).toBe(1);
      expect(learnings?.[0].confidence).toBe(0.95);
    });
  });

  // =========================================================================
  // USER STORY 7: User generates BMAD artifacts
  // =========================================================================

  describe('US7: User generates BMAD documentation', () => {
    it('should create PRD/Architecture artifacts', async () => {
      if (!supabase || !projectId) return;

      // Generate PRD
      await supabase.from('bmad_artifacts').insert({
        project_id: projectId,
        artifact_type: 'prd',
        title: 'Product Requirements Document',
        content: '# PRD\n\n## Vision\n\nCreate the best auth system.',
        generated_by: 'pm',
        phase: 'analysis',
        status: 'draft',
        version: 1,
      });

      // Generate Architecture
      await supabase.from('bmad_artifacts').insert({
        project_id: projectId,
        artifact_type: 'architecture',
        title: 'System Architecture',
        content: '# Architecture\n\n## Overview\n\nMicroservices design.',
        generated_by: 'architect',
        phase: 'planning',
        status: 'draft',
        version: 1,
      });

      // Verify artifacts created
      const { data: artifacts } = await supabase
        .from('bmad_artifacts')
        .select('*')
        .eq('project_id', projectId);

      expect(artifacts?.length).toBe(2);
    });
  });

  // =========================================================================
  // USER STORY 8: User completes project phase
  // =========================================================================

  describe('US8: User completes project phase', () => {
    it('should update roadmap progress and task statuses', async () => {
      if (!supabase || !projectId) return;

      // Get all tasks
      const { data: tasks } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', projectId);

      // Mark all tasks as done
      for (const task of tasks || []) {
        await supabase
          .from('tasks')
          .update({
            status: 'done',
            completed_at: new Date().toISOString(),
          })
          .eq('id', task.id);
      }

      // Update roadmap phase
      const { data: phases } = await supabase
        .from('roadmap_items')
        .select('*')
        .eq('project_id', projectId)
        .eq('item_type', 'phase');

      if (phases?.[0]) {
        await supabase
          .from('roadmap_items')
          .update({
            status: 'completed',
            completion_percent: 100,
          })
          .eq('id', phases[0].id);
      }

      // Verify completion
      const { data: completedTasks } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', projectId)
        .eq('status', 'done');

      expect(completedTasks?.length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // USER STORY 9: Cross-platform sync (Desktop ↔ Web)
  // =========================================================================

  describe('US9: Cross-platform synchronization', () => {
    it('should see same data on both Desktop and Web', async () => {
      if (!supabase || !projectId) return;

      // Desktop creates a task
      await supabase.from('tasks').insert({
        project_id: projectId,
        title: 'Desktop-created task',
        status: 'pending',
        priority: 'low',
      });

      // Web should see it
      const { data: webView } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', projectId)
        .eq('title', 'Desktop-created task')
        .single();

      expect(webView).toBeDefined();

      // Web updates task
      await supabase
        .from('tasks')
        .update({ status: 'in_progress' })
        .eq('id', webView.id);

      // Desktop should see update
      const { data: desktopView } = await supabase
        .from('tasks')
        .select('*')
        .eq('id', webView.id)
        .single();

      expect(desktopView.status).toBe('in_progress');
    });
  });
});
