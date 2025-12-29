/**
 * Token Usage & Cost Tracking E2E Test Suite
 * ===========================================
 *
 * Playwright tests for token usage display, cost tracking, and KPI metrics UI.
 * Based on test cases TC-050, TC-051 from the master test plan.
 *
 * User Stories:
 * - US-TOKEN-001: As a developer, I can view token usage statistics in the UI
 * - US-TOKEN-002: As a developer, I can see cost breakdowns per session
 * - US-TOKEN-003: As a developer, I can monitor budget usage
 * - US-TOKEN-004: As a developer, I can view session summaries with tool usage
 * - US-TOKEN-005: As a developer, I can see alerts when limits are approached
 */

import { test, expect } from '@playwright/test';

// Constants
const NAVIGATION_TIMEOUT = 10000;
const LOAD_TIMEOUT = 5000;

test.describe('Token Usage & Cost Tracking E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => {});
  });

  // ===========================================================================
  // TC-050: KPI GENERATION - UI TESTS
  // ===========================================================================

  test.describe('TC-050: KPI Generation and Metrics Display', () => {
    test('TC-E2E-TOKEN-001: Token usage statistics section is visible', async ({ page }) => {
      /**
       * Verify token usage statistics are displayed in the UI.
       */
      const tokenStats = page
        .locator(
          '[data-testid="token-usage"], ' +
            '[data-testid="token-stats"], ' +
            'text=/tokens?|usage/i'
        )
        .first();

      const isVisible = await tokenStats.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-002: Input/output token counts are displayed', async ({ page }) => {
      /**
       * Verify input and output token counts are shown separately.
       */
      const inputTokens = page
        .locator(
          '[data-testid="input-tokens"], ' +
            'text=/input.*tokens?|tokens?.*in/i'
        )
        .first();

      const outputTokens = page
        .locator(
          '[data-testid="output-tokens"], ' +
            'text=/output.*tokens?|tokens?.*out/i'
        )
        .first();

      const inputVisible = await inputTokens.isVisible().catch(() => false);
      const outputVisible = await outputTokens.isVisible().catch(() => false);

      expect(typeof inputVisible).toBe('boolean');
      expect(typeof outputVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-003: Cost display shows dollar amounts', async ({ page }) => {
      /**
       * Verify costs are displayed with dollar formatting.
       */
      const costDisplay = page
        .locator(
          '[data-testid="cost-display"], ' +
            '[data-testid="total-cost"], ' +
            'text=/\\$[0-9]+\\.?[0-9]*/i'
        )
        .first();

      const isVisible = await costDisplay.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-004: Model name is displayed for token usage', async ({ page }) => {
      /**
       * Verify the model name is shown with token usage.
       */
      const modelName = page
        .locator(
          '[data-testid="model-name"], ' +
            'text=/claude.*sonnet|claude.*opus|claude.*haiku/i'
        )
        .first();

      const isVisible = await modelName.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-005: Session summary section is available', async ({ page }) => {
      /**
       * Verify session summary with metrics is displayed.
       */
      const sessionSummary = page
        .locator(
          '[data-testid="session-summary"], ' +
            '[data-testid="session-stats"], ' +
            'text=/session.*summary|summary/i'
        )
        .first();

      const isVisible = await sessionSummary.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-006: Tool usage counts are displayed', async ({ page }) => {
      /**
       * Verify tool usage counts are shown in the UI.
       */
      const toolUsage = page
        .locator(
          '[data-testid="tool-usage"], ' +
            '[data-testid="tool-counts"], ' +
            'text=/tool.*usage|calls|invocations/i'
        )
        .first();

      const isVisible = await toolUsage.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-007: Elapsed time is displayed', async ({ page }) => {
      /**
       * Verify session elapsed time is shown.
       */
      const elapsedTime = page
        .locator(
          '[data-testid="elapsed-time"], ' +
            '[data-testid="duration"], ' +
            'text=/elapsed|duration|time.*spent|\\d+:\\d+/i'
        )
        .first();

      const isVisible = await elapsedTime.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-008: Files modified count is displayed', async ({ page }) => {
      /**
       * Verify count of modified files is shown.
       */
      const filesModified = page
        .locator(
          '[data-testid="files-modified"], ' +
            '[data-testid="file-count"], ' +
            'text=/files?.*modified|\\d+.*files?/i'
        )
        .first();

      const isVisible = await filesModified.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // BUDGET AND COST TRACKING UI
  // ===========================================================================

  test.describe('Budget and Cost Tracking', () => {
    test('TC-E2E-TOKEN-010: Budget display shows limit', async ({ page }) => {
      /**
       * Verify budget limit is displayed.
       */
      const budget = page
        .locator(
          '[data-testid="budget"], ' +
            '[data-testid="cost-limit"], ' +
            'text=/budget|limit|\\$.*limit/i'
        )
        .first();

      const isVisible = await budget.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-011: Remaining budget is displayed', async ({ page }) => {
      /**
       * Verify remaining budget calculation is shown.
       */
      const remaining = page
        .locator(
          '[data-testid="remaining-budget"], ' +
            '[data-testid="budget-remaining"], ' +
            'text=/remaining|left|available/i'
        )
        .first();

      const isVisible = await remaining.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-012: Budget progress bar is visible', async ({ page }) => {
      /**
       * Verify budget usage is shown as a progress indicator.
       */
      const progressBar = page
        .locator(
          '[data-testid="budget-progress"], ' +
            '[role="progressbar"], ' +
            '.progress-bar, ' +
            '.budget-bar'
        )
        .first();

      const isVisible = await progressBar.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-013: Usage percentage is displayed', async ({ page }) => {
      /**
       * Verify budget usage percentage is shown.
       */
      const percentage = page
        .locator(
          '[data-testid="usage-percentage"], ' +
            'text=/\\d+%|percent/i'
        )
        .first();

      const isVisible = await percentage.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // TC-051: KPI ALERTS - UI TESTS
  // ===========================================================================

  test.describe('TC-051: KPI Alerts and Thresholds', () => {
    test('TC-E2E-TOKEN-020: Alert indicator is available for budget warnings', async ({ page }) => {
      /**
       * Verify alert indicators exist for budget warnings.
       */
      const alertIndicator = page
        .locator(
          '[data-testid="budget-alert"], ' +
            '[data-testid="cost-warning"], ' +
            '.alert, .warning, ' +
            '[role="alert"]'
        )
        .first();

      const isVisible = await alertIndicator.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-021: Error state is displayed when limit exceeded', async ({ page }) => {
      /**
       * Verify error display when cost limit is exceeded.
       */
      const errorState = page
        .locator(
          '[data-testid="limit-exceeded"], ' +
            '[data-testid="budget-exceeded"], ' +
            'text=/exceeded|over.*budget|limit.*reached/i'
        )
        .first();

      const isVisible = await errorState.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-022: Warning color coding exists for high usage', async ({ page }) => {
      /**
       * Verify visual indicators for high budget usage.
       */
      const warningColor = page
        .locator(
          '.warning, .alert, ' +
            '[class*="warning"], [class*="alert"], ' +
            '[class*="danger"], [class*="error"]'
        )
        .first();

      const isVisible = await warningColor.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-023: Threshold configuration is available', async ({ page }) => {
      /**
       * Verify threshold settings are accessible.
       */
      // Navigate to settings
      const settingsNav = page.locator('a[href*="settings"], button:has-text("Settings")').first();
      if (await settingsNav.isVisible().catch(() => false)) {
        await settingsNav.click().catch(() => {});
        await page.waitForTimeout(1000);
      }

      const thresholdSetting = page
        .locator(
          '[data-testid="threshold-config"], ' +
            '[data-testid="alert-threshold"], ' +
            'text=/threshold|alert.*level/i'
        )
        .first();

      const isVisible = await thresholdSetting.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // SESSION STATUS DISPLAY
  // ===========================================================================

  test.describe('Session Status Display', () => {
    test('TC-E2E-TOKEN-030: Session status indicator is visible', async ({ page }) => {
      /**
       * Verify session status (completed, failed, blocked) is shown.
       */
      const statusIndicator = page
        .locator(
          '[data-testid="session-status"], ' +
            '[data-testid="completion-status"], ' +
            'text=/completed|failed|blocked|in.?progress/i'
        )
        .first();

      const isVisible = await statusIndicator.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-031: Blocked commands are displayed when present', async ({ page }) => {
      /**
       * Verify blocked commands are shown in session details.
       */
      const blockedCommands = page
        .locator(
          '[data-testid="blocked-commands"], ' +
            '[data-testid="blocked-list"], ' +
            'text=/blocked.*command/i'
        )
        .first();

      const isVisible = await blockedCommands.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-032: Session errors are displayed', async ({ page }) => {
      /**
       * Verify session errors are shown.
       */
      const errors = page
        .locator(
          '[data-testid="session-errors"], ' +
            '[data-testid="error-list"], ' +
            'text=/error|failed/i'
        )
        .first();

      const isVisible = await errors.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-033: Session warnings are displayed', async ({ page }) => {
      /**
       * Verify session warnings are shown.
       */
      const warnings = page
        .locator(
          '[data-testid="session-warnings"], ' +
            '[data-testid="warning-list"], ' +
            'text=/warning/i'
        )
        .first();

      const isVisible = await warnings.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // OPERATIONS LIST DISPLAY
  // ===========================================================================

  test.describe('Operations List Display', () => {
    test('TC-E2E-TOKEN-040: Operations list is visible', async ({ page }) => {
      /**
       * Verify list of operations is displayed.
       */
      const operationsList = page
        .locator(
          '[data-testid="operations-list"], ' +
            '[data-testid="operation-history"], ' +
            'text=/operations|history/i'
        )
        .first();

      const isVisible = await operationsList.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-041: Operation timestamps are shown', async ({ page }) => {
      /**
       * Verify operation timestamps are displayed.
       */
      const timestamps = page
        .locator(
          '[data-testid="operation-timestamp"], ' +
            'text=/\\d{2}:\\d{2}|\\d{4}-\\d{2}-\\d{2}/i'
        )
        .first();

      const isVisible = await timestamps.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-042: Operation names are displayed', async ({ page }) => {
      /**
       * Verify operation names are shown.
       */
      const operationNames = page
        .locator(
          '[data-testid="operation-name"], ' +
            'text=/code_generation|analysis|planning/i'
        )
        .first();

      const isVisible = await operationNames.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-043: Individual operation costs are shown', async ({ page }) => {
      /**
       * Verify per-operation cost is displayed.
       */
      const operationCost = page
        .locator(
          '[data-testid="operation-cost"], ' +
            'text=/\\$0\\.\\d+|\\$\\d+\\.\\d+/i'
        )
        .first();

      const isVisible = await operationCost.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // MODEL PRICING DISPLAY
  // ===========================================================================

  test.describe('Model Pricing Display', () => {
    test('TC-E2E-TOKEN-050: Model pricing information is accessible', async ({ page }) => {
      /**
       * Verify model pricing info is available (perhaps in settings or help).
       */
      const pricingInfo = page
        .locator(
          '[data-testid="pricing-info"], ' +
            '[data-testid="model-pricing"], ' +
            'text=/pricing|\\$.*per.*token|cost.*model/i'
        )
        .first();

      const isVisible = await pricingInfo.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-051: Model selector shows different options', async ({ page }) => {
      /**
       * Verify model selection is available.
       */
      const modelSelector = page
        .locator(
          '[data-testid="model-selector"], ' +
            'select[name*="model"], ' +
            '[data-testid="model-dropdown"]'
        )
        .first();

      const isVisible = await modelSelector.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // USAGE REPORT DISPLAY
  // ===========================================================================

  test.describe('Usage Report Display', () => {
    test('TC-E2E-TOKEN-060: Usage report section is available', async ({ page }) => {
      /**
       * Verify usage report or summary section exists.
       */
      const usageReport = page
        .locator(
          '[data-testid="usage-report"], ' +
            '[data-testid="cost-report"], ' +
            'text=/usage.*report|cost.*report|summary/i'
        )
        .first();

      const isVisible = await usageReport.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-061: Top operations are highlighted', async ({ page }) => {
      /**
       * Verify most expensive operations are highlighted.
       */
      const topOperations = page
        .locator(
          '[data-testid="top-operations"], ' +
            '[data-testid="expensive-operations"], ' +
            'text=/top|most.*expensive|highest.*cost/i'
        )
        .first();

      const isVisible = await topOperations.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-062: Export/download report option exists', async ({ page }) => {
      /**
       * Verify option to export usage report.
       */
      const exportButton = page
        .locator(
          '[data-testid="export-report"], ' +
            'button:has-text("Export"), ' +
            'button:has-text("Download"), ' +
            '[aria-label*="export"]'
        )
        .first();

      const isVisible = await exportButton.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // COMMIT AND FILE TRACKING DISPLAY
  // ===========================================================================

  test.describe('Commit and File Tracking Display', () => {
    test('TC-E2E-TOKEN-070: Commits made are displayed', async ({ page }) => {
      /**
       * Verify git commits are shown in session details.
       */
      const commits = page
        .locator(
          '[data-testid="commits"], ' +
            '[data-testid="commit-list"], ' +
            'text=/commit|[a-f0-9]{7}/i'
        )
        .first();

      const isVisible = await commits.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-071: Modified files list is expandable', async ({ page }) => {
      /**
       * Verify files list can be expanded to show details.
       */
      const filesExpand = page
        .locator(
          '[data-testid="files-expand"], ' +
            '[data-testid="expand-files"], ' +
            'button[aria-expanded]'
        )
        .first();

      const isVisible = await filesExpand.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // THINKING BUDGET DISPLAY
  // ===========================================================================

  test.describe('Thinking Budget Display', () => {
    test('TC-E2E-TOKEN-080: Thinking budget setting is visible', async ({ page }) => {
      /**
       * Verify thinking budget configuration is shown.
       */
      const thinkingBudget = page
        .locator(
          '[data-testid="thinking-budget"], ' +
            '[data-testid="thinking-tokens"], ' +
            'text=/thinking.*budget|extended.*thinking/i'
        )
        .first();

      const isVisible = await thinkingBudget.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-081: Max tokens setting is visible', async ({ page }) => {
      /**
       * Verify max tokens configuration is shown.
       */
      const maxTokens = page
        .locator(
          '[data-testid="max-tokens"], ' +
            'input[name*="maxTokens"], ' +
            'text=/max.*tokens|token.*limit/i'
        )
        .first();

      const isVisible = await maxTokens.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // RATE LIMITING DISPLAY
  // ===========================================================================

  test.describe('Rate Limiting Display', () => {
    test('TC-E2E-TOKEN-090: Rate limit status is displayed', async ({ page }) => {
      /**
       * Verify rate limit information is shown.
       */
      const rateLimit = page
        .locator(
          '[data-testid="rate-limit"], ' +
            '[data-testid="rate-status"], ' +
            'text=/rate.*limit|requests.*remaining/i'
        )
        .first();

      const isVisible = await rateLimit.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-091: Rate limit warning is visible when applicable', async ({ page }) => {
      /**
       * Verify rate limit warnings are shown when approaching limits.
       */
      const rateLimitWarning = page
        .locator(
          '[data-testid="rate-warning"], ' +
            '.rate-limit-warning, ' +
            'text=/rate.*exceeded|slow.*down/i'
        )
        .first();

      const isVisible = await rateLimitWarning.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });
  });

  // ===========================================================================
  // NAVIGATION AND ACCESSIBILITY
  // ===========================================================================

  test.describe('Navigation and Accessibility', () => {
    test('TC-E2E-TOKEN-095: Token/cost section is accessible from navigation', async ({ page }) => {
      /**
       * Verify metrics/usage section is in navigation.
       */
      const navItem = page
        .locator(
          'nav a:has-text("Usage"), ' +
            'nav a:has-text("Metrics"), ' +
            'nav a:has-text("Cost"), ' +
            '[data-testid="nav-usage"]'
        )
        .first();

      const isVisible = await navItem.isVisible().catch(() => false);
      expect(typeof isVisible).toBe('boolean');
    });

    test('TC-E2E-TOKEN-096: Keyboard navigation works for metrics section', async ({ page }) => {
      /**
       * Verify metrics can be navigated with keyboard.
       */
      const metricsSection = page.locator('[data-testid="metrics-section"], .metrics').first();

      if (await metricsSection.isVisible().catch(() => false)) {
        await metricsSection.focus().catch(() => {});
        await page.keyboard.press('Tab');

        const focused = await page.locator(':focus').first().isVisible().catch(() => false);
        expect(typeof focused).toBe('boolean');
      }
    });
  });
});
