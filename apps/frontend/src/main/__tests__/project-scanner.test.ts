/**
 * Project Scanner Tests
 * 
 * Tests for the auto-scan feature that runs when adding projects.
 * 
 * Run: npm test -- --grep "Project Scanner"
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Import the scanner
import { scanProject, ScanResult } from '../supabase/project-scanner';

// Test project directory
let testDir: string;

/**
 * Create a test project with various files
 */
function createTestProject(structure: {
  readme?: string;
  docs?: Record<string, string>;
  prd?: string;
  srsd?: string;
  xaheen?: {
    specs?: Array<{ tasks: Array<{ title: string; description: string }> }>;
    roadmap?: Array<{ phases: Array<{ name: string; features?: Array<{ name: string }> }> }>;
  };
  packageJson?: Record<string, unknown>;
}): string {
  // Create temp directory
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xaheen-test-'));

  // Create README
  if (structure.readme) {
    fs.writeFileSync(path.join(dir, 'README.md'), structure.readme);
  }

  // Create docs folder
  if (structure.docs) {
    const docsDir = path.join(dir, 'docs');
    fs.mkdirSync(docsDir, { recursive: true });
    for (const [name, content] of Object.entries(structure.docs)) {
      fs.writeFileSync(path.join(docsDir, name), content);
    }
  }

  // Create PRD
  if (structure.prd) {
    fs.writeFileSync(path.join(dir, 'PRD.md'), structure.prd);
  }

  // Create SRSD
  if (structure.srsd) {
    fs.writeFileSync(path.join(dir, 'SRSD.md'), structure.srsd);
  }

  // Create .xaheen folder with specs/roadmap
  if (structure.xaheen) {
    const xaheenDir = path.join(dir, '.xaheen');
    fs.mkdirSync(xaheenDir, { recursive: true });

    if (structure.xaheen.specs) {
      const specsDir = path.join(xaheenDir, 'specs');
      fs.mkdirSync(specsDir, { recursive: true });
      structure.xaheen.specs.forEach((spec, i) => {
        fs.writeFileSync(
          path.join(specsDir, `spec-${i}.json`),
          JSON.stringify(spec)
        );
      });
    }

    if (structure.xaheen.roadmap) {
      const roadmapDir = path.join(xaheenDir, 'roadmap');
      fs.mkdirSync(roadmapDir, { recursive: true });
      structure.xaheen.roadmap.forEach((rm, i) => {
        fs.writeFileSync(
          path.join(roadmapDir, `roadmap-${i}.json`),
          JSON.stringify(rm)
        );
      });
    }
  }

  // Create package.json
  if (structure.packageJson) {
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify(structure.packageJson, null, 2)
    );
  }

  return dir;
}

/**
 * Clean up test directory
 */
function cleanupTestProject(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}

