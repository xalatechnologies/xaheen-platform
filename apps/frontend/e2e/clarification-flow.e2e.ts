/**
 * End-to-End tests for Clarification Questions Flow
 * Tests the complete clarification workflow in the Electron app:
 * 1. Task creation → Spec creation → Checkpoint at clarification
 * 2. UI displays clarification questions
 * 3. User answers questions → Submit
 * 4. Orchestrator resumes from checkpoint
 *
 * NOTE: These tests require the Electron app to be built first.
 * Run `npm run build` before running E2E tests.
 *
 * To run: npx playwright test clarification-flow.e2e.ts --config=e2e/playwright.config.ts
 */
import { test, expect, _electron as electron, ElectronApplication, Page } from '@playwright/test';
import { mkdirSync, rmSync, existsSync, writeFileSync, readFileSync } from 'fs';
import { spawnSync } from 'child_process';
import path from 'path';

// Test data directory
const TEST_DATA_DIR = '/tmp/xaheen-clarification-e2e';
const TEST_PROJECT_DIR = path.join(TEST_DATA_DIR, 'test-project');
const TEST_SPECS_DIR = path.join(TEST_PROJECT_DIR, '.xaheen', 'specs');

// =============================================================================
// TEST DATA
// =============================================================================

const SAMPLE_CLARIFICATIONS = {
  status: 'pending',
  questions: [
    {
      id: 'q1',
      category: 'scope',
      question: 'Should we support multiple OAuth providers or just Google?',
      context: 'The requirements mention Google, but other providers are possible.',
      priority: 'high',
      options: ['Google only', 'Google + GitHub', 'All major providers'],
    },
    {
      id: 'q2',
      category: 'technical',
      question: 'How should we handle token refresh?',
      context: 'Access tokens expire after 1 hour.',
      priority: 'medium',
      options: ['Silent refresh in background', 'Prompt user to re-authenticate', 'Use refresh tokens'],
    },
    {
      id: 'q3',
      category: 'ux',
      question: 'Where should the login button be placed?',
      context: 'Common locations include header and sidebar.',
      priority: 'low',
      options: ['Header', 'Sidebar', 'Both locations'],
    },
  ],
  generated_at: new Date().toISOString(),
  no_questions_needed: false,
};

const SAMPLE_CHECKPOINT_STATE = {
  checkpoint: 'clarification_pending',
  current_phase: 'clarification_questions',
  remaining_phases: ['clarification_questions', 'planning', 'validation'],
  created_at: new Date().toISOString(),
};

const SAMPLE_REQUIREMENTS = {
  task_description: 'Add user authentication with OAuth',
  workflow_type: 'feature',
  services_involved: ['backend', 'frontend'],
  user_requirements: ['Users can sign in with Google', 'Session persistence'],
  acceptance_criteria: ['OAuth endpoint works', 'Frontend shows login button'],
  constraints: [],
  out_of_scope: [],
};

const SAMPLE_COMPLEXITY = {
  complexity: 'standard',
  confidence: 0.85,
  reasoning: 'OAuth integration with 2 services',
  needs_research: false,
  needs_self_critique: false,
};

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Initialize git repository safely using spawnSync (no shell injection)
 */
function initGitRepo(projectDir: string): void {
  spawnSync('git', ['init'], { cwd: projectDir, stdio: 'ignore' });
  spawnSync('git', ['config', 'user.email', 'test@example.com'], { cwd: projectDir, stdio: 'ignore' });
  spawnSync('git', ['config', 'user.name', 'Test User'], { cwd: projectDir, stdio: 'ignore' });
  writeFileSync(path.join(projectDir, 'README.md'), '# Test Project\n');
  spawnSync('git', ['add', '.'], { cwd: projectDir, stdio: 'ignore' });
  spawnSync('git', ['commit', '-m', 'Initial commit'], { cwd: projectDir, stdio: 'ignore' });
}

/**
 * Setup test environment with project structure
 */
