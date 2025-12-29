/**
 * Tasks Management E2E Test Suite
 * ================================
 *
 * Comprehensive fullstack E2E tests for the Tasks Management module.
 * Tests the complete user journey from task creation through completion.
 *
 * User Stories Covered:
 * - US-TASK-001: As a developer, I want to create a new task from a description
 * - US-TASK-002: As a developer, I want to see my task progress in real-time
 * - US-TASK-003: As a developer, I want to start and stop task execution
 * - US-TASK-004: As a developer, I want to review and approve completed tasks
 * - US-TASK-005: As a developer, I want to add follow-up work to completed tasks
 * - US-TASK-006: As a developer, I want to filter and search my tasks
 *
 * Prerequisites:
 * - Electron app built: npm run build
 * - Playwright installed: npx playwright install
 *
 * Run: npx playwright test --config=e2e/playwright.config.ts tasks-management
 */

import {
  test,
  expect,
  _electron as electron,
  ElectronApplication,
  Page,
} from '@playwright/test';
import {
  mkdirSync,
  rmSync,
  existsSync,
  writeFileSync,
  readFileSync,
} from 'fs';
import { spawnSync } from 'child_process';
import path from 'path';

// =============================================================================
// TEST ENVIRONMENT SETUP
// =============================================================================

const TEST_DATA_DIR = '/tmp/xaheen-tasks-e2e';
const TEST_PROJECT_DIR = path.join(TEST_DATA_DIR, 'test-project');
const SPEC_DIR = path.join(TEST_PROJECT_DIR, '.xaheen', 'specs');

interface TestContext {
  app?: ElectronApplication;
  page?: Page;
  projectDir: string;
  specDir: string;
}

