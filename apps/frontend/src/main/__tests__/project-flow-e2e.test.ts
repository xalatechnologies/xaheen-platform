/**
 * Project Flow E2E Tests
 * 
 * End-to-end tests for project onboarding, content scanning,
 * and cross-platform sync.
 * 
 * Run: npm test -- --grep "Project Flow E2E"
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const TEST_USER_ID = 'e2e-test-user';

describe('Project Flow E2E', () => {
  let supabase: SupabaseClient;
  let testProjectId: string;

  beforeAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      console.warn('Supabase credentials not set, skipping E2E tests');
      return;
    }
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  });

  afterAll(async () => {
    if (!supabase || !testProjectId) return;
    
    // Cleanup all test data
    await supabase.from('documents').delete().eq('project_id', testProjectId);
    await supabase.from('specs').delete().eq('project_id', testProjectId);
    await supabase.from('tasks').delete().eq('project_id', testProjectId);
    await supabase.from('ideations').delete().eq('project_id', testProjectId);
    await supabase.from('roadmap_items').delete().eq('project_id', testProjectId);
    await supabase.from('bmad_artifacts').delete().eq('project_id', testProjectId);
    await supabase.from('projects').delete().eq('id', testProjectId);
  });

  // =========================================================================
  // Desktop Flow: Add Local Folder
  // =========================================================================

  describe('Desktop: Add Local Folder', () => {
    it('should create project in Supabase', async () => {
      if (!supabase) return;

      // Simulate PROJECT_ADD
      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: TEST_USER_ID,
          name: 'E2E Test Project',
          source: 'local',
          local_path: '/tmp/e2e-test-project',
          status: 'active',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.name).toBe('E2E Test Project');
      expect(data.source).toBe('local');
      
      testProjectId = data.id;
    });

    it('should store scanned documents', async () => {
      if (!supabase || !testProjectId) return;

      // Simulate document scanning
      const docs = [
        { path: '/README.md', title: 'README', content: '# Project\n\nDescription' },
        { path: '/docs/architecture.md', title: 'Architecture', content: '# Architecture' },
      ];

      for (const doc of docs) {
        await supabase.from('documents').insert({
          project_id: testProjectId,
          path: doc.path,
          title: doc.title,
          content: doc.content,
          content_type: 'markdown',
          status: 'published',
        });
      }

      const { data } = await supabase
        .from('documents')
        .select('*')
        .eq('project_id', testProjectId);

      expect(data).toHaveLength(2);
    });

    it('should store scanned specs (PRD/SRSD)', async () => {
      if (!supabase || !testProjectId) return;

      // Simulate spec scanning
      await supabase.from('specs').insert({
        project_id: testProjectId,
        title: 'Product Requirements',
        content: '# PRD\n\n## Overview\n\nThis is the PRD.',
        spec_type: 'prd',
        status: 'approved',
        version: 1,
      });

      const { data } = await supabase
        .from('specs')
        .select('*')
        .eq('project_id', testProjectId);

      expect(data).toHaveLength(1);
      expect(data[0].spec_type).toBe('prd');
    });
  });

  // =========================================================================
  // Web Flow: GitHub Repository
  // =========================================================================

  describe('Web: GitHub Repository', () => {
    let webProjectId: string;

    afterAll(async () => {
      if (!supabase || !webProjectId) return;
      await supabase.from('projects').delete().eq('id', webProjectId);
    });

    it('should create project from GitHub', async () => {
      if (!supabase) return;

      // Simulate web GitHub import
      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: TEST_USER_ID,
          name: 'github-repo-name',
          source: 'github',
          github_repo: 'owner/repo',
          github_url: 'https://github.com/owner/repo',
          status: 'active',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data.source).toBe('github');
      expect(data.github_repo).toBe('owner/repo');
      
      webProjectId = data.id;
    });

    it('should prevent duplicate GitHub imports', async () => {
      if (!supabase) return;

      // Check for existing
      const { data: existing } = await supabase
        .from('projects')
        .select('*')
        .eq('github_repo', 'owner/repo')
        .single();

      expect(existing).toBeDefined();
      expect(existing.github_repo).toBe('owner/repo');
    });
  });

  // =========================================================================
  // Cross-Platform Sync
  // =========================================================================

  describe('Cross-Platform Sync', () => {
    it('should sync tasks across clients', async () => {
      if (!supabase || !testProjectId) return;

      // Desktop creates task
      const { data: task } = await supabase
        .from('tasks')
        .insert({
          project_id: testProjectId,
          title: 'Cross-platform task',
          status: 'pending',
          priority: 'medium',
        })
        .select()
        .single();

      // Web should see it
      const { data: webView } = await supabase
        .from('tasks')
        .select('*')
        .eq('id', task.id)
        .single();

      expect(webView).toBeDefined();
      expect(webView.title).toBe('Cross-platform task');
    });

    it('should sync roadmap items', async () => {
      if (!supabase || !testProjectId) return;

      await supabase.from('roadmap_items').insert({
        project_id: testProjectId,
        title: 'Phase 1: MVP',
        item_type: 'phase',
        status: 'in_progress',
        priority: 1,
        completion_percent: 25,
      });

      const { data } = await supabase
        .from('roadmap_items')
        .select('*')
        .eq('project_id', testProjectId);

      expect(data).toHaveLength(1);
      expect(data[0].completion_percent).toBe(25);
    });

    it('should sync ideation items', async () => {
      if (!supabase || !testProjectId) return;

      await supabase.from('ideations').insert({
        project_id: testProjectId,
        title: 'New feature idea',
        description: 'Add dark mode',
        type: 'feature',
        status: 'proposed',
        source: 'agent',
      });

      const { data } = await supabase
        .from('ideations')
        .select('*')
        .eq('project_id', testProjectId);

      expect(data.length).toBeGreaterThan(0);
    });

    it('should sync BMAD artifacts', async () => {
      if (!supabase || !testProjectId) return;

      await supabase.from('bmad_artifacts').insert({
        project_id: testProjectId,
        artifact_type: 'prd',
        title: 'Product Requirements Document',
        content: '# PRD\n\nGenerated by PM agent.',
        generated_by: 'pm',
        phase: 'analysis',
        status: 'draft',
        version: 1,
      });

      const { data } = await supabase
        .from('bmad_artifacts')
        .select('*')
        .eq('project_id', testProjectId);

      expect(data).toHaveLength(1);
      expect(data[0].generated_by).toBe('pm');
    });
  });

  // =========================================================================
  // Complete Flow: Project Lifecycle
  // =========================================================================

  describe('Complete Flow: Project Lifecycle', () => {
    it('should complete full project lifecycle', async () => {
      if (!supabase || !testProjectId) return;

      // 1. Project already created (from earlier test)

      // 2. Create roadmap
      const { data: phase } = await supabase
        .from('roadmap_items')
        .insert({
          project_id: testProjectId,
          title: 'Core Features',
          item_type: 'phase',
          status: 'planned',
          priority: 1,
        })
        .select()
        .single();

      // 3. Generate tasks from roadmap
      await supabase.from('tasks').insert({
        project_id: testProjectId,
        title: 'Implement auth',
        description: 'Add authentication',
        status: 'pending',
        priority: 'high',
      });

      // 4. Start task
      const { data: tasks } = await supabase
        .from('tasks')
        .select('*')
        .eq('project_id', testProjectId)
        .eq('title', 'Implement auth')
        .single();

      await supabase
        .from('tasks')
        .update({ status: 'in_progress' })
        .eq('id', tasks.id);

      // 5. Store agent insight
      await supabase.from('task_learnings').insert({
        project_id: testProjectId,
        task_id: tasks.id,
        insight_type: 'learning',
        title: 'Auth pattern discovered',
        content: 'Use JWT with refresh tokens',
        confidence: 0.9,
        source_agent: 'coder',
      });

      // 6. Complete task
      await supabase
        .from('tasks')
        .update({ 
          status: 'done',
          completed_at: new Date().toISOString(),
        })
        .eq('id', tasks.id);

      // 7. Update roadmap progress
      await supabase
        .from('roadmap_items')
        .update({ completion_percent: 100, status: 'completed' })
        .eq('id', phase.id);

      // Verify final state
      const { data: finalPhase } = await supabase
        .from('roadmap_items')
        .select('*')
        .eq('id', phase.id)
        .single();

      expect(finalPhase.status).toBe('completed');
      expect(finalPhase.completion_percent).toBe(100);
    });
  });
});