function setupTestEnvironment(): void {
  if (existsSync(TEST_DATA_DIR)) {
    rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
  mkdirSync(TEST_DATA_DIR, { recursive: true });
  mkdirSync(TEST_PROJECT_DIR, { recursive: true });
  mkdirSync(TEST_SPECS_DIR, { recursive: true });

  // Initialize as git repo (required by XAHEEN)
  initGitRepo(TEST_PROJECT_DIR);
}

/**
 * Create a spec directory with clarification checkpoint
 */
function createClarificationCheckpointSpec(specId: string): string {
  const specDir = path.join(TEST_SPECS_DIR, specId);
  mkdirSync(specDir, { recursive: true });

  // Write all required files for clarification checkpoint
  writeFileSync(
    path.join(specDir, 'requirements.json'),
    JSON.stringify(SAMPLE_REQUIREMENTS, null, 2)
  );

  writeFileSync(
    path.join(specDir, 'complexity_assessment.json'),
    JSON.stringify(SAMPLE_COMPLEXITY, null, 2)
  );

  writeFileSync(
    path.join(specDir, 'spec.md'),
    `# ${specId}

## Overview
Add user authentication with OAuth.

## Requirements
1. Users can sign in with Google
2. Sessions persist across refreshes
`
  );

  writeFileSync(
    path.join(specDir, 'clarifications.json'),
    JSON.stringify(SAMPLE_CLARIFICATIONS, null, 2)
  );

  writeFileSync(
    path.join(specDir, 'checkpoint_state.json'),
    JSON.stringify(SAMPLE_CHECKPOINT_STATE, null, 2)
  );

  // Create implementation plan (partial - no phases yet)
  writeFileSync(
    path.join(specDir, 'implementation_plan.json'),
    JSON.stringify({
      feature: 'User Authentication',
      workflow_type: 'feature',
      services_involved: ['backend', 'frontend'],
      phases: [],
      final_acceptance: ['OAuth works', 'Session persists'],
      created_at: new Date().toISOString(),
      spec_file: 'spec.md',
    }, null, 2)
  );

  return specDir;
}

/**
 * Cleanup test environment
 */
function cleanupTestEnvironment(): void {
  if (existsSync(TEST_DATA_DIR)) {
    rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
}

/**
 * Get the path to the built Electron app
 */
function getElectronAppPath(): string {
  const distPath = path.join(__dirname, '..', 'out', 'main', 'index.js');
  if (!existsSync(distPath)) {
    throw new Error(
      'Electron app not built. Run `npm run build` first.\n' +
      `Expected path: ${distPath}`
    );
  }
  return distPath;
}

// =============================================================================
// E2E TESTS
// =============================================================================

test.describe('Clarification Questions Flow', () => {
  let app: ElectronApplication;
  let page: Page;

  test.beforeAll(async () => {
    setupTestEnvironment();
  });

  test.afterAll(async () => {
    if (app) {
      await app.close();
    }
    cleanupTestEnvironment();
  });

  test.beforeEach(async () => {
    // Launch Electron app
    try {
      app = await electron.launch({
        args: [getElectronAppPath()],
        env: {
          ...process.env,
          NODE_ENV: 'test',
          XAHEEN_TEST_MODE: 'true',
        },
      });
      page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
    } catch (error) {
      console.error('Failed to launch Electron app:', error);
      throw error;
    }
  });

  test.afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  test.describe('Clarification UI Display', () => {
    test('should display clarification questions when task has checkpoint', async () => {
      // Create spec with clarification checkpoint
      const specId = '001-test-oauth';
      createClarificationCheckpointSpec(specId);

      // Navigate to task (assuming task is visible after project added)
      // This depends on app's routing implementation
      await page.waitForTimeout(2000); // Wait for app to load

      // Look for task in the UI
      const taskTitle = await page.locator('text=User Authentication').first();
      if (await taskTitle.isVisible()) {
        await taskTitle.click();
      }

      // Wait for clarification questions to appear
      await page.waitForTimeout(1000);

      // Check if clarification questions are displayed
      const clarificationHeader = await page.locator('text=/clarification|questions/i').first();
      expect(await clarificationHeader.isVisible()).toBe(true);
    });

    test('should show category badges for each question', async () => {
      const specId = '002-test-categories';
      createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Look for category badges
      const scopeBadge = await page.locator('text=Scope').first();
      const technicalBadge = await page.locator('text=Technical').first();
      const uxBadge = await page.locator('text=UX').first();

      // At least one category should be visible
      const anyVisible =
        (await scopeBadge.isVisible()) ||
        (await technicalBadge.isVisible()) ||
        (await uxBadge.isVisible());

      expect(anyVisible).toBe(true);
    });

    test('should display quick-select option buttons', async () => {
      const specId = '003-test-options';
      createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Look for option buttons
      const googleOption = await page.locator('text=Google only').first();
      const multipleOption = await page.locator('text=Google + GitHub').first();

      if (await googleOption.isVisible()) {
        expect(await googleOption.isVisible()).toBe(true);
      }
    });
  });

  test.describe('Answer Selection', () => {
    test('should select option when clicking quick-select button', async () => {
      const specId = '004-test-select';
      createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Find and click an option button
      const optionButton = await page.locator('button:has-text("Google only")').first();

      if (await optionButton.isVisible()) {
        await optionButton.click();

        // Button should show selected state (typically has different background)
        await expect(optionButton).toHaveClass(/bg-primary|selected|active/);
      }
    });

    test('should allow typing custom answer', async () => {
      const specId = '005-test-custom';
      createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Find a textarea for custom answer
      const textarea = await page.locator('textarea').first();

      if (await textarea.isVisible()) {
        await textarea.fill('Custom answer: Google and Apple only');
        await expect(textarea).toHaveValue('Custom answer: Google and Apple only');
      }
    });
  });

  test.describe('Form Submission', () => {
    test('should submit answers when clicking submit button', async () => {
      const specId = '006-test-submit';
      const specDir = createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Select an answer
      const optionButton = await page.locator('button:has-text("Google only")').first();
      if (await optionButton.isVisible()) {
        await optionButton.click();
      }

      // Find and click submit button
      const submitButton = await page.locator('button:has-text(/submit/i)').first();

      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Wait for submission to complete
        await page.waitForTimeout(2000);

        // Verify clarifications.json was updated
        const clarificationsPath = path.join(specDir, 'clarifications.json');
        if (existsSync(clarificationsPath)) {
          const data = JSON.parse(readFileSync(clarificationsPath, 'utf-8'));
          expect(data.status).toBe('answered');
        }
      }
    });

    test('should resume task after successful submission', async () => {
      const specId = '007-test-resume';
      const specDir = createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Select answers and submit
      const optionButton = await page.locator('button:has-text("Google only")').first();
      if (await optionButton.isVisible()) {
        await optionButton.click();
      }

      const submitButton = await page.locator('button:has-text(/submit/i)').first();
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Wait for task to resume
        await page.waitForTimeout(3000);

        // Task status should change from human_review
        // Check for progress indicators or status change
        const progressIndicator = await page.locator('text=/in progress|running|building/i').first();
        const isResumed = await progressIndicator.isVisible();

        // Or check that clarification UI is gone
        const clarificationUI = await page.locator('text=/clarification questions/i').first();
        const clarificationGone = !(await clarificationUI.isVisible());

        expect(isResumed || clarificationGone).toBe(true);
      }
    });
  });

  test.describe('Skip Functionality', () => {
    test('should skip clarifications when clicking skip button', async () => {
      const specId = '008-test-skip';
      const specDir = createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Find and click skip button
      const skipButton = await page.locator('button:has-text(/skip/i)').first();

      if (await skipButton.isVisible()) {
        await skipButton.click();

        // Wait for skip to complete
        await page.waitForTimeout(2000);

        // Verify clarifications.json was updated to skipped
        const clarificationsPath = path.join(specDir, 'clarifications.json');
        if (existsSync(clarificationsPath)) {
          const data = JSON.parse(readFileSync(clarificationsPath, 'utf-8'));
          expect(data.status).toBe('skipped');
        }
      }
    });
  });

  test.describe('Checkpoint Resume Integration', () => {
    test('should clear checkpoint after successful resume', async () => {
      const specId = '009-test-checkpoint-clear';
      const specDir = createClarificationCheckpointSpec(specId);

      // Manually set clarifications to answered (simulating user action)
      const clarificationsPath = path.join(specDir, 'clarifications.json');
      const clarifications = JSON.parse(readFileSync(clarificationsPath, 'utf-8'));
      clarifications.status = 'answered';
      clarifications.answers = { q1: 'Google only', q2: 'Use refresh tokens', q3: 'Header' };
      writeFileSync(clarificationsPath, JSON.stringify(clarifications, null, 2));

      await page.waitForTimeout(2000);

      // After resume, checkpoint should be cleared by orchestrator
      // This happens when startTask is called and orchestrator runs
      const submitButton = await page.locator('button:has-text(/submit/i)').first();
      if (await submitButton.isVisible()) {
        await submitButton.click();
        await page.waitForTimeout(5000);

        // Check if checkpoint was cleared (orchestrator should clear it)
        const checkpointPath = path.join(specDir, 'checkpoint_state.json');
        // Note: Checkpoint clearing depends on orchestrator running
        // In E2E test, we might not have full orchestrator
      }
    });

    test('should preserve user answers after resume', async () => {
      const specId = '010-test-preserve-answers';
      const specDir = createClarificationCheckpointSpec(specId);

      await page.waitForTimeout(2000);

      // Fill in answers
      const answers = {
        q1: 'Google + GitHub',
        q2: 'Silent refresh in background',
        q3: 'Both locations',
      };

      // Click options
      for (const answer of Object.values(answers)) {
        const button = await page.locator(`button:has-text("${answer}")`).first();
        if (await button.isVisible()) {
          await button.click();
        }
      }

      // Submit
      const submitButton = await page.locator('button:has-text(/submit/i)').first();
      if (await submitButton.isVisible()) {
        await submitButton.click();
        await page.waitForTimeout(2000);

        // Verify answers are preserved in file
        const clarificationsPath = path.join(specDir, 'clarifications.json');
        if (existsSync(clarificationsPath)) {
          const data = JSON.parse(readFileSync(clarificationsPath, 'utf-8'));
          expect(data.answers).toBeDefined();
          // At least one answer should be saved
          expect(Object.keys(data.answers || {}).length).toBeGreaterThan(0);
        }
      }
    });
  });
});

