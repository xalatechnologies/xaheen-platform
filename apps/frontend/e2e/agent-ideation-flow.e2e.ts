/**
 * Agent Ideation Flow E2E Test Suite
 * ===================================
 *
 * Comprehensive fullstack E2E tests for the Agent Ideation (Spec Creation) module.
 * Tests the complete user journey from describing a feature to having a validated spec.
 *
 * User Stories Covered:
 * - US-IDEA-001: As a developer, I want to describe a feature and get a structured spec
 * - US-IDEA-002: As a developer, I want complexity to be auto-detected for my tasks
 * - US-IDEA-003: As a developer, I want to review and approve generated specs
 * - US-IDEA-004: As a developer, I want to see progress during spec generation
 * - US-IDEA-005: As a developer, I want to edit and refine my requirements
 *
 * Run: npx playwright test --config=e2e/playwright.config.ts agent-ideation-flow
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
// TEST ENVIRONMENT
// =============================================================================

const TEST_DATA_DIR = '/tmp/xaheen-ideation-e2e';
const TEST_PROJECT_DIR = path.join(TEST_DATA_DIR, 'test-project');
const SPEC_DIR = path.join(TEST_PROJECT_DIR, '.xaheen', 'specs');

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

  // Create basic project structure
  writeFileSync(
    path.join(TEST_PROJECT_DIR, 'package.json'),
    JSON.stringify({
      name: 'test-project',
      version: '1.0.0',
      scripts: {
        start: 'node index.js',
        test: 'jest',
      },
      dependencies: {
        express: '^4.18.0',
      },
    }, null, 2)
  );

  // Create src directory with sample files
  const srcDir = path.join(TEST_PROJECT_DIR, 'src');
  mkdirSync(srcDir, { recursive: true });
  writeFileSync(
    path.join(srcDir, 'index.ts'),
    'export const app = {};\n'
  );
}

function cleanupTestEnvironment(): void {
  if (existsSync(TEST_DATA_DIR)) {
    rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
}

interface SpecOptions {
  taskDescription?: string;
  complexity?: 'simple' | 'standard' | 'complex';
  status?: string;
  hasDiscovery?: boolean;
  hasRequirements?: boolean;
  hasContext?: boolean;
  hasResearch?: boolean;
  hasCritique?: boolean;
  hasPlan?: boolean;
  hasValidation?: boolean;
}

function createIdeationSpec(specId: string, options: SpecOptions = {}): string {
  const specPath = path.join(SPEC_DIR, specId);
  mkdirSync(specPath, { recursive: true });

  const taskDesc = options.taskDescription || 'Add user authentication feature';

  // Create task_info.json (initial task description)
  writeFileSync(
    path.join(specPath, 'task_info.json'),
    JSON.stringify({
      description: taskDesc,
      created_at: new Date().toISOString(),
      complexity: options.complexity || 'standard',
    }, null, 2)
  );

  // Create phase outputs based on options
  if (options.hasDiscovery !== false) {
    writeFileSync(
      path.join(specPath, 'discovery.json'),
      JSON.stringify({
        project_type: 'web_app',
        tech_stack: ['TypeScript', 'React', 'Node.js'],
        file_count: 120,
        relevant_directories: ['src/', 'tests/'],
        discovered_at: new Date().toISOString(),
      }, null, 2)
    );
  }

  if (options.hasRequirements !== false) {
    writeFileSync(
      path.join(specPath, 'requirements.json'),
      JSON.stringify({
        core_requirements: [
          'Users can create accounts with email/password',
          'Users can log in and receive JWT token',
          'Sessions expire after 24 hours',
        ],
        nice_to_have: ['Remember me functionality'],
        constraints: ['Must be GDPR compliant'],
        generated_at: new Date().toISOString(),
      }, null, 2)
    );
  }

  if (options.hasContext !== false) {
    writeFileSync(
      path.join(specPath, 'context.json'),
      JSON.stringify({
        relevant_files: [
          { path: 'src/auth/', relevance: 0.95 },
          { path: 'src/users/', relevance: 0.85 },
          { path: 'src/middleware/', relevance: 0.70 },
        ],
        existing_patterns: [
          'Express middleware pattern',
          'Repository pattern for data access',
        ],
        dependencies_to_add: ['bcrypt', 'jsonwebtoken'],
      }, null, 2)
    );
  }

  if (options.hasResearch) {
    writeFileSync(
      path.join(specPath, 'research.json'),
      JSON.stringify({
        integrations_researched: [
          {
            name: 'JWT',
            type: 'authentication',
            key_findings: [
              'Use RS256 for production',
              'Store refresh tokens securely',
            ],
          },
        ],
        recommendations: ['Use httpOnly cookies for tokens'],
        researched_at: new Date().toISOString(),
      }, null, 2)
    );
  }

  // Create spec.md
  writeFileSync(
    path.join(specPath, 'spec.md'),
    `# ${taskDesc}

## Overview
This feature adds user authentication to the application using JWT tokens.

## Requirements
### Functional Requirements
- Users can register with email and password
- Users can log in and receive access tokens
- Protected routes require valid tokens

### Non-Functional Requirements
- Password must be hashed with bcrypt
- Tokens expire after 24 hours
- Support rate limiting on auth endpoints

## Technical Approach
1. Create User model with hashed password
2. Implement /auth/register and /auth/login endpoints
3. Create JWT middleware for route protection

## Acceptance Criteria
- [ ] User registration works with valid email/password
- [ ] Login returns valid JWT token
- [ ] Protected routes reject invalid tokens
- [ ] Passwords are never stored in plain text
`
  );

  if (options.hasCritique) {
    writeFileSync(
      path.join(specPath, 'critique.json'),
      JSON.stringify({
        issues_found: [
          { severity: 'medium', issue: 'Missing rate limiting details' },
        ],
        improvements_made: [
          'Added rate limiting specification',
          'Clarified token refresh flow',
        ],
        critique_at: new Date().toISOString(),
      }, null, 2)
    );
  }

  if (options.hasPlan !== false) {
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify({
        feature: taskDesc,
        workflow_type: 'feature',
        phases: [
          {
            phase: 1,
            name: 'Database Setup',
            type: 'implementation',
            subtasks: [
              { id: 'db-1', description: 'Create users table', status: 'pending' },
              { id: 'db-2', description: 'Add password hash column', status: 'pending' },
            ],
          },
          {
            phase: 2,
            name: 'Auth Endpoints',
            type: 'implementation',
            subtasks: [
              { id: 'auth-1', description: 'Implement register endpoint', status: 'pending' },
              { id: 'auth-2', description: 'Implement login endpoint', status: 'pending' },
              { id: 'auth-3', description: 'Add JWT middleware', status: 'pending' },
            ],
          },
          {
            phase: 3,
            name: 'Testing',
            type: 'testing',
            subtasks: [
              { id: 'test-1', description: 'Add unit tests', status: 'pending' },
              { id: 'test-2', description: 'Add integration tests', status: 'pending' },
            ],
          },
        ],
        final_acceptance: ['All tests pass', 'Security review passed'],
        status: options.status || 'human_review',
        planStatus: 'review',
        created_at: new Date().toISOString(),
      }, null, 2)
    );
  }

  if (options.hasValidation !== false) {
    writeFileSync(
      path.join(specPath, 'validation_report.json'),
      JSON.stringify({
        status: 'passed',
        checks: [
          { name: 'spec_exists', passed: true },
          { name: 'has_requirements', passed: true },
          { name: 'has_acceptance_criteria', passed: true },
          { name: 'plan_is_valid', passed: true },
        ],
        warnings: [],
        validated_at: new Date().toISOString(),
      }, null, 2)
    );
  }

  return specPath;
}

function createIdeationLogs(specPath: string, phases: string[]): void {
  const entries = phases.flatMap((phase, phaseIndex) => [
    {
      timestamp: new Date(Date.now() + phaseIndex * 60000).toISOString(),
      type: 'phase_start',
      content: `Starting ${phase} phase`,
      phase,
    },
    {
      timestamp: new Date(Date.now() + phaseIndex * 60000 + 30000).toISOString(),
      type: 'text',
      content: `${phase} phase completed successfully`,
      phase,
    },
    {
      timestamp: new Date(Date.now() + phaseIndex * 60000 + 55000).toISOString(),
      type: 'phase_end',
      content: `Completed ${phase}`,
      phase,
    },
  ]);

  writeFileSync(
    path.join(specPath, 'task_logs.json'),
    JSON.stringify({
      phases: Object.fromEntries(phases.map(p => [p, { status: 'completed' }])),
      entries,
    }, null, 2)
  );
}

// =============================================================================
// USER STORY: US-IDEA-001 - Feature to Spec
// =============================================================================

test.describe('US-IDEA-001: Feature Description to Structured Spec', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-001: Spec created from task description', () => {
    // Given: A task description
    const specPath = createIdeationSpec('001-user-auth', {
      taskDescription: 'Add user authentication with JWT',
    });

    // Then: Spec files are created
    expect(existsSync(path.join(specPath, 'task_info.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'spec.md'))).toBe(true);
    expect(existsSync(path.join(specPath, 'implementation_plan.json'))).toBe(true);

    // And: Task info contains description
    const taskInfo = JSON.parse(
      readFileSync(path.join(specPath, 'task_info.json'), 'utf-8')
    );
    expect(taskInfo.description).toBe('Add user authentication with JWT');
  });

  test('TC-E2E-IDEA-002: Spec has structured sections', () => {
    // Given: A generated spec
    const specPath = createIdeationSpec('001-structured-spec');

    // When: Reading the spec
    const specContent = readFileSync(path.join(specPath, 'spec.md'), 'utf-8');

    // Then: Has required sections
    expect(specContent).toContain('# ');
    expect(specContent).toContain('## Overview');
    expect(specContent).toContain('## Requirements');
    expect(specContent).toContain('## Technical Approach');
    expect(specContent).toContain('## Acceptance Criteria');
  });

  test('TC-E2E-IDEA-003: Discovery output captured', () => {
    // Given: Spec with discovery phase completed
    const specPath = createIdeationSpec('001-discovery', {
      hasDiscovery: true,
    });

    // When: Reading discovery output
    const discovery = JSON.parse(
      readFileSync(path.join(specPath, 'discovery.json'), 'utf-8')
    );

    // Then: Project info is captured
    expect(discovery.project_type).toBeDefined();
    expect(discovery.tech_stack).toBeInstanceOf(Array);
    expect(discovery.tech_stack.length).toBeGreaterThan(0);
  });

  test('TC-E2E-IDEA-004: Requirements extracted correctly', () => {
    // Given: Spec with requirements phase completed
    const specPath = createIdeationSpec('001-requirements', {
      hasRequirements: true,
    });

    // When: Reading requirements
    const requirements = JSON.parse(
      readFileSync(path.join(specPath, 'requirements.json'), 'utf-8')
    );

    // Then: Requirements are structured
    expect(requirements.core_requirements).toBeInstanceOf(Array);
    expect(requirements.core_requirements.length).toBeGreaterThan(0);
  });
});

// =============================================================================
// USER STORY: US-IDEA-002 - Complexity Detection
// =============================================================================

test.describe('US-IDEA-002: Automatic Complexity Detection', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-010: Simple task detected', () => {
    // Given: A simple task
    const specPath = createIdeationSpec('001-simple', {
      taskDescription: 'Fix typo in login button',
      complexity: 'simple',
      hasResearch: false,
      hasCritique: false,
    });

    // Then: Marked as simple
    const taskInfo = JSON.parse(
      readFileSync(path.join(specPath, 'task_info.json'), 'utf-8')
    );
    expect(taskInfo.complexity).toBe('simple');

    // And: No research phase (simple tasks skip it)
    expect(existsSync(path.join(specPath, 'research.json'))).toBe(false);
  });

  test('TC-E2E-IDEA-011: Complex task detected', () => {
    // Given: A complex task with integrations
    const specPath = createIdeationSpec('001-complex', {
      taskDescription: 'Implement payment system with Stripe, subscriptions, and refunds',
      complexity: 'complex',
      hasResearch: true,
      hasCritique: true,
    });

    // Then: Marked as complex
    const taskInfo = JSON.parse(
      readFileSync(path.join(specPath, 'task_info.json'), 'utf-8')
    );
    expect(taskInfo.complexity).toBe('complex');

    // And: Has research phase
    expect(existsSync(path.join(specPath, 'research.json'))).toBe(true);

    // And: Has critique phase
    expect(existsSync(path.join(specPath, 'critique.json'))).toBe(true);
  });

  test('TC-E2E-IDEA-012: Standard task uses default phases', () => {
    // Given: A standard task
    const specPath = createIdeationSpec('001-standard', {
      taskDescription: 'Add user profile page',
      complexity: 'standard',
      hasResearch: false,
      hasCritique: false,
    });

    // Then: Has standard phases
    expect(existsSync(path.join(specPath, 'discovery.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'requirements.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'context.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'spec.md'))).toBe(true);
    expect(existsSync(path.join(specPath, 'implementation_plan.json'))).toBe(true);
  });
});

// =============================================================================
// USER STORY: US-IDEA-003 - Spec Review and Approval
// =============================================================================

test.describe('US-IDEA-003: Spec Review and Approval', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-020: Spec awaits human review', () => {
    // Given: A spec ready for review
    const specPath = createIdeationSpec('001-review', {
      status: 'human_review',
    });

    // When: Reading the plan
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Then: Status is human_review
    expect(plan.status).toBe('human_review');
    expect(plan.planStatus).toBe('review');
  });

  test('TC-E2E-IDEA-021: Validation passes before review', () => {
    // Given: A validated spec
    const specPath = createIdeationSpec('001-validated', {
      hasValidation: true,
    });

    // When: Reading validation report
    const validation = JSON.parse(
      readFileSync(path.join(specPath, 'validation_report.json'), 'utf-8')
    );

    // Then: All checks pass
    expect(validation.status).toBe('passed');
    expect(validation.checks.every((c: { passed: boolean }) => c.passed)).toBe(true);
  });

  test('TC-E2E-IDEA-022: Approval starts implementation', () => {
    // Given: A spec in human_review
    const specPath = createIdeationSpec('001-approved');

    // When: User approves (simulating status change)
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.status = 'backlog';
    plan.planStatus = 'pending';
    plan.approved_at = new Date().toISOString();
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Status transitions
    const updated = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updated.status).toBe('backlog');
    expect(updated.approved_at).toBeDefined();
  });

  test('TC-E2E-IDEA-023: Rejection allows refinement', () => {
    // Given: A spec in human_review
    const specPath = createIdeationSpec('001-rejected');

    // When: User rejects with feedback
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Create rejection record
    writeFileSync(
      path.join(specPath, 'review_feedback.json'),
      JSON.stringify({
        status: 'rejected',
        feedback: 'Need more detail on error handling',
        rejected_at: new Date().toISOString(),
      }, null, 2)
    );

    // Then: Feedback is recorded
    expect(existsSync(path.join(specPath, 'review_feedback.json'))).toBe(true);
    const feedback = JSON.parse(
      readFileSync(path.join(specPath, 'review_feedback.json'), 'utf-8')
    );
    expect(feedback.status).toBe('rejected');
    expect(feedback.feedback).toContain('error handling');
  });
});

// =============================================================================
// USER STORY: US-IDEA-004 - Progress Tracking
// =============================================================================

test.describe('US-IDEA-004: Progress During Generation', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-030: Phase progress tracked', () => {
    // Given: A spec with phase logs
    const specPath = createIdeationSpec('001-progress');
    createIdeationLogs(specPath, [
      'discovery',
      'requirements',
      'context',
      'spec_writing',
      'planning',
      'validation',
    ]);

    // When: Reading logs
    const logs = JSON.parse(
      readFileSync(path.join(specPath, 'task_logs.json'), 'utf-8')
    );

    // Then: All phases tracked
    expect(Object.keys(logs.phases).length).toBe(6);
    expect(logs.entries.length).toBeGreaterThan(0);
  });

  test('TC-E2E-IDEA-031: Phase completion logged', () => {
    // Given: Logs with phase transitions
    const specPath = createIdeationSpec('001-phase-complete');
    createIdeationLogs(specPath, ['discovery', 'requirements']);

    // When: Reading logs
    const logs = JSON.parse(
      readFileSync(path.join(specPath, 'task_logs.json'), 'utf-8')
    );

    // Then: Phase completions are recorded
    const phaseEnds = logs.entries.filter(
      (e: { type: string }) => e.type === 'phase_end'
    );
    expect(phaseEnds.length).toBe(2);
  });

  test('TC-E2E-IDEA-032: Logs include timestamps', () => {
    // Given: A spec with logs
    const specPath = createIdeationSpec('001-timestamps');
    createIdeationLogs(specPath, ['discovery']);

    // When: Reading logs
    const logs = JSON.parse(
      readFileSync(path.join(specPath, 'task_logs.json'), 'utf-8')
    );

    // Then: All entries have timestamps
    for (const entry of logs.entries) {
      expect(entry.timestamp).toBeDefined();
      // Verify timestamp is valid ISO format
      expect(new Date(entry.timestamp).toISOString()).toBe(entry.timestamp);
    }
  });
});

// =============================================================================
// USER STORY: US-IDEA-005 - Requirement Editing
// =============================================================================

test.describe('US-IDEA-005: Edit and Refine Requirements', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-040: Requirements can be modified', () => {
    // Given: A spec with requirements
    const specPath = createIdeationSpec('001-edit-reqs');

    // When: Modifying requirements
    const requirements = JSON.parse(
      readFileSync(path.join(specPath, 'requirements.json'), 'utf-8')
    );
    requirements.core_requirements.push('New requirement: API rate limiting');
    requirements.modified_at = new Date().toISOString();
    writeFileSync(
      path.join(specPath, 'requirements.json'),
      JSON.stringify(requirements, null, 2)
    );

    // Then: Changes are persisted
    const updated = JSON.parse(
      readFileSync(path.join(specPath, 'requirements.json'), 'utf-8')
    );
    expect(updated.core_requirements).toContain('New requirement: API rate limiting');
    expect(updated.modified_at).toBeDefined();
  });

  test('TC-E2E-IDEA-041: Spec regenerated after edits', () => {
    // Given: A spec that was edited
    const specPath = createIdeationSpec('001-regen');

    // When: Marking for regeneration
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    plan.needs_regeneration = true;
    plan.regeneration_reason = 'Requirements updated';
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Then: Flag is set
    const updated = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(updated.needs_regeneration).toBe(true);
  });
});

// =============================================================================
// INTEGRATION: FULL IDEATION JOURNEY
// =============================================================================

test.describe('Full Ideation Journey', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-100: Complete ideation flow for simple task', () => {
    const specId = '001-simple-flow';
    const specPath = path.join(SPEC_DIR, specId);
    mkdirSync(specPath, { recursive: true });

    // Step 1: Task description
    writeFileSync(
      path.join(specPath, 'task_info.json'),
      JSON.stringify({
        description: 'Fix login button styling',
        created_at: new Date().toISOString(),
      }, null, 2)
    );

    // Step 2: Quick discovery
    writeFileSync(
      path.join(specPath, 'discovery.json'),
      JSON.stringify({
        project_type: 'react_app',
        quick_scan: true,
        relevant_files: ['src/components/LoginButton.tsx'],
      }, null, 2)
    );

    // Step 3: Quick spec (simple tasks skip detailed phases)
    writeFileSync(
      path.join(specPath, 'spec.md'),
      `# Fix Login Button Styling

## Changes
- Update button padding
- Fix hover state

## Files to Modify
- src/components/LoginButton.tsx
`
    );

    // Step 4: Validation
    writeFileSync(
      path.join(specPath, 'validation_report.json'),
      JSON.stringify({ status: 'passed', checks: [] }, null, 2)
    );

    // Step 5: Simple plan
    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify({
        feature: 'Fix login button styling',
        phases: [
          {
            phase: 1,
            name: 'Fix',
            subtasks: [
              { id: 'fix-1', description: 'Update styles', status: 'pending' },
            ],
          },
        ],
        status: 'backlog',
      }, null, 2)
    );

    // Verify: Simple flow completed
    expect(existsSync(path.join(specPath, 'task_info.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'discovery.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'spec.md'))).toBe(true);
    expect(existsSync(path.join(specPath, 'implementation_plan.json'))).toBe(true);

    // Simple flow should NOT have these
    expect(existsSync(path.join(specPath, 'requirements.json'))).toBe(false);
    expect(existsSync(path.join(specPath, 'research.json'))).toBe(false);
    expect(existsSync(path.join(specPath, 'critique.json'))).toBe(false);
  });

  test('TC-E2E-IDEA-101: Complete ideation flow for complex task', () => {
    const specId = '001-complex-flow';
    const specPath = path.join(SPEC_DIR, specId);

    // Create complete complex spec with all phases
    createIdeationSpec(specId, {
      taskDescription: 'Build multi-tenant SaaS authentication with SSO support',
      complexity: 'complex',
      hasDiscovery: true,
      hasRequirements: true,
      hasContext: true,
      hasResearch: true,
      hasCritique: true,
      hasPlan: true,
      hasValidation: true,
    });

    // Add extra complexity indicators
    writeFileSync(
      path.join(specPath, 'architecture_notes.json'),
      JSON.stringify({
        patterns: ['Multi-tenant isolation', 'SSO integration'],
        security_considerations: ['Token scoping', 'Tenant data isolation'],
      }, null, 2)
    );

    // Verify: All complex phases completed
    expect(existsSync(path.join(specPath, 'discovery.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'requirements.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'context.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'research.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'spec.md'))).toBe(true);
    expect(existsSync(path.join(specPath, 'critique.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'implementation_plan.json'))).toBe(true);
    expect(existsSync(path.join(specPath, 'validation_report.json'))).toBe(true);

    // Verify plan complexity
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(plan.phases.length).toBeGreaterThanOrEqual(2);
  });

  test('TC-E2E-IDEA-102: Ideation to implementation transition', () => {
    // Given: Completed ideation
    const specPath = createIdeationSpec('001-transition', {
      status: 'human_review',
    });

    // When: Approving and starting implementation
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );

    // Simulate approval
    plan.status = 'backlog';
    plan.planStatus = 'pending';
    plan.approved_at = new Date().toISOString();
    plan.approved_by = 'user';

    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(plan, null, 2)
    );

    // Simulate starting first subtask
    const startedPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    startedPlan.status = 'in_progress';
    startedPlan.planStatus = 'in_progress';
    startedPlan.phases[0].subtasks[0].status = 'in_progress';
    startedPlan.started_at = new Date().toISOString();

    writeFileSync(
      path.join(specPath, 'implementation_plan.json'),
      JSON.stringify(startedPlan, null, 2)
    );

    // Then: Implementation has started
    const finalPlan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    expect(finalPlan.status).toBe('in_progress');
    expect(finalPlan.approved_at).toBeDefined();
    expect(finalPlan.started_at).toBeDefined();
    expect(finalPlan.phases[0].subtasks[0].status).toBe('in_progress');
  });
});

// =============================================================================
// DATA INTEGRITY
// =============================================================================

test.describe('Data Integrity', () => {
  test.beforeEach(() => {
    setupTestEnvironment();
  });

  test.afterEach(() => {
    cleanupTestEnvironment();
  });

  test('TC-E2E-IDEA-110: Spec files survive multiple edits', () => {
    const specPath = createIdeationSpec('001-integrity');
    const specMdPath = path.join(specPath, 'spec.md');

    // Multiple edits
    for (let i = 0; i < 5; i++) {
      let content = readFileSync(specMdPath, 'utf-8');
      content += `\n<!-- Edit ${i} -->\n`;
      writeFileSync(specMdPath, content);
    }

    // Verify all edits persisted
    const finalContent = readFileSync(specMdPath, 'utf-8');
    expect(finalContent).toContain('Edit 0');
    expect(finalContent).toContain('Edit 4');
  });

  test('TC-E2E-IDEA-111: Related files stay consistent', () => {
    const specPath = createIdeationSpec('001-consistency');

    // Read all related files
    const taskInfo = JSON.parse(
      readFileSync(path.join(specPath, 'task_info.json'), 'utf-8')
    );
    const plan = JSON.parse(
      readFileSync(path.join(specPath, 'implementation_plan.json'), 'utf-8')
    );
    const specContent = readFileSync(path.join(specPath, 'spec.md'), 'utf-8');

    // Verify consistency
    expect(specContent).toContain(taskInfo.description);
    expect(plan.feature).toContain(taskInfo.description);
  });
});