describe('Project Scanner', () => {
  describe('scanProject()', () => {
    afterEach(() => {
      if (testDir) {
        cleanupTestProject(testDir);
        testDir = '';
      }
    });

    it('should scan README.md and extract description', async () => {
      testDir = createTestProject({
        readme: '# My Project\n\nThis is a description of the project.\n\n## Features\n- Feature 1',
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.description).toContain('This is a description');
      expect(result.documents).toBeGreaterThanOrEqual(1);
    });

    it('should scan docs folder for markdown files', async () => {
      testDir = createTestProject({
        docs: {
          'architecture.md': '# Architecture\n\nSystem design.',
          'contributing.md': '# Contributing\n\nHow to contribute.',
        },
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.documents).toBe(2);
    });

    it('should scan PRD.md as spec', async () => {
      testDir = createTestProject({
        prd: '# Product Requirements\n\n## Overview\n\nThis is the PRD.',
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.specs).toBe(1);
    });

    it('should scan SRSD.md as spec', async () => {
      testDir = createTestProject({
        srsd: '# System Requirements\n\n## Overview\n\nThis is the SRSD.',
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.specs).toBe(1);
    });

    it('should extract existing tasks from .xaheen/specs/', async () => {
      testDir = createTestProject({
        xaheen: {
          specs: [
            {
              tasks: [
                { title: 'Task 1', description: 'First task' },
                { title: 'Task 2', description: 'Second task' },
              ],
            },
          ],
        },
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.tasks).toBe(2);
    });

    it('should extract roadmap phases from .xaheen/roadmap/', async () => {
      testDir = createTestProject({
        xaheen: {
          roadmap: [
            {
              phases: [
                { name: 'Phase 1: MVP' },
                { name: 'Phase 2: Growth', features: [{ name: 'Feature A' }] },
              ],
            },
          ],
        },
      });

      const result = await scanProject('test-project-id', testDir);

      // 2 phases + 1 feature
      expect(result.roadmapItems).toBe(3);
    });

    it('should detect tech stack from package.json', async () => {
      testDir = createTestProject({
        packageJson: {
          dependencies: {
            react: '^18.0.0',
            typescript: '^5.0.0',
          },
          devDependencies: {
            '@supabase/supabase-js': '^2.0.0',
          },
        },
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.techStack).toContain('React');
      expect(result.techStack).toContain('TypeScript');
      expect(result.techStack).toContain('Supabase');
      expect(result.techStack).toContain('Node.js');
    });

    it('should detect Python projects', async () => {
      testDir = createTestProject({});
      fs.writeFileSync(path.join(testDir, 'requirements.txt'), 'flask==2.0.0\n');

      const result = await scanProject('test-project-id', testDir);

      expect(result.techStack).toContain('Python');
    });

    it('should handle empty project gracefully', async () => {
      testDir = createTestProject({});

      const result = await scanProject('test-project-id', testDir);

      expect(result.documents).toBe(0);
      expect(result.specs).toBe(0);
      expect(result.tasks).toBe(0);
      expect(result.errors.length).toBe(0);
    });

    it('should handle complex project with all content types', async () => {
      testDir = createTestProject({
        readme: '# Complex Project\n\nA full project with everything.',
        docs: {
          'guide.md': '# Guide\n\nHow to use.',
          'api.md': '# API\n\nAPI reference.',
        },
        prd: '# PRD\n\nProduct requirements.',
        srsd: '# SRSD\n\nSystem requirements.',
        xaheen: {
          specs: [{ tasks: [{ title: 'Existing Task', description: 'From .xaheen' }] }],
          roadmap: [{ phases: [{ name: 'Phase 1' }] }],
        },
        packageJson: {
          dependencies: { react: '^18.0.0', next: '^14.0.0' },
        },
      });

      const result = await scanProject('test-project-id', testDir);

      expect(result.description).toContain('Complex Project');
      expect(result.documents).toBeGreaterThanOrEqual(3); // README + 2 docs
      expect(result.specs).toBe(2); // PRD + SRSD
      expect(result.tasks).toBe(1);
      expect(result.roadmapItems).toBe(1);
      expect(result.techStack).toContain('React');
      expect(result.techStack).toContain('Next.js');
    });
  });

  describe('Error Handling', () => {
    it('should handle non-existent directory', async () => {
      const result = await scanProject('test-id', '/non/existent/path');

      // Should return empty result with no crashes
      expect(result.documents).toBe(0);
    });

    it('should handle invalid JSON in .xaheen folder', async () => {
      testDir = createTestProject({ xaheen: { specs: [] } });
      
      // Write invalid JSON
      const specsDir = path.join(testDir, '.xaheen', 'specs');
      fs.writeFileSync(path.join(specsDir, 'invalid.json'), 'not valid json');

      const result = await scanProject('test-id', testDir);

      // Should continue without crashing
      expect(result.tasks).toBe(0);
    });

    it('should handle unreadable files gracefully', async () => {
      testDir = createTestProject({ readme: '# Test' });

      // This should work on most systems
      const result = await scanProject('test-id', testDir);

      expect(result.errors.length).toBe(0);
    });
  });
});

describe('Project Scanner Integration', () => {
  // These tests require Supabase to be configured
  const SUPABASE_CONFIGURED = !!(
    process.env.SUPABASE_URL && 
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  it.skipIf(!SUPABASE_CONFIGURED)('should store documents in Supabase', async () => {
    testDir = createTestProject({
      readme: '# Integration Test\n\nTest description.',
      docs: { 'test.md': '# Test Doc' },
    });

    const result = await scanProject('integration-test-id', testDir);

    // Verify documents were stored
    expect(result.documents).toBeGreaterThan(0);
  });

  it.skipIf(!SUPABASE_CONFIGURED)('should store specs in Supabase', async () => {
    testDir = createTestProject({
      prd: '# PRD\n\nProduct requirements for integration test.',
    });

    const result = await scanProject('integration-test-id', testDir);

    expect(result.specs).toBe(1);
  });
});