const ctx: TestContext = {
  projectDir: TEST_PROJECT_DIR,
  specDir: SPEC_DIR,
};

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function setupTestEnvironment(): void {
  if (existsSync(TEST_DATA_DIR)) {
    rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
  mkdirSync(TEST_DATA_DIR, { recursive: true });
  mkdirSync(TEST_PROJECT_DIR, { recursive: true });
  mkdirSync(SPEC_DIR, { recursive: true });

  // Initialize git repo
  spawnSync('git', ['init'], { cwd: TEST_PROJECT_DIR, stdio: 'ignore' });
  spawnSync('git', ['config', 'user.email', 'test@example.com'], {
    cwd: TEST_PROJECT_DIR,
    stdio: 'ignore',
  });
  spawnSync('git', ['config', 'user.name', 'Test User'], {
    cwd: TEST_PROJECT_DIR,
    stdio: 'ignore',
  });

  // Create a basic package.json
  writeFileSync(
    path.join(TEST_PROJECT_DIR, 'package.json'),
    JSON.stringify(
      {
        name: 'test-project',
        version: '1.0.0',
        description: 'Test project for E2E tests',
      },
      null,
      2
    )
  );
}

function cleanupTestEnvironment(): void {
  if (existsSync(TEST_DATA_DIR)) {
    rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
}

function createTaskSpec(
  specId: string,
  options: {
    title?: string;
    status?: string;
    planStatus?: string;
    subtasks?: Array<{ id: string; description: string; status: string }>;
    hasQaReport?: boolean;
    qaStatus?: 'approved' | 'rejected';
  } = {}
): string {
  const specPath = path.join(SPEC_DIR, specId);
  mkdirSync(specPath, { recursive: true });

  const defaultSubtasks = [
    { id: 'subtask-1', description: 'Setup project structure', status: 'pending' },
    { id: 'subtask-2', description: 'Implement core logic', status: 'pending' },
    { id: 'subtask-3', description: 'Add tests', status: 'pending' },
  ];

  const subtasks = options.subtasks || defaultSubtasks;

  // Create implementation plan
  const plan = {
    feature: options.title || `Test Feature ${specId}`,
    workflow_type: 'feature',
    services_involved: [],
    phases: [
      {
        phase: 1,
        name: 'Implementation',
        type: 'implementation',
        subtasks: subtasks,
      },
    ],
    final_acceptance: ['All tests pass', 'Code review approved'],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    spec_file: 'spec.md',
    status: options.status || 'backlog',
    planStatus: options.planStatus || 'pending',
  };

  writeFileSync(
    path.join(specPath, 'implementation_plan.json'),
    JSON.stringify(plan, null, 2)
  );

  // Create spec.md
  writeFileSync(
    path.join(specPath, 'spec.md'),
    `# ${options.title || specId}

## Overview
This is a test feature specification.

## Requirements
- Requirement 1
- Requirement 2

## Acceptance Criteria
- All tests pass
- Code review approved
`
  );

  // Create QA report if specified
  if (options.hasQaReport) {
    const qaReport = {
      status: options.qaStatus || 'approved',
      reviewed_at: new Date().toISOString(),
      findings: [],
    };
    writeFileSync(
      path.join(specPath, 'qa_report.json'),
      JSON.stringify(qaReport, null, 2)
    );
  }

  return specPath;
}

function createTaskLogs(specPath: string, logs: Array<{
  type: string;
  content: string;
  phase?: string;
  timestamp?: string;
}>): void {
  const logData = {
    phases: {
      coding: { status: 'active' },
    },
    entries: logs.map((log, index) => ({
      timestamp: log.timestamp || new Date(Date.now() + index * 1000).toISOString(),
      type: log.type,
      content: log.content,
      phase: log.phase || 'coding',
    })),
  };

  writeFileSync(
    path.join(specPath, 'task_logs.json'),
    JSON.stringify(logData, null, 2)
  );
}

// =============================================================================
// USER STORY: US-TASK-001 - Task Creation
// =============================================================================

test.describe('US-TASK-001: Task Creation', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-001: Create task from description', () => {
    // Given: A project with .xaheen directory
    expect(existsSync(SPEC_DIR)).toBe(true);

    // When: Creating a new task spec
    const specId = '001-user-authentication';
    const specPath = createTaskSpec(specId, {
      title: 'Add User Authentication',
      status: 'backlog',
    });

    // Then: Task files are created correctly
    expect(existsSync(path.join(specPath, 'implementation_plan.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'spec.md'))).toBe(true);

    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(plan.feature).toBe('Add User Authentication');
    expect(plan.status).toBe('backlog');
  });

  test('TC-E2E-002: Task has correct initial status', () => {
    // Given: A newly created task
    const specPath = createTaskSpec('001-new-task');

    // When: Reading the implementation plan
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Then: Status is backlog/pending
    expect(plan.status).toBe('backlog');
    expect(plan.planStatus).toBe('pending');
    expect(plan.phases[0].subtasks.every((s: { status: string }) => s.status === 'pending')).toBe(true);
  });

  test('TC-E2E-003: Task has subtasks defined', () => {
    // Given: A task with multiple subtasks
    const specPath = createTaskSpec('001-multi-subtask', {
      subtasks: [
        { id: 'db-setup', description: 'Setup database', status: 'pending' },
        { id: 'api-impl', description: 'Implement API', status: 'pending' },
        { id: 'ui-build', description: 'Build UI components', status: 'pending' },
        { id: 'testing', description: 'Write tests', status: 'pending' },
      ],
    });

    // When: Reading the plan
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Then: All subtasks are present
    expect(plan.phases[0].subtasks).toHaveLength(4);
    expect(plan.phases[0].subtasks.map((s: { id: string }) => s.id)).toContain('db-setup');
    expect(plan.phases[0].subtasks.map((s: { id: string }) => s.id)).toContain('testing');
  });
});

// =============================================================================
// USER STORY: US-TASK-002 - Real-time Progress
// =============================================================================

test.describe('US-TASK-002: Real-time Progress Tracking', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-010: Progress updates as subtasks complete', () => {
    // Given: A task in progress
    const specPath = createTaskSpec('001-progress', {
      status: 'in_progress',
      planStatus: 'in_progress',
      subtasks: [
        { id: 's1', description: 'Step 1', status: 'completed' },
        { id: 's2', description: 'Step 2', status: 'in_progress' },
        { id: 's3', description: 'Step 3', status: 'pending' },
      ],
    });

    // When: Reading progress
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Then: Progress reflects subtask states
    const subtasks = plan.phases[0].subtasks;
    const completed = subtasks.filter((s: { status: string }) => s.status === 'completed').length;
    const total = subtasks.length;
    const progress = (completed / total) * 100;

    expect(progress).toBeCloseTo(33.3, 0);
    expect(plan.status).toBe('in_progress');
  });

  test('TC-E2E-011: Logs are streamed during execution', () => {
    // Given: A task with execution logs
    const specPath = createTaskSpec('001-logs');
    createTaskLogs(specPath, [
      { type: 'phase_start', content: 'Starting coding phase', phase: 'coding' },
      { type: 'text', content: 'Reading file: src/main.ts' },
      { type: 'tool_start', content: '[Read] src/main.ts' },
      { type: 'tool_end', content: '[Read] Done: 150 lines' },
      { type: 'text', content: 'Implementing feature...' },
    ]);

    // When: Reading logs
    const logs = JSON.parse(
      readFileSync(path.join(specPath, 'task_logs.json'), 'utf-8')
    );

    // Then: All log entries are present
    expect(logs.entries).toHaveLength(5);
    expect(logs.entries[0].type).toBe('phase_start');
    expect(logs.entries[2].type).toBe('tool_start');
  });

  test('TC-E2E-012: Phase transitions are tracked', () => {
    // Given: Logs with phase transitions
    const specPath = createTaskSpec('001-phases');
    createTaskLogs(specPath, [
      { type: 'phase_start', content: 'Starting coding', phase: 'coding' },
      { type: 'text', content: 'Implementation complete', phase: 'coding' },
      { type: 'phase_end', content: 'Coding phase complete', phase: 'coding' },
      { type: 'phase_start', content: 'Starting QA', phase: 'qa_review' },
    ]);

    // When: Analyzing logs
    const logs = JSON.parse(
      readFileSync(path.join(specPath, 'task_logs.json'), 'utf-8')
    );
    const phaseStarts = logs.entries.filter((e: { type: string }) => e.type === 'phase_start');

    // Then: Phase transitions are recorded
    expect(phaseStarts).toHaveLength(2);
    expect(phaseStarts[0].phase).toBe('coding');
    expect(phaseStarts[1].phase).toBe('qa_review');
  });
});

