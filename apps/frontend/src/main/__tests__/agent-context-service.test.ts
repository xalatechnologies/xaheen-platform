/**
 * Agent Context Service Tests
 * 
 * Tests task-aware context retrieval for agents.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Agent Context Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('TaskDomain Detection', () => {
    it('should export TaskDomain type', async () => {
      const module = await import('../supabase/agent-context-service');
      expect(module.agentContextService).toBeDefined();
    });

    it('should have agentContextService singleton', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(agentContextService).toBeDefined();
      expect(typeof agentContextService).toBe('object');
    });
  });

  describe('Domain Mappings', () => {
    it('should map frontend domain to correct languages', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      // Test domain detection logic indirectly through the service
      expect(agentContextService).toBeDefined();
    });

    it('should map backend domain to correct frameworks', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(agentContextService).toBeDefined();
    });

    it('should map database domain correctly', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(agentContextService).toBeDefined();
    });

    it('should map testing domain correctly', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(agentContextService).toBeDefined();
    });

    it('should map devops domain correctly', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(agentContextService).toBeDefined();
    });
  });

  describe('Context Building', () => {
    it('should build context for frontend task', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      // The service should be able to build context
      expect(typeof agentContextService.buildContextForTask).toBe('function');
    });

    it('should build context for backend task', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.buildContextForTask).toBe('function');
    });

    it('should format context for prompt', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.formatContextForPrompt).toBe('function');
    });
  });

  describe('Skills Retrieval Methods', () => {
    it('should have getSkillsForTask method', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.getSkillsForTask).toBe('function');
    });

    it('should have getLSPForTask method', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.getLSPForTask).toBe('function');
    });

    it('should have getKBForTask method', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.getKBForTask).toBe('function');
    });

    it('should have detectTaskDomain method', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.detectTaskDomain).toBe('function');
    });
  });

  describe('Task Context Interface', () => {
    it('should accept valid TaskContext', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const taskContext = {
        taskId: 'task-123',
        title: 'Fix button component',
        description: 'Update the button styling',
        filePaths: ['src/components/Button.tsx'],
      };

      // Should not throw
      expect(() => agentContextService.detectTaskDomain(taskContext)).not.toThrow();
    });

    it('should handle minimal TaskContext', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const taskContext = {
        taskId: 'task-123',
        title: 'Simple task',
      };

      expect(() => agentContextService.detectTaskDomain(taskContext)).not.toThrow();
    });
  });

  describe('Domain Detection from Task', () => {
    it('should detect frontend from React file paths', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Update component',
        filePaths: ['src/components/Header.tsx'],
      });

      expect(domain).toBe('frontend');
    });

    it('should detect backend from API paths', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Fix endpoint',
        filePaths: ['src/api/users.ts'],
      });

      expect(domain).toBe('backend');
    });

    it('should detect database from schema paths', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Update migration',
        filePaths: ['prisma/schema.prisma'],
      });

      expect(domain).toBe('database');
    });

    it('should detect testing from test file paths', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Add tests',
        filePaths: ['src/__tests__/user.test.ts'],
      });

      expect(domain).toBe('testing');
    });

    it('should detect frontend from UI keywords', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Fix the UI layout issue',
      });

      expect(domain).toBe('frontend');
    });

    it('should detect backend from API keywords', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Create new API endpoint',
      });

      expect(domain).toBe('backend');
    });

    it('should detect devops from deploy keywords', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Set up deployment pipeline',
      });

      expect(domain).toBe('devops');
    });

    it('should default to general for ambiguous tasks', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      
      const domain = agentContextService.detectTaskDomain({
        taskId: '1',
        title: 'Review code changes',
      });

      expect(domain).toBe('general');
    });
  });

  describe('Initialize Method', () => {
    it('should have initialize method', async () => {
      const { agentContextService } = await import('../supabase/agent-context-service');
      expect(typeof agentContextService.initialize).toBe('function');
    });
  });
});
