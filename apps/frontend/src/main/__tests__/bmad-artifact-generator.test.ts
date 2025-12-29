/**
 * BMAD Artifact Generator Tests
 * 
 * Tests for the AI-powered artifact generation with KB integration.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import * as path from 'path';
import * as fs from 'fs';

// Import the artifact generator functions
import {
  loadKnowledgeBase,
  buildContextPrompt,
  generateClarificationQuestions,
  buildGenerationPrompt,
  getAgentConfig,
  type KnowledgeBaseContent,
  type ArtifactGenerationContext
} from '../bmad/artifact-generator';

const PROJECT_PATH = path.resolve(__dirname, '../../../../..');

describe('BMAD Artifact Generator', () => {
  describe('loadKnowledgeBase', () => {
    it('should load KB content from project', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      expect(kb).toBeDefined();
      expect(kb.readme).toBeDefined();
      expect(typeof kb.readme).toBe('string');
    });

    it('should load README.md content', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      expect(kb.readme).toContain('XAHEEN');
      expect(kb.readme.length).toBeGreaterThan(100);
    });

    it('should load PRD documents', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      // PRD folder exists with at least template
      expect(Array.isArray(kb.prd)).toBe(true);
    });

    it('should load project index if exists', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      // May or may not exist
      if (kb.projectIndex) {
        expect(kb.projectIndex).toHaveProperty('name');
      }
    });

    it('should load requirements documents', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      expect(Array.isArray(kb.requirements)).toBe(true);
    });

    it('should load UI/UX documents', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      expect(Array.isArray(kb.uiux)).toBe(true);
    });

    it('should load decisions documents', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      
      expect(Array.isArray(kb.decisions)).toBe(true);
    });
  });

  describe('buildContextPrompt', () => {
    it('should build context prompt from KB', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const prompt = buildContextPrompt(kb);
      
      expect(prompt).toBeDefined();
      expect(typeof prompt).toBe('string');
      expect(prompt.length).toBeGreaterThan(100);
    });

    it('should include README in context', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const prompt = buildContextPrompt(kb);
      
      expect(prompt).toContain('README');
    });

    it('should include project overview if available', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const prompt = buildContextPrompt(kb);
      
      // Should have some structure
      expect(prompt).toContain('##');
    });
  });

  describe('getAgentConfig', () => {
    it('should return config for PRD artifact', () => {
      const config = getAgentConfig('prd');
      
      expect(config).toBeDefined();
      expect(config?.role).toBe('Product Manager');
      expect(config?.systemPrompt).toBeDefined();
      expect(config?.artifactTemplate).toBeDefined();
    });

    it('should return config for architecture artifact', () => {
      const config = getAgentConfig('architecture');
      
      expect(config).toBeDefined();
      expect(config?.role).toBe('Software Architect');
    });

    it('should return config for tech_spec artifact', () => {
      const config = getAgentConfig('tech_spec');
      
      expect(config).toBeDefined();
      expect(config?.role).toBe('Technical Lead');
    });

    it('should return config for security artifact', () => {
      const config = getAgentConfig('security');
      
      expect(config).toBeDefined();
      expect(config?.role).toBe('Security Architect');
    });

    it('should return config for testing artifact', () => {
      const config = getAgentConfig('testing');
      
      expect(config).toBeDefined();
      expect(config?.role).toBe('QA Architect');
    });

    it('should return config for ux_spec artifact', () => {
      const config = getAgentConfig('ux_spec');
      
      expect(config).toBeDefined();
      expect(config?.role).toBe('UX Designer');
    });

    it('should return null for unknown artifact type', () => {
      const config = getAgentConfig('unknown_type');
      
      expect(config).toBeNull();
    });
  });

  describe('generateClarificationQuestions', () => {
    it('should generate questions for PRD', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const questions = generateClarificationQuestions('prd', kb);
      
      expect(Array.isArray(questions)).toBe(true);
      expect(questions.length).toBeGreaterThan(0);
      expect(questions.length).toBeLessThanOrEqual(6);
    });

    it('should generate questions for architecture', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const questions = generateClarificationQuestions('architecture', kb);
      
      expect(Array.isArray(questions)).toBe(true);
      expect(questions.length).toBeGreaterThan(0);
    });

    it('should add context-specific questions when KB is empty', () => {
      const emptyKb: KnowledgeBaseContent = {
        prd: [],
        requirements: [],
        data: [],
        uiux: [],
        decisions: [],
        readme: '',
        projectIndex: null
      };
      
      const questions = generateClarificationQuestions('prd', emptyKb);
      
      expect(questions.length).toBeGreaterThan(0);
      // Should ask about PRD since it's missing
      const hasPrdQuestion = questions.some(q => 
        q.toLowerCase().includes('prd') || q.toLowerCase().includes('product')
      );
      expect(hasPrdQuestion).toBe(true);
    });
  });

  describe('buildGenerationPrompt', () => {
    it('should build full generation prompt', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const context: ArtifactGenerationContext = {
        projectPath: PROJECT_PATH,
        projectId: 'test-project',
        artifactType: 'prd'
      };
      
      const prompt = buildGenerationPrompt(context, kb);
      
      expect(prompt).toBeDefined();
      expect(typeof prompt).toBe('string');
      expect(prompt).toContain('Product Manager');
      expect(prompt).toContain('Project Context');
    });

    it('should include clarifications when provided', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const context: ArtifactGenerationContext = {
        projectPath: PROJECT_PATH,
        projectId: 'test-project',
        artifactType: 'prd',
        clarifications: [
          { question: 'Who are the users?', answer: 'Developers', category: 'users' },
          { question: 'What is the scope?', answer: 'MVP features', category: 'scope' }
        ]
      };
      
      const prompt = buildGenerationPrompt(context, kb);
      
      expect(prompt).toContain('Clarifications from User');
      expect(prompt).toContain('Developers');
      expect(prompt).toContain('MVP features');
    });

    it('should include template for artifact type', () => {
      const kb = loadKnowledgeBase(PROJECT_PATH);
      const context: ArtifactGenerationContext = {
        projectPath: PROJECT_PATH,
        projectId: 'test-project',
        artifactType: 'architecture'
      };
      
      const prompt = buildGenerationPrompt(context, kb);
      
      expect(prompt).toContain('Template');
      expect(prompt).toContain('Architecture');
    });
  });
});