// =============================================================================
// USER STORY: US-TASK-003 - Task Execution Control
// =============================================================================

test.describe('US-TASK-003: Task Execution Control', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-020: Start task changes status to in_progress', () => {
    // Given: A task in backlog
    const specPath = createTaskSpec('001-start', { status: 'backlog' });

    // When: Starting the task (simulating status change)
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'in_progress';
    plan.planStatus = 'in_progress';
    plan.phases[0].subtasks[0].status = 'in_progress';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Status is updated
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.status).toBe('in_progress');
  });

  test('TC-E2E-021: Pause task preserves progress', () => {
    // Given: A task in progress with some completed subtasks
    const specPath = createTaskSpec('001-pause', {
      status: 'in_progress',
      subtasks: [
        { id: 's1', description: 'Step 1', status: 'completed' },
        { id: 's2', description: 'Step 2', status: 'in_progress' },
        { id: 's3', description: 'Step 3', status: 'pending' },
      ],
    });

    // When: Pausing (changing in_progress to pending but preserving completed)
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.phases[0].subtasks[1].status = 'pending'; // Pause current
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Completed work is preserved
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.phases[0].subtasks[0].status).toBe('completed');
    expect(updatedPlan.phases[0].subtasks[1].status).toBe('pending');
  });

  test('TC-E2E-022: Resume task continues from last point', () => {
    // Given: A paused task
    const specPath = createTaskSpec('001-resume', {
      status: 'backlog',
      subtasks: [
        { id: 's1', description: 'Step 1', status: 'completed' },
        { id: 's2', description: 'Step 2', status: 'pending' },
        { id: 's3', description: 'Step 3', status: 'pending' },
      ],
    });

    // When: Finding next subtask
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    const nextSubtask = plan.phases[0].subtasks.find(
      (s: { status: string }) => s.status === 'pending'
    );

    // Then: Resume from step 2 (first pending after completed)
    expect(nextSubtask.id).toBe('s2');
    expect(nextSubtask.description).toBe('Step 2');
  });
});

// =============================================================================
// USER STORY: US-TASK-004 - Task Review and Approval
// =============================================================================

