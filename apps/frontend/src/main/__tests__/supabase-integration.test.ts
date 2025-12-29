/**
 * Supabase Integration E2E Tests
 * 
 * Tests the complete flow of:
 * 1. Skills retrieval by domain
 * 2. Project context loading from KB
 * 3. Agent context building for tasks
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Test configuration - uses environment variables
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nesuqeppfkvmrytpoxso.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

describe('Supabase Integration E2E', () => {
  let supabase: SupabaseClient;

  beforeAll(() => {
    if (!SUPABASE_ANON_KEY) {
      console.warn('SUPABASE_ANON_KEY not set, skipping integration tests');
      return;
    }
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  });

  describe('Database Connection', () => {
    it('should connect to Supabase successfully', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('count')
        .limit(1);

      expect(error).toBeNull();
    });

    it('should have required tables', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const tables = ['projects', 'kb_documents', 'kb_chunks', 'kb_assets', 'skills', 'lsp_data', 'bmad_artifacts'];
      
      for (const table of tables) {
        const { error } = await supabase.from(table).select('count').limit(1);
        expect(error).toBeNull();
      }
    });
  });

  describe('Skills Retrieval', () => {
    it('should retrieve all skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, type, category, domain');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(Array.isArray(data)).toBe(true);
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve skills by domain - frontend', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, domain')
        .contains('domain', ['frontend']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
      
      // Verify all returned skills have frontend in domain
      data!.forEach(skill => {
        expect(skill.domain).toContain('frontend');
      });
    });

    it('should retrieve skills by domain - backend', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, domain')
        .contains('domain', ['backend']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
      
      data!.forEach(skill => {
        expect(skill.domain).toContain('backend');
      });
    });

    it('should retrieve skills by domain - testing', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, domain')
        .contains('domain', ['testing']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve skills by type - anthropic', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, type')
        .eq('type', 'anthropic');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
      
      data!.forEach(skill => {
        expect(skill.type).toBe('anthropic');
      });
    });

    it('should retrieve skills by type - tool', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, type')
        .eq('type', 'tool');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve skills with full content', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, description, content')
        .eq('name', 'api-design')
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.name).toBe('api-design');
      expect(data!.description).toBeDefined();
      expect(data!.content).toBeDefined();
      expect(data!.content.length).toBeGreaterThan(0);
    });
  });

  describe('Skills by Category', () => {
    it('should retrieve development-technical skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, category')
        .eq('category', 'development-technical');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve document-skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, category')
        .eq('category', 'document-skills');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve coding skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, category')
        .eq('category', 'coding');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });
  });

  describe('Skills by Language/Framework', () => {
    it('should retrieve TypeScript skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, languages')
        .contains('languages', ['typescript']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve React skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, frameworks')
        .contains('frameworks', ['react']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });

    it('should retrieve NestJS skills', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, frameworks')
        .contains('frameworks', ['nestjs']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });
  });

  describe('Project Operations', () => {
    const testProjectId = 'test-project-' + Date.now();

    it('should create a project', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('projects')
        .insert({
          external_id: testProjectId,
          name: 'Test Project',
          description: 'E2E test project',
          settings: { test: true },
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.external_id).toBe(testProjectId);
    });

    it('should retrieve the project', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('external_id', testProjectId)
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.name).toBe('Test Project');
    });

    it('should update the project', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('projects')
        .update({ description: 'Updated description' })
        .eq('external_id', testProjectId)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.description).toBe('Updated description');
    });

    it('should delete the project', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('external_id', testProjectId);

      expect(error).toBeNull();
    });
  });

  describe('KB Document Operations', () => {
    let projectId: string;
    const testProjectExtId = 'kb-test-project-' + Date.now();

    beforeAll(async () => {
      if (!SUPABASE_ANON_KEY) return;

      // Create a test project first
      const { data } = await supabase
        .from('projects')
        .insert({
          external_id: testProjectExtId,
          name: 'KB Test Project',
        })
        .select()
        .single();

      projectId = data?.id;
    });

    afterAll(async () => {
      if (!SUPABASE_ANON_KEY) return;

      // Clean up test project
      await supabase.from('projects').delete().eq('external_id', testProjectExtId);
    });

    it('should create a KB document', async () => {
      if (!SUPABASE_ANON_KEY || !projectId) return;

      const { data, error } = await supabase
        .from('kb_documents')
        .insert({
          project_id: projectId,
          category: 'prd',
          title: 'Test PRD',
          content: '# Product Requirements\n\nThis is a test PRD.',
          file_path: '/docs/prd.md',
        })
        .select()
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.title).toBe('Test PRD');
    });

    it('should retrieve KB documents by category', async () => {
      if (!SUPABASE_ANON_KEY || !projectId) return;

      const { data, error } = await supabase
        .from('kb_documents')
        .select('*')
        .eq('project_id', projectId)
        .eq('category', 'prd');

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data!.length).toBeGreaterThan(0);
    });
  });

  describe('Task-Aware Context Retrieval', () => {
    it('should get frontend skills for UI task', async () => {
      if (!SUPABASE_ANON_KEY) return;

      // Simulate task context detection
      const taskTitle = 'Fix the login form validation';
      const filePaths = ['src/components/LoginForm.tsx'];

      // Get frontend skills
      const { data, error } = await supabase
        .from('skills')
        .select('name, description, content, domain')
        .contains('domain', ['frontend']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      
      // Should include React and UI skills
      const skillNames = data!.map(s => s.name);
      expect(skillNames).toContain('react-component-development');
      expect(skillNames).toContain('ui-ux-implementation');
    });

    it('should get backend skills for API task', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, description, content, domain')
        .contains('domain', ['backend']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      
      const skillNames = data!.map(s => s.name);
      expect(skillNames).toContain('api-design');
      expect(skillNames).toContain('nestjs-development');
    });

    it('should get database skills for schema task', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, description, content, domain')
        .contains('domain', ['database']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      
      const skillNames = data!.map(s => s.name);
      expect(skillNames).toContain('database-schema');
      expect(skillNames).toContain('supabase-integration');
    });

    it('should get testing skills for test task', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, description, content, domain')
        .contains('domain', ['testing']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      
      const skillNames = data!.map(s => s.name);
      expect(skillNames).toContain('unit-testing');
      expect(skillNames).toContain('e2e-testing');
    });

    it('should get devops skills for deployment task', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const { data, error } = await supabase
        .from('skills')
        .select('name, description, content, domain')
        .contains('domain', ['devops']);

      expect(error).toBeNull();
      expect(data).toBeDefined();
      
      const skillNames = data!.map(s => s.name);
      expect(skillNames).toContain('cicd-pipeline');
      expect(skillNames).toContain('docker-containers');
    });
  });

  describe('Combined Context Building', () => {
    it('should build complete context for a frontend task', async () => {
      if (!SUPABASE_ANON_KEY) return;

      // Get skills for frontend domain
      const { data: skills } = await supabase
        .from('skills')
        .select('name, description, content')
        .contains('domain', ['frontend'])
        .limit(3);

      expect(skills).toBeDefined();
      expect(skills!.length).toBeGreaterThan(0);

      // Build context prompt
      const context = skills!.map(s => 
        `### ${s.name}\n${s.description}\n\n${s.content}`
      ).join('\n\n---\n\n');

      expect(context.length).toBeGreaterThan(100);
      expect(context).toContain('react');
    });

    it('should format skills as agent prompt section', async () => {
      if (!SUPABASE_ANON_KEY) return;

      const domain = 'backend';
      const { data: skills } = await supabase
        .from('skills')
        .select('name, description, content')
        .contains('domain', [domain])
        .limit(3);

      expect(skills).toBeDefined();

      // Format as prompt section
      const promptSection = `## Available Skills for ${domain}

${skills!.map(s => `### ${s.name}
${s.description}

Key capabilities:
${s.content.slice(0, 300)}...`).join('\n\n')}`;

      expect(promptSection).toContain('## Available Skills for backend');
      expect(promptSection).toContain('###');
    });
  });
});

describe('Anthropic Skills Module', () => {
  it('should import ANTHROPIC_SKILLS', async () => {
    const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
    
    expect(ANTHROPIC_SKILLS).toBeDefined();
    expect(Array.isArray(ANTHROPIC_SKILLS)).toBe(true);
    expect(ANTHROPIC_SKILLS.length).toBeGreaterThan(0);
  });

  it('should get skills by domain', async () => {
    const { getSkillsByDomain } = await import('../supabase/anthropic-skills');
    
    const frontendSkills = getSkillsByDomain('frontend');
    expect(frontendSkills.length).toBeGreaterThan(0);
    
    frontendSkills.forEach((skill: { domain: string[] }) => {
      expect(skill.domain).toContain('frontend');
    });
  });

  it('should get skills by category', async () => {
    const { getSkillsByCategory } = await import('../supabase/anthropic-skills');
    
    const devSkills = getSkillsByCategory('development-technical');
    expect(devSkills.length).toBeGreaterThan(0);
    
    devSkills.forEach((skill: { category: string }) => {
      expect(skill.category).toBe('development-technical');
    });
  });

  it('should get skills by language', async () => {
    const { getSkillsByLanguage } = await import('../supabase/anthropic-skills');
    
    const tsSkills = getSkillsByLanguage('typescript');
    expect(tsSkills.length).toBeGreaterThan(0);
    
    tsSkills.forEach((skill: { languages: string[] }) => {
      expect(skill.languages).toContain('typescript');
    });
  });

  it('should get skills by framework', async () => {
    const { getSkillsByFramework } = await import('../supabase/anthropic-skills');
    
    const reactSkills = getSkillsByFramework('react');
    expect(reactSkills.length).toBeGreaterThan(0);
    
    reactSkills.forEach((skill: { frameworks: string[] }) => {
      expect(skill.frameworks).toContain('react');
    });
  });

  it('should search skills', async () => {
    const { searchSkills } = await import('../supabase/anthropic-skills');
    
    const results = searchSkills('testing');
    expect(results.length).toBeGreaterThan(0);
  });
});

describe('Supabase Config Module', () => {
  it('should get config from environment', async () => {
    const { getSupabaseConfig } = await import('../supabase/config');
    
    const config = getSupabaseConfig();
    
    // Config should be available if env vars are set
    if (process.env.SUPABASE_URL) {
      expect(config).not.toBeNull();
      expect(config!.url).toBe(process.env.SUPABASE_URL);
    }
  });

  it('should check if configured', async () => {
    const { isSupabaseConfigured } = await import('../supabase/config');
    
    const configured = isSupabaseConfigured();
    expect(typeof configured).toBe('boolean');
  });

  it('should have default config values', async () => {
    const { DEFAULT_SUPABASE_CONFIG } = await import('../supabase/config');
    
    expect(DEFAULT_SUPABASE_CONFIG).toBeDefined();
    expect(DEFAULT_SUPABASE_CONFIG.embeddingModel).toBe('openai');
    expect(DEFAULT_SUPABASE_CONFIG.embeddingDimensions).toBe(1536);
    expect(DEFAULT_SUPABASE_CONFIG.tables).toBeDefined();
    expect(DEFAULT_SUPABASE_CONFIG.storageBuckets).toBeDefined();
  });
});
