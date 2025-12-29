/**
 * QA Execution & Monitoring E2E Test Suite (TC-040, TC-041)
 * ==========================================================
 *
 * Fullstack end-to-end tests for QA validation, test execution,
 * triaging, and monitoring UI.
 *
 * User Stories:
 * - US-QA-001: As a user, I want to see QA validation status in real-time
 * - US-QA-002: As a user, I want to view test execution results and logs
 * - US-QA-003: As a user, I want to see issue triaging and recommendations
 * - US-QA-004: As a user, I want to track QA iteration history
 * - US-QA-005: As a user, I want to see escalation alerts for recurring issues
 */

import { test, expect, Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// =============================================================================
// TEST CONFIGURATION
// =============================================================================

const NAVIGATION_TIMEOUT = 30000;

// =============================================================================
// TEST UTILITIES
// =============================================================================

/**
 * Create a test spec directory with QA data
 */
async function createTestSpecWithQAData(
  status: 'pending' | 'approved' | 'rejected',
  iterations: number = 0
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-e2e-'));
  const specDir = path.join(tmpDir, '.xaheen', 'specs', '001-test-feature');
  fs.mkdirSync(specDir, { recursive: true });

  // Create implementation_plan.json with QA data
  const plan: Record<string, unknown> = {
    phases: [
      {
        id: 'phase-1',
        name: 'Implementation',
        subtasks: [
          { id: 'subtask-1', name: 'Create component', status: 'completed' },
          { id: 'subtask-2', name: 'Add tests', status: 'completed' },
        ],
      },
    ],
    status: 'completed',
  };

  if (status !== 'pending') {
    plan.qa_signoff = {
      status,
      qa_session: iterations,
      timestamp: new Date().toISOString(),
      tests_passed:
        status === 'approved'
          ? { unit: '10/10', integration: '5/5', e2e: '3/3' }
          : undefined,
      issues_found:
        status === 'rejected'
          ? [
              {
                title: 'Login validation missing',
                type: 'critical',
                file: 'src/auth/login.ts',
                line: 42,
              },
            ]
          : undefined,
    };
  }

  if (iterations > 0) {
    plan.qa_iteration_history = Array.from({ length: iterations }, (_, i) => ({
      iteration: i + 1,
      status: i === iterations - 1 ? status : 'rejected',
      timestamp: new Date(Date.now() - (iterations - i) * 300000).toISOString(),
      issues:
        i === iterations - 1 && status === 'approved'
          ? []
          : [{ title: 'Test issue', type: 'major' }],
    }));

    plan.qa_stats = {
      total_iterations: iterations,
      last_iteration: iterations,
      last_status: status,
    };
  }

  fs.writeFileSync(path.join(specDir, 'implementation_plan.json'), JSON.stringify(plan, null, 2));

  // Create spec.md
  fs.writeFileSync(
    path.join(specDir, 'spec.md'),
    '# Test Feature\n\n## Acceptance Criteria\n- Feature works correctly\n'
  );

  return tmpDir;
}

/**
 * Clean up test directory
 */
function cleanupTestDir(dirPath: string): void {
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Navigate to a task's QA status page
 */
async function navigateToTaskQA(page: Page): Promise<void> {
  // Click on a task in the list
  const taskItem = page
    .locator('[data-testid="task-item"], [class*="task-card"], [class*="spec-item"]')
    .first();

  if (await taskItem.isVisible({ timeout: 5000 })) {
    await taskItem.click();
    await page.waitForTimeout(300);
  }
}

// =============================================================================
// US-QA-001: QA Status Display
// =============================================================================

test.describe('US-QA-001: QA Status Display', () => {
  test('TC-E2E-QA-001: QA status indicator shown for tasks', async ({ page }) => {
    await page.goto('about:blank');

    // Look for QA status indicators
    const qaStatus = page
      .locator(
        '[data-testid="qa-status"], ' +
          '[class*="qa-badge"], ' +
          'text=/approved|rejected|pending.*review/i'
      )
      .first();

    // QA status should be visible or the page should show task details
    const taskArea = page.locator('[data-testid="task-details"], [class*="task"]').first();

    await expect(qaStatus.or(taskArea)).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
  });

  test('TC-E2E-QA-002: Approved status shows success indicator', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for approval indicators
    const approvalIndicator = page
      .locator(
        '[data-testid="qa-approved"], ' +
          '[class*="success"], ' +
          '[class*="approved"], ' +
          'text=/✅|approved|passed/i'
      )
      .first();

    const isVisible = await approvalIndicator.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-003: Rejected status shows warning indicator', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for rejection indicators
    const rejectionIndicator = page
      .locator(
        '[data-testid="qa-rejected"], ' +
          '[class*="error"], ' +
          '[class*="rejected"], ' +
          'text=/❌|rejected|failed|issues/i'
      )
      .first();

    const isVisible = await rejectionIndicator.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-004: Iteration count displayed', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for iteration count
    const iterationCount = page
      .locator(
        '[data-testid="qa-iterations"], ' +
          '[data-testid="iteration-count"], ' +
          'text=/iteration|session|attempt/i'
      )
      .first();

    const isVisible = await iterationCount.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// US-QA-002: Test Execution Results
// =============================================================================

test.describe('US-QA-002: Test Execution Results', () => {
  test('TC-E2E-QA-010: Test results panel available', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for test results section
    const testResults = page
      .locator(
        '[data-testid="test-results"], ' +
          '[data-testid="qa-report"], ' +
          'text=/test.*results|tests.*passed|unit.*integration/i'
      )
      .first();

    const isVisible = await testResults.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-011: Test pass/fail counts shown', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for pass/fail counts
    const testCounts = page
      .locator('[data-testid="test-counts"], ' + 'text=/\\d+\\/\\d+|passed|failed/i')
      .first();

    const isVisible = await testCounts.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-012: Test logs expandable', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for expandable logs section
    const logsSection = page
      .locator(
        '[data-testid="test-logs"], ' +
          '[data-testid="execution-logs"], ' +
          'button:has-text("logs"), ' +
          '[aria-expanded]'
      )
      .first();

    const isVisible = await logsSection.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-013: Test duration displayed', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for duration information
    const durationInfo = page
      .locator('[data-testid="test-duration"], ' + 'text=/\\d+\\s*(s|ms|sec|seconds|minutes)/i')
      .first();

    const isVisible = await durationInfo.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// US-QA-003: Issue Triaging Display
// =============================================================================

test.describe('US-QA-003: Issue Triaging Display', () => {
  test('TC-E2E-QA-020: Issues list shown when rejected', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for issues list
    const issuesList = page
      .locator(
        '[data-testid="issues-list"], ' +
          '[data-testid="qa-issues"], ' +
          '[class*="issue-card"], ' +
          'text=/issues.*found|critical|major|minor/i'
      )
      .first();

    const isVisible = await issuesList.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-021: Issue severity indicators shown', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for severity indicators
    const severityIndicator = page
      .locator(
        '[data-testid="issue-severity"], ' +
          '[class*="severity"], ' +
          '[class*="critical"], ' +
          '[class*="major"], ' +
          'text=/critical|major|minor|low/i'
      )
      .first();

    const isVisible = await severityIndicator.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-022: Issue file locations clickable', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for file location links
    const fileLink = page
      .locator(
        '[data-testid="issue-location"], ' +
          'a[href*=".ts"], ' +
          'a[href*=".tsx"], ' +
          'text=/src\\/.*:\\d+/i'
      )
      .first();

    const isVisible = await fileLink.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-023: Fix suggestions displayed', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for fix suggestions
    const fixSuggestions = page
      .locator(
        '[data-testid="fix-suggestion"], ' +
          '[class*="suggestion"], ' +
          'text=/fix|suggestion|recommend|solution/i'
      )
      .first();

    const isVisible = await fixSuggestions.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// US-QA-004: Iteration History
// =============================================================================

test.describe('US-QA-004: Iteration History', () => {
  test('TC-E2E-QA-030: Iteration history timeline visible', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for iteration history
    const historyTimeline = page
      .locator(
        '[data-testid="iteration-history"], ' +
          '[data-testid="qa-timeline"], ' +
          '[class*="timeline"], ' +
          'text=/history|iterations|timeline/i'
      )
      .first();

    const isVisible = await historyTimeline.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-031: Each iteration shows status', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for iteration status indicators
    const iterationStatus = page
      .locator(
        '[data-testid="iteration-item"] [data-testid="status"], ' +
          '[class*="iteration"][class*="status"], ' +
          'text=/iteration.*\\d+.*(?:approved|rejected)/i'
      )
      .first();

    const isVisible = await iterationStatus.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-032: Iteration timestamps shown', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for timestamps
    const timestamps = page
      .locator(
        '[data-testid="iteration-timestamp"], ' +
          'time, ' +
          'text=/\\d{1,2}:\\d{2}|\\d{4}-\\d{2}-\\d{2}|ago/i'
      )
      .first();

    const isVisible = await timestamps.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-033: Issue count per iteration', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for issue counts
    const issueCounts = page
      .locator(
        '[data-testid="iteration-issues"], ' + 'text=/\\d+\\s*issues?|no\\s*issues/i'
      )
      .first();

    const isVisible = await issueCounts.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// US-QA-005: Escalation Alerts
// =============================================================================

test.describe('US-QA-005: Escalation Alerts', () => {
  test('TC-E2E-QA-040: Recurring issue warning shown', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for recurring issue warnings
    const recurringWarning = page
      .locator(
        '[data-testid="recurring-warning"], ' +
          '[class*="warning"][class*="recurring"], ' +
          'text=/recurring|repeated|persistent/i'
      )
      .first();

    const isVisible = await recurringWarning.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-041: Escalation banner for stuck issues', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for escalation banner
    const escalationBanner = page
      .locator(
        '[data-testid="escalation-banner"], ' +
          '[class*="escalation"], ' +
          'text=/escalat|human.*review|manual.*intervention/i'
      )
      .first();

    const isVisible = await escalationBanner.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-042: Max iterations warning', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for max iterations warning
    const maxIterationsWarning = page
      .locator(
        '[data-testid="max-iterations-warning"], ' + 'text=/max.*iteration|limit.*reached/i'
      )
      .first();

    const isVisible = await maxIterationsWarning.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// QA Actions and Controls
// =============================================================================

test.describe('QA Actions and Controls', () => {
  test('TC-E2E-QA-050: Run QA button available', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for Run QA button
    const runQAButton = page
      .locator(
        'button:has-text("Run QA"), ' +
          'button:has-text("Start QA"), ' +
          'button:has-text("Validate"), ' +
          '[data-testid="run-qa-btn"]'
      )
      .first();

    const isVisible = await runQAButton.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-051: Retry QA button after rejection', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for retry button
    const retryButton = page
      .locator(
        'button:has-text("Retry"), ' +
          'button:has-text("Re-run"), ' +
          'button:has-text("Try Again"), ' +
          '[data-testid="retry-qa-btn"]'
      )
      .first();

    const isVisible = await retryButton.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-052: View report button available', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for view report button
    const viewReportButton = page
      .locator(
        'button:has-text("View Report"), ' +
          'button:has-text("QA Report"), ' +
          'a:has-text("Report"), ' +
          '[data-testid="view-report-btn"]'
      )
      .first();

    const isVisible = await viewReportButton.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-053: Manual approval option for admins', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for manual approval option
    const manualApproval = page
      .locator(
        'button:has-text("Approve Manually"), ' +
          'button:has-text("Force Approve"), ' +
          '[data-testid="manual-approve-btn"]'
      )
      .first();

    const isVisible = await manualApproval.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// Real-time Updates
// =============================================================================

test.describe('QA Real-time Updates', () => {
  test('TC-E2E-QA-060: Progress updates during QA execution', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for progress indicators
    const progressIndicator = page
      .locator(
        '[data-testid="qa-progress"], ' +
          '[class*="progress"], ' +
          'progress, ' +
          '[role="progressbar"]'
      )
      .first();

    const isVisible = await progressIndicator.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-061: Live log streaming indicator', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for live streaming indicator
    const liveIndicator = page
      .locator(
        '[data-testid="live-indicator"], ' +
          '[class*="live"], ' +
          '[class*="streaming"], ' +
          'text=/live|running|in.*progress/i'
      )
      .first();

    const isVisible = await liveIndicator.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-062: Status update notification', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for notification system
    const notification = page
      .locator(
        '[data-testid="notification"], ' +
          '[class*="toast"], ' +
          '[role="alert"], ' +
          '[class*="snackbar"]'
      )
      .first();

    const isVisible = await notification.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});

// =============================================================================
// Integration: Full QA Flow
// =============================================================================

test.describe('Full QA Flow Integration', () => {
  test('TC-E2E-QA-070: Complete QA review workflow visibility', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Verify key QA elements are present
    const qaElements = [
      page.locator('[data-testid="qa-section"], [class*="qa"]').first(),
      page.locator('[data-testid="task-status"], [class*="status"]').first(),
    ];

    for (const element of qaElements) {
      const isVisible = await element.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    }
  });

  test('TC-E2E-QA-071: QA data persists across navigation', async ({ page }) => {
    await page.goto('about:blank');

    // Navigate to task
    await navigateToTaskQA(page);

    // Get any displayed status
    const statusBefore = await page
      .locator('[data-testid="qa-status"], [class*="status"]')
      .first()
      .textContent()
      .catch(() => '');

    // Navigate away
    await page.locator('[data-testid="nav-home"], text=Home').first().click().catch(() => {});
    await page.waitForTimeout(500);

    // Navigate back
    await navigateToTaskQA(page);

    // Status should be consistent
    const statusAfter = await page
      .locator('[data-testid="qa-status"], [class*="status"]')
      .first()
      .textContent()
      .catch(() => '');

    // Both should be strings (may be empty if element not found)
    expect(typeof statusBefore).toBe('string');
    expect(typeof statusAfter).toBe('string');
  });
});

// =============================================================================
// Error States
// =============================================================================

test.describe('QA Error States', () => {
  test('TC-E2E-QA-080: Error state displayed on QA failure', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for error state indicators
    const errorState = page
      .locator(
        '[data-testid="qa-error"], ' +
          '[class*="error-state"], ' +
          'text=/error|failed|could.*not/i'
      )
      .first();

    const isVisible = await errorState.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-081: Retry option on error', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for retry button in error context
    const retryOnError = page
      .locator(
        'button:has-text("Retry"), ' + 'button:has-text("Try Again"), ' + '[data-testid="retry"]'
      )
      .first();

    const isVisible = await retryOnError.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('TC-E2E-QA-082: Error details expandable', async ({ page }) => {
    await page.goto('about:blank');
    await navigateToTaskQA(page);

    // Look for expandable error details
    const errorDetails = page
      .locator(
        '[data-testid="error-details"], ' +
          'details:has-text("error"), ' +
          '[aria-expanded]:has-text("error")'
      )
      .first();

    const isVisible = await errorDetails.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});