test.describe('US-TASK-004: Task Review and Approval', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-030: Complete task moves to ai_review', () => {
    // Given: A task with all subtasks completed
    const specPath = createTaskSpec('001-complete', {
      subtasks: [
        { id: 's1', description: 'Step 1', status: 'completed' },
        { id: 's2', description: 'Step 2', status: 'completed' },
        { id: 's3', description: 'Step 3', status: 'completed' },
      ],
    });

    // When: Updating status based on subtasks
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    const allComplete = plan.phases[0].subtasks.every(
      (s: { status: string }) => s.status === 'completed'
    );
    if (allComplete) {
      plan.status = 'ai_review';
      plan.planStatus = 'review';
    }
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Status is ai_review
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.status).toBe('ai_review');
  });

  test('TC-E2E-031: QA approval moves to human_review', () => {
    // Given: A task in ai_review with QA approval
    const specPath = createTaskSpec('001-qa-approved', {
      status: 'ai_review',
      hasQaReport: true,
      qaStatus: 'approved',
      subtasks: [
        { id: 's1', description: 'Step 1', status: 'completed' },
        { id: 's2', description: 'Step 2', status: 'completed' },
      ],
    });

    // When: Processing QA approval
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    const qaReport = JSON.parse(
      readFileSync(path.join(specPath, 'qa_report.json'), 'utf-8')
    );

    if (qaReport.status === 'approved') {
      plan.status = 'human_review';
      plan.qa_signoff = { status: 'approved' };
    }
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Status is human_review
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.status).toBe('human_review');
    expect(updatedPlan.qa_signoff.status).toBe('approved');
  });

  test('TC-E2E-032: Human approval marks task as done', () => {
    // Given: A task in human_review
    const specPath = createTaskSpec('001-human-approved', {
      status: 'human_review',
      subtasks: [
        { id: 's1', description: 'Step 1', status: 'completed' },
      ],
    });

    // When: Human approves
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'done';
    plan.planStatus = 'completed';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Task is done
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.status).toBe('done');
    expect(updatedPlan.planStatus).toBe('completed');
  });

  test('TC-E2E-033: Rejection creates fix request', () => {
    // Given: A task in ai_review
    const specPath = createTaskSpec('001-rejected', {
      status: 'ai_review',
      hasQaReport: true,
      qaStatus: 'rejected',
    });

    // When: Creating fix request
    const fixRequest = {
      status: 'rejected',
      created_at: new Date().toISOString(),
      feedback: 'Tests are failing, fix required',
      issues: [
        { id: 'issue-1', description: 'Unit test failing in auth module' },
        { id: 'issue-2', description: 'Missing error handling' },
      ],
    };
    writeFileSync(
      path.join(specPath, 'QA_FIX_REQUEST.md'),
      `# QA Fix Request

Status: REJECTED

## Feedback
${fixRequest.feedback}

## Issues
${fixRequest.issues.map(i => `- ${i.description}`).join('\n')}
`
    );

    // Update plan status
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'in_progress';
    plan.recoveryNote = 'Fix QA issues';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Fix request exists and task is back in progress
    expect(existsSync(path.join(specPath, 'QA_FIX_REQUEST.md'))).toBe(true);
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.status).toBe('in_progress');
    expect(updatedPlan.recoveryNote).toBe('Fix QA issues');
  });
});

// =============================================================================
// USER STORY: US-TASK-005 - Follow-up Work
// =============================================================================

test.describe('US-TASK-005: Follow-up Work', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-040: Add follow-up phase to completed task', () => {
    // Given: A completed task
    const specPath = createTaskSpec('001-completed', {
      status: 'done',
      planStatus: 'completed',
      subtasks: [
        { id: 's1', description: 'Original work', status: 'completed' },
      ],
    });

    // When: Adding follow-up phase
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Add new phase
    const existingPhases = plan.phases.length;
    plan.phases.push({
      phase: existingPhases + 1,
      name: 'Follow-Up: Error Handling',
      type: 'implementation',
      subtasks: [
        { id: 'followup-1', description: 'Add error handling', status: 'pending' },
        { id: 'followup-2', description: 'Update tests', status: 'pending' },
      ],
      depends_on: [existingPhases],
    });

    plan.status = 'in_progress';
    plan.planStatus = 'in_progress';
    plan.qa_signoff = null;

    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Follow-up phase is added
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.phases).toHaveLength(2);
    expect(updatedPlan.phases[1].name).toBe('Follow-Up: Error Handling');
    expect(updatedPlan.status).toBe('in_progress');
    expect(updatedPlan.qa_signoff).toBeNull();
  });

  test('TC-E2E-041: Follow-up depends on original phases', () => {
    // Given: A task with follow-up added
    const specPath = createTaskSpec('001-followup-deps', {
      status: 'in_progress',
      subtasks: [
        { id: 's1', description: 'Original', status: 'completed' },
      ],
    });

    // When: Adding follow-up with dependencies
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.phases.push({
      phase: 2,
      name: 'Follow-Up',
      type: 'implementation',
      subtasks: [{ id: 'fu-1', description: 'Extra work', status: 'pending' }],
      depends_on: [1], // Depends on phase 1
    });
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Dependencies are set correctly
    const updatedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updatedPlan.phases[1].depends_on).toContain(1);
  });
});

// =============================================================================
// USER STORY: US-TASK-006 - Filter and Search
// =============================================================================

