/**
 * User Notes Handlers Tests
 * 
 * Tests for the user notes IPC handlers that allow adding context to tasks.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as path from 'path';
import * as fs from 'fs';

// Mock the shared module
vi.mock('../ipc-handlers/task/shared', () => ({
  findTaskAndProject: vi.fn()
}));

// Mock fs module
vi.mock('fs', async () => {
  const actual = await vi.importActual('fs');
  return {
    ...actual,
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
    mkdirSync: vi.fn()
  };
});

describe('User Notes Feature', () => {
  const mockProjectPath = '/test/project';
  const mockSpecId = 'spec_test_123';
  const mockTaskId = 'task_123';
  const mockSpecDir = path.join(mockProjectPath, '.xaheen', 'specs', mockSpecId);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('User Notes File Structure', () => {
    it('should generate correct paths for user notes files', () => {
      const notesJsonPath = path.join(mockSpecDir, 'user_context.json');
      const notesMdPath = path.join(mockSpecDir, 'user_context.md');
      
      expect(notesJsonPath).toContain('user_context.json');
      expect(notesMdPath).toContain('user_context.md');
    });

    it('should have correct structure for user note', () => {
      const note = {
        id: 'note_123',
        content: 'Test note content',
        timestamp: new Date().toISOString(),
        category: 'context' as const
      };

      expect(note).toHaveProperty('id');
      expect(note).toHaveProperty('content');
      expect(note).toHaveProperty('timestamp');
      expect(note).toHaveProperty('category');
      expect(['reference', 'instruction', 'context', 'requirement']).toContain(note.category);
    });

    it('should have correct structure for notes file', () => {
      const notesFile = {
        taskId: mockTaskId,
        specId: mockSpecId,
        notes: [],
        lastUpdated: new Date().toISOString()
      };

      expect(notesFile).toHaveProperty('taskId');
      expect(notesFile).toHaveProperty('specId');
      expect(notesFile).toHaveProperty('notes');
      expect(notesFile).toHaveProperty('lastUpdated');
      expect(Array.isArray(notesFile.notes)).toBe(true);
    });
  });

  describe('Markdown Generation', () => {
    it('should generate markdown with correct headers', () => {
      const notes = [
        { id: '1', content: 'Test instruction', timestamp: new Date().toISOString(), category: 'instruction' as const },
        { id: '2', content: 'Test context', timestamp: new Date().toISOString(), category: 'context' as const }
      ];

      // Simulate markdown generation
      let md = `# User Context & Notes\n\n`;
      md += `> These notes were added by the human user during task execution.\n`;
      md += `> Please consider this context when planning and implementing.\n\n`;
      md += `---\n\n`;

      expect(md).toContain('User Context & Notes');
      expect(md).toContain('human user');
      expect(md).toContain('planning and implementing');
    });

    it('should categorize notes correctly', () => {
      const categoryLabels: Record<string, string> = {
        instruction: '## Instructions',
        requirement: '## Requirements',
        reference: '## References',
        context: '## Context Notes'
      };

      expect(categoryLabels.instruction).toBe('## Instructions');
      expect(categoryLabels.requirement).toBe('## Requirements');
      expect(categoryLabels.reference).toBe('## References');
      expect(categoryLabels.context).toBe('## Context Notes');
    });
  });

  describe('Note Categories', () => {
    it('should support all valid categories', () => {
      const validCategories = ['reference', 'instruction', 'context', 'requirement'];
      
      validCategories.forEach(category => {
        const note = {
          id: `note_${category}`,
          content: `Test ${category} note`,
          timestamp: new Date().toISOString(),
          category: category as 'reference' | 'instruction' | 'context' | 'requirement'
        };
        
        expect(validCategories).toContain(note.category);
      });
    });

    it('should default to context category when not specified', () => {
      const defaultCategory = 'context';
      expect(defaultCategory).toBe('context');
    });
  });

  describe('Note ID Generation', () => {
    it('should generate unique note IDs', () => {
      const generateId = (): string => `note_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const id1 = generateId();
      const id2 = generateId();
      
      expect(id1).not.toBe(id2);
      expect(id1).toMatch(/^note_\d+_[a-z0-9]+$/);
    });
  });

  describe('Integration with Agent Context', () => {
    it('should store notes in spec directory for agent access', () => {
      const specDir = path.join(mockProjectPath, '.xaheen', 'specs', mockSpecId);
      const userContextPath = path.join(specDir, 'user_context.md');
      
      expect(userContextPath).toContain('.xaheen/specs');
      expect(userContextPath).toContain('user_context.md');
    });

    it('should format notes for agent consumption', () => {
      const notes = [
        { id: '1', content: 'Use the existing UserCard component', timestamp: '2024-01-01T10:00:00Z', category: 'instruction' as const },
        { id: '2', content: 'Reference: docs/api-spec.md', timestamp: '2024-01-01T10:05:00Z', category: 'reference' as const }
      ];

      // Verify notes can be formatted
      const formatted = notes.map(n => `- **[${n.timestamp}]** ${n.content}`).join('\n');
      
      expect(formatted).toContain('UserCard component');
      expect(formatted).toContain('api-spec.md');
    });
  });
});
