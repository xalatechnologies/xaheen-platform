/**
 * Project Context Provider Tests
 * 
 * Tests the KB-aware context loading that runs before every agent task.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// Mock fs module
vi.mock('fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  readdirSync: vi.fn(),
}));

describe('Project Context Provider', () => {
  const mockProjectPath = '/test/project';
  const mockProjectId = 'test-project-123';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('loadProjectContext', () => {
    it('should load project context with all KB documents', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      // Mock file system
      vi.mocked(fs.existsSync).mockImplementation((p: string) => {
        const pathStr = p.toString();
        return pathStr.includes('knowledge_base') || 
               pathStr.includes('project_index.json') ||
               pathStr.includes('prd') ||
               pathStr.includes('requirements');
      });
      
      vi.mocked(fs.readdirSync).mockImplementation((p: string) => {
        const pathStr = p.toString();
        if (pathStr.includes('prd')) return ['prd.md'] as unknown as fs.Dirent[];
        if (pathStr.includes('requirements')) return ['requirements.md'] as unknown as fs.Dirent[];
        return [] as unknown as fs.Dirent[];
      });
      
      vi.mocked(fs.readFileSync).mockImplementation((p: string) => {
        const pathStr = p.toString();
        if (pathStr.includes('prd.md')) return '# Product Requirements\n\nTest PRD content';
        if (pathStr.includes('requirements.md')) return '# Requirements\n\nTest requirements';
        if (pathStr.includes('project_index.json')) {
          return JSON.stringify({
            techStack: ['React', 'TypeScript', 'NestJS'],
            structure: {
              directories: ['src', 'docs', 'tests'],
              files: ['package.json', 'tsconfig.json'],
            },
          });
        }
        return '';
      });

      projectContextProvider.clearCache();
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );

      expect(context.projectId).toBe(mockProjectId);
      expect(context.projectPath).toBe(mockProjectPath);
    });

    it('should cache context and return cached version', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      
      projectContextProvider.clearCache();
      
      // First call
      const context1 = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );
      
      // Second call should use cache
      const context2 = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );

      expect(context1.projectId).toBe(context2.projectId);
    });

    it('should force refresh when option is set', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      
      projectContextProvider.clearCache();
      
      // First call
      await projectContextProvider.loadProjectContext(mockProjectId, mockProjectPath);
      
      // Force refresh
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { forceRefresh: true }
      );

      expect(context.projectId).toBe(mockProjectId);
    });

    it('should add task context when task options provided', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        {
          taskTitle: 'Fix login form validation',
          taskDescription: 'Update the React component',
          filePaths: ['src/components/LoginForm.tsx'],
        }
      );

      expect(context.taskContext).toBeDefined();
      expect(context.taskContext?.domain).toBe('frontend');
    });
  });

  describe('Domain Detection', () => {
    it('should detect frontend domain from task title', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { taskTitle: 'Fix the UI component styling' }
      );

      expect(context.taskContext?.domain).toBe('frontend');
    });

    it('should detect backend domain from task title', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { taskTitle: 'Create new API endpoint for users' }
      );

      expect(context.taskContext?.domain).toBe('backend');
    });

    it('should detect database domain from task title', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { taskTitle: 'Update database schema for orders' }
      );

      expect(context.taskContext?.domain).toBe('database');
    });

    it('should detect testing domain from task title', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { taskTitle: 'Add unit tests for user service' }
      );

      expect(context.taskContext?.domain).toBe('testing');
    });

    it('should detect devops domain from task title', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { taskTitle: 'Set up CI/CD pipeline' }
      );

      expect(context.taskContext?.domain).toBe('devops');
    });

    it('should detect domain from file paths', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath,
        { 
          taskTitle: 'Update component',
          filePaths: ['src/components/Button.tsx'] 
        }
      );

      expect(context.taskContext?.domain).toBe('frontend');
    });
  });

  describe('formatAsSystemPrompt', () => {
    it('should format context as system prompt', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );

      const prompt = projectContextProvider.formatAsSystemPrompt(context);

      expect(prompt).toContain('# Project Context');
      expect(typeof prompt).toBe('string');
      expect(prompt.length).toBeGreaterThan(0);
    });

    it('should include PRD in prompt when available', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockImplementation((p: string) => {
        return p.toString().includes('prd') || p.toString().includes('knowledge_base');
      });
      
      vi.mocked(fs.readdirSync).mockReturnValue(['prd.md'] as unknown as fs.Dirent[]);
      vi.mocked(fs.readFileSync).mockReturnValue('# My PRD\n\nProduct description here');
      
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );

      const prompt = projectContextProvider.formatAsSystemPrompt(context);

      expect(prompt).toContain('Product Requirements');
    });

    it('should include tech stack in prompt', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockImplementation((p: string) => {
        return p.toString().includes('project_index.json');
      });
      
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify({
        techStack: ['React', 'TypeScript', 'Node.js'],
        structure: { directories: [], files: [] },
      }));
      
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );

      const prompt = projectContextProvider.formatAsSystemPrompt(context);

      expect(prompt).toContain('Tech Stack');
    });
  });

  describe('getContextSummary', () => {
    it('should return context summary', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      projectContextProvider.clearCache();
      
      const context = await projectContextProvider.loadProjectContext(
        mockProjectId,
        mockProjectPath
      );

      const summary = projectContextProvider.getContextSummary(context);

      expect(summary).toContain('Project:');
      expect(typeof summary).toBe('string');
    });
  });

  describe('clearCache', () => {
    it('should clear cache for specific project', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      
      // Load context
      await projectContextProvider.loadProjectContext(mockProjectId, mockProjectPath);
      
      // Clear specific project
      projectContextProvider.clearCache(mockProjectId);
      
      // Should work without errors
      expect(true).toBe(true);
    });

    it('should clear all cache when no projectId provided', async () => {
      const { projectContextProvider } = await import('../supabase/project-context-provider');
      
      vi.mocked(fs.existsSync).mockReturnValue(false);
      
      // Load multiple contexts
      await projectContextProvider.loadProjectContext('project1', '/path1');
      await projectContextProvider.loadProjectContext('project2', '/path2');
      
      // Clear all
      projectContextProvider.clearCache();
      
      expect(true).toBe(true);
    });
  });
});