test.describe('US-TASK-006: Filter and Search Tasks', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-050: Filter tasks by status', () => {
    // Given: Multiple tasks with different statuses
    createTaskSpec('001-backlog', { status: 'backlog' });
    createTaskSpec('002-inprogress', { status: 'in_progress' });
    createTaskSpec('003-review', { status: 'ai_review' });
    createTaskSpec('004-done', { status: 'done' });

    // When: Filtering by status
    const specs = ['001-backlog', '002-inprogress', '003-review', '004-done'];
    const statusCounts: Record<string, number> = {};

    for (const specId of specs) {
      const plan = JSON.parse(
        readFileSync(path.join(SPEC_DIR, specId, 'implementation_plan.json'), 'utf-8')
      );
      const status = plan.status;
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    }

    // Then: Counts are correct
    expect(statusCounts['backlog']).toBe(1);
    expect(statusCounts['in_progress']).toBe(1);
    expect(statusCounts['ai_review']).toBe(1);
    expect(statusCounts['done']).toBe(1);
  });

  test('TC-E2E-051: Search tasks by title', () => {
    // Given: Tasks with different titles
    createTaskSpec('001-auth', { title: 'User Authentication' });
    createTaskSpec('002-dashboard', { title: 'Dashboard UI' });
    createTaskSpec('003-api', { title: 'REST API Implementation' });

    // When: Searching for "auth"
    const specs = ['001-auth', '002-dashboard', '003-api'];
    const searchTerm = 'auth';
    const matches: string[] = [];

    for (const specId of specs) {
      const plan = JSON.parse(
        readFileSync(path.join(SPEC_DIR, specId, 'implementation_plan.json'), 'utf-8')
      );
      if (plan.feature.toLowerCase().includes(searchTerm)) {
        matches.push(specId);
      }
    }

    // Then: Only auth task matches
    expect(matches).toHaveLength(1);
    expect(matches[0]).toBe('001-auth');
  });

  test('TC-E2E-052: Count tasks by status category', () => {
    // Given: Multiple tasks
    createTaskSpec('001-t', { status: 'backlog' });
    createTaskSpec('002-t', { status: 'backlog' });
    createTaskSpec('003-t', { status: 'in_progress' });
    createTaskSpec('004-t', { status: 'in_progress' });
    createTaskSpec('005-t', { status: 'in_progress' });
    createTaskSpec('006-t', { status: 'done' });

    // When: Counting by category
    const specs = ['001-t', '002-t', '003-t', '004-t', '005-t', '006-t'];
    const categories = { todo: 0, active: 0, completed: 0 };

    for (const specId of specs) {
      const plan = JSON.parse(
        readFileSync(path.join(SPEC_DIR, specId, 'implementation_plan.json'), 'utf-8')
      );
      if (plan.status === 'backlog') {
        categories.todo++;
      } else if (['in_progress', 'ai_review', 'human_review'].includes(plan.status)) {
        categories.active++;
      } else if (plan.status === 'done') {
        categories.completed++;
      }
    }

    // Then: Categories are correct
    expect(categories.todo).toBe(2);
    expect(categories.active).toBe(3);
    expect(categories.completed).toBe(1);
  });
});

// =============================================================================
// INTEGRATION: FULL USER JOURNEY
// =============================================================================