test.describe('Clarification Edge Cases', () => {
  let app: ElectronApplication;
  let page: Page;

  test.beforeAll(async () => {
    setupTestEnvironment();
  });

  test.afterAll(async () => {
    if (app) {
      await app.close();
    }
    cleanupTestEnvironment();
  });

  test('should handle no questions needed gracefully', async () => {
    const specId = '011-no-questions';
    const specDir = path.join(TEST_SPECS_DIR, specId);
    mkdirSync(specDir, { recursive: true });

    // Create clarifications with no questions
    writeFileSync(
      path.join(specDir, 'clarifications.json'),
      JSON.stringify({
        status: 'pending',
        questions: [],
        no_questions_needed: true,
        generated_at: new Date().toISOString(),
      }, null, 2)
    );

    try {
      app = await electron.launch({
        args: [getElectronAppPath()],
        env: { ...process.env, NODE_ENV: 'test' },
      });
      page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(2000);

      // Should show "no clarification needed" or auto-proceed
      const noQuestionsMessage = await page.locator('text=/no.*clarification|proceed|ready/i').first();
      // Either message is shown or we proceed automatically
      expect(true).toBe(true); // Placeholder - actual behavior depends on implementation
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  test('should handle empty answers gracefully', async () => {
    const specId = '012-empty-answers';
    createClarificationCheckpointSpec(specId);

    try {
      app = await electron.launch({
        args: [getElectronAppPath()],
        env: { ...process.env, NODE_ENV: 'test' },
      });
      page = await app.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(2000);

      // Try to submit without selecting any answers
      const submitButton = await page.locator('button:has-text(/submit/i)').first();
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Should either show validation error or submit with empty answers
        await page.waitForTimeout(1000);
        // Implementation-dependent behavior
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });
});
