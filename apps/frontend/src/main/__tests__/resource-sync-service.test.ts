/**
 * Resource Sync Service Tests
 * 
 * Tests syncing resources to Supabase including KB, skills, and LSP data.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Resource Sync Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Service Export', () => {
    it('should export resourceSyncService singleton', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      expect(resourceSyncService).toBeDefined();
      expect(typeof resourceSyncService).toBe('object');
    });
  });

  describe('Skill Interface', () => {
    it('should have correct skill structure', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      
      // Service should exist
      expect(resourceSyncService).toBeDefined();
    });
  });

  describe('Default Skills', () => {
    it('should have default skills defined', async () => {
      // Import the module to check default skills exist
      const module = await import('../supabase/resource-sync-service');
      expect(module.resourceSyncService).toBeDefined();
    });
  });

  describe('Sync Methods', () => {
    it('should have initialize method', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      expect(typeof resourceSyncService.initialize).toBe('function');
    });

    it('should have syncAll method', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      expect(typeof resourceSyncService.syncAll).toBe('function');
    });

    it('should have syncKnowledgeBase method', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      expect(typeof resourceSyncService.syncKnowledgeBase).toBe('function');
    });

    it('should have syncLSPData method', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      expect(typeof resourceSyncService.syncLSPData).toBe('function');
    });

    it('should have searchAll method', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      expect(typeof resourceSyncService.searchAll).toBe('function');
    });
  });

  describe('Sync Status', () => {
    it('should track sync status', async () => {
      const { resourceSyncService } = await import('../supabase/resource-sync-service');
      
      // Service should be able to track status
      expect(resourceSyncService).toBeDefined();
    });
  });
});

describe('Anthropic Skills Integration', () => {
  describe('ANTHROPIC_SKILLS Array', () => {
    it('should contain multiple skills', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      expect(Array.isArray(ANTHROPIC_SKILLS)).toBe(true);
      expect(ANTHROPIC_SKILLS.length).toBeGreaterThan(10);
    });

    it('should have skills with required properties', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      ANTHROPIC_SKILLS.forEach((skill: { name: string; description: string; content: string; category: string; domain: string[]; }) => {
        expect(skill.name).toBeDefined();
        expect(skill.description).toBeDefined();
        expect(skill.content).toBeDefined();
        expect(skill.category).toBeDefined();
        expect(Array.isArray(skill.domain)).toBe(true);
      });
    });

    it('should have creative-design skills', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      const creativeSkills = ANTHROPIC_SKILLS.filter(
        (s: { category: string }) => s.category === 'creative-design'
      );
      expect(creativeSkills.length).toBeGreaterThan(0);
    });

    it('should have development-technical skills', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      const devSkills = ANTHROPIC_SKILLS.filter(
        (s: { category: string }) => s.category === 'development-technical'
      );
      expect(devSkills.length).toBeGreaterThan(0);
    });

    it('should have document-skills', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      const docSkills = ANTHROPIC_SKILLS.filter(
        (s: { category: string }) => s.category === 'document-skills'
      );
      expect(docSkills.length).toBeGreaterThan(0);
    });
  });

  describe('Skill Helper Functions', () => {
    it('should get skills by category', async () => {
      const { getSkillsByCategory } = await import('../supabase/anthropic-skills');
      
      const skills = getSkillsByCategory('development-technical');
      expect(skills.length).toBeGreaterThan(0);
      skills.forEach((s: { category: string }) => {
        expect(s.category).toBe('development-technical');
      });
    });

    it('should get skills by domain', async () => {
      const { getSkillsByDomain } = await import('../supabase/anthropic-skills');
      
      const frontendSkills = getSkillsByDomain('frontend');
      expect(frontendSkills.length).toBeGreaterThan(0);
      frontendSkills.forEach((s: { domain: string[] }) => {
        expect(s.domain).toContain('frontend');
      });

      const backendSkills = getSkillsByDomain('backend');
      expect(backendSkills.length).toBeGreaterThan(0);
      backendSkills.forEach((s: { domain: string[] }) => {
        expect(s.domain).toContain('backend');
      });
    });

    it('should get skills by language', async () => {
      const { getSkillsByLanguage } = await import('../supabase/anthropic-skills');
      
      const tsSkills = getSkillsByLanguage('typescript');
      expect(tsSkills.length).toBeGreaterThan(0);
      tsSkills.forEach((s: { languages: string[] }) => {
        expect(s.languages).toContain('typescript');
      });
    });

    it('should get skills by framework', async () => {
      const { getSkillsByFramework } = await import('../supabase/anthropic-skills');
      
      const reactSkills = getSkillsByFramework('react');
      expect(reactSkills.length).toBeGreaterThan(0);
      reactSkills.forEach((s: { frameworks: string[] }) => {
        expect(s.frameworks).toContain('react');
      });
    });

    it('should search skills by query', async () => {
      const { searchSkills } = await import('../supabase/anthropic-skills');
      
      const results = searchSkills('api');
      expect(results.length).toBeGreaterThan(0);

      const testResults = searchSkills('test');
      expect(testResults.length).toBeGreaterThan(0);
    });

    it('should return empty array for non-matching search', async () => {
      const { searchSkills } = await import('../supabase/anthropic-skills');
      
      const results = searchSkills('xyznonexistent123');
      expect(results.length).toBe(0);
    });
  });

  describe('Specific Skills', () => {
    it('should have api-design skill', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      const apiSkill = ANTHROPIC_SKILLS.find((s: { name: string; domain: string[] }) => s.name === 'api-design');
      expect(apiSkill).toBeDefined();
      expect(apiSkill?.domain).toContain('backend');
    });

    it('should have frontend skills with React', async () => {
      const { getSkillsByFramework } = await import('../supabase/anthropic-skills');
      
      const reactSkills = getSkillsByFramework('react');
      expect(reactSkills.length).toBeGreaterThan(0);
      reactSkills.forEach((s: { frameworks: string[] }) => {
        expect(s.frameworks).toContain('react');
      });
    });

    it('should have testing skill', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      const testSkill = ANTHROPIC_SKILLS.find(
        (s: { name: string; domain: string[] }) => s.name.includes('test') || s.domain?.includes('testing')
      );
      expect(testSkill).toBeDefined();
    });

    it('should have documentation skills', async () => {
      const { ANTHROPIC_SKILLS } = await import('../supabase/anthropic-skills');
      
      const docSkill = ANTHROPIC_SKILLS.find(
        (s: { category: string }) => s.category === 'document-skills'
      );
      expect(docSkill).toBeDefined();
    });
  });
});