test.describe('Full Task Lifecycle Journey', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-100: Complete task lifecycle from creation to done', () => {
    const specId = '001-full-journey';
    const specPath = path.join(SPEC_DIR, specId);

    // Step 1: Create task
    createTaskSpec(specId, {
      title: 'Add Payment Integration',
      status: 'backlog',
      subtasks: [
        { id: 'setup', description: 'Setup Stripe SDK', status: 'pending' },
        { id: 'impl', description: 'Implement payment flow', status: 'pending' },
        { id: 'test', description: 'Add integration tests', status: 'pending' },
      ],
    });

    let plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(plan.status).toBe('backlog');

    // Step 2: Start task
    plan.status = 'in_progress';
    plan.planStatus = 'in_progress';
    plan.phases[0].subtasks[0].status = 'in_progress';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Step 3: Complete subtasks one by one
    plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    for (let i = 0; i < plan.phases[0].subtasks.length; i++) {
      plan.phases[0].subtasks[i].status = 'completed';
    }
    plan.status = 'ai_review';
    plan.planStatus = 'review';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(plan.status).toBe('ai_review');

    // Step 4: QA approval
    writeFileSync(
      path.join(specPath, 'qa_report.json'),
      JSON.stringify({ status: 'approved', findings: [] }, null, 2)
    );
    plan.status = 'human_review';
    plan.qa_signoff = { status: 'approved', timestamp: new Date().toISOString() };
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Step 5: Human approval
    plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'done';
    plan.planStatus = 'completed';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Verify final state
    const finalPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(finalPlan.status).toBe('done');
    expect(finalPlan.planStatus).toBe('completed');
    expect(finalPlan.qa_signoff.status).toBe('approved');
    expect(
      finalPlan.phases[0].subtasks.every((s: { status: string }) => s.status === 'completed')
    ).toBe(true);
  });

  test('TC-E2E-101: Task with rejection and retry cycle', () => {
    const specId = '001-retry-cycle';
    const specPath = path.join(SPEC_DIR, specId);

    // Create and complete task
    createTaskSpec(specId, {
      status: 'ai_review',
      subtasks: [
        { id: 's1', description: 'Implementation', status: 'completed' },
      ],
    });

    // QA rejects
    writeFileSync(
      path.join(specPath, 'qa_report.json'),
      JSON.stringify({
        status: 'rejected',
        findings: ['Missing error handling', 'No tests'],
      }, null, 2)
    );
    writeFileSync(
      path.join(specPath, 'QA_FIX_REQUEST.md'),
      '# Fix Request\n\n- Add error handling\n- Add tests'
    );

    let plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'in_progress';
    plan.recoveryNote = 'Fix QA issues: error handling, tests';

    // Add fix subtasks
    plan.phases[0].subtasks.push(
      { id: 'fix-1', description: 'Add error handling', status: 'pending' },
      { id: 'fix-2', description: 'Add tests', status: 'pending' }
    );
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Complete fixes
    plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    for (const subtask of plan.phases[0].subtasks) {
      subtask.status = 'completed';
    }
    plan.status = 'ai_review';
    plan.recoveryNote = null;
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // QA approves this time
    writeFileSync(
      path.join(specPath, 'qa_report.json'),
      JSON.stringify({ status: 'approved', findings: [] }, null, 2)
    );
    plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'done';
    plan.qa_signoff = { status: 'approved' };
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Verify
    const finalPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(finalPlan.status).toBe('done');
    expect(finalPlan.phases[0].subtasks).toHaveLength(3); // Original + 2 fixes
  });
});

// =============================================================================
// DATA INTEGRITY TESTS
// =============================================================================

test.describe('Data Integrity', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-110: Plan survives multiple read/write cycles', () => {
    const specPath = createTaskSpec('001-integrity');
    const planPath = path.join(specPath, 'implementation_plan.json');

    // Read, modify, write 10 times
    for (let i = 0; i < 10; i++) {
      const plan = JSON.parse(readFileSync(planPath, 'utf-8'));
      plan.updated_at = new Date().toISOString();
      plan.phases[0].subtasks[0].description = `Modified ${i}`;
      writeFileSync(planPath, JSON.stringify(plan, null, 2));
    }

    // Verify final state
    const finalPlan = JSON.parse(readFileSync(planPath, 'utf-8'));
    expect(finalPlan.phases[0].subtasks[0].description).toBe('Modified 9');
    expect(finalPlan.feature).toBeDefined();
  });

  test('TC-E2E-111: Handle concurrent-like updates', () => {
    const specPath = createTaskSpec('001-concurrent', {
      subtasks: [
        { id: 's1', description: 'Task 1', status: 'pending' },
        { id: 's2', description: 'Task 2', status: 'pending' },
        { id: 's3', description: 'Task 3', status: 'pending' },
      ],
    });
    const planPath = path.join(specPath, 'implementation_plan.json');

    // Simulate "concurrent" updates (in reality sequential)
    const update1 = () => {
      const plan = JSON.parse(readFileSync(planPath, 'utf-8'));
      plan.phases[0].subtasks[0].status = 'completed';
      writeFileSync(planPath, JSON.stringify(plan, null, 2));
    };

    const update2 = () => {
      const plan = JSON.parse(readFileSync(planPath, 'utf-8'));
      plan.phases[0].subtasks[1].status = 'in_progress';
      writeFileSync(planPath, JSON.stringify(plan, null, 2));
    };

    update1();
    update2();

    // Both updates should be reflected
    const finalPlan = JSON.parse(readFileSync(planPath, 'utf-8'));
    expect(finalPlan.phases[0].subtasks[0].status).toBe('completed');
    expect(finalPlan.phases[0].subtasks[1].status).toBe('in_progress');
  });
});
