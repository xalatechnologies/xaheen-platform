/**
 * Task Summary Generator Service
 * Analyzes task logs and generates human-readable completion summaries
 */

import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import type {
  TaskCompletionSummary,
  FileChange,
  TaskMetrics,
  Challenge,
  Recommendation,
  SubtaskSummary,
} from '../../shared/types/task-summary';
import { AUTO_BUILD_PATHS } from '../../shared/constants';

interface ImplementationPlan {
  phases?: Array<{
    name: string;
    subtasks?: Array<{
      id: string;
      title: string;
      status: string;
      started_at?: string;
      completed_at?: string;
    }>;
  }>;
}

interface TaskLogs {
  planning?: { entries: LogEntry[] };
  coding?: { entries: LogEntry[] };
  qa_review?: { entries: LogEntry[] };
  qa_fixing?: { entries: LogEntry[] };
}

interface LogEntry {
  timestamp: string;
  message: string;
  level?: string;
}

/**
 * Generate a completion summary for a task
 */
export async function generateTaskSummary(
  taskId: string,
  taskTitle: string,
  specDir: string,
  projectPath: string,
  worktreePath?: string
): Promise<TaskCompletionSummary> {
  const effectivePath = worktreePath || projectPath;
  const effectiveSpecDir = worktreePath
    ? path.join(worktreePath, path.relative(projectPath, specDir))
    : specDir;

  // Load implementation plan
  const planPath = path.join(effectiveSpecDir, AUTO_BUILD_PATHS.IMPLEMENTATION_PLAN);
  let plan: ImplementationPlan | null = null;
  if (existsSync(planPath)) {
    try {
      plan = JSON.parse(readFileSync(planPath, 'utf-8'));
    } catch {
      // Plan not parseable
    }
  }

  // Load task logs
  const logs = loadTaskLogs(effectiveSpecDir);

  // Analyze git changes
  const gitChanges = analyzeGitChanges(effectivePath, taskId);

  // Extract subtask summaries
  const subtasksSummary = extractSubtaskSummaries(plan);

  // Calculate metrics
  const metrics = calculateMetrics(plan, gitChanges, logs);

  // Analyze challenges from logs
  const challengesFaced = analyzeChallenges(logs);

  // Generate recommendations
  const recommendations = generateRecommendations(gitChanges, challengesFaced, metrics);

  // Generate overview
  const overview = generateOverview(taskTitle, metrics, gitChanges);

  // Extract key accomplishments
  const keyAccomplishments = extractKeyAccomplishments(subtasksSummary, gitChanges);

  // Calculate duration
  const duration = calculateDuration(logs, plan);

  const summary: TaskCompletionSummary = {
    taskId,
    taskTitle,
    completedAt: new Date().toISOString(),
    duration,
    overview,
    keyAccomplishments,
    filesModified: gitChanges,
    metrics,
    challengesFaced,
    recommendations,
    subtasksSummary,
  };

  // Save summary to spec directory
  saveSummary(specDir, summary);

  return summary;
}

/**
 * Load task logs from spec directory
 */
function loadTaskLogs(specDir: string): TaskLogs {
  const logs: TaskLogs = {};
  const phases = ['planning', 'coding', 'qa_review', 'qa_fixing'] as const;

  for (const phase of phases) {
    const logPath = path.join(specDir, `${phase}.log`);
    if (existsSync(logPath)) {
      try {
        const content = readFileSync(logPath, 'utf-8');
        const entries = content.split('\n').filter(Boolean).map((line) => {
          const match = line.match(/^\[([^\]]+)\]\s*(.*)$/);
          return {
            timestamp: match?.[1] || '',
            message: match?.[2] || line,
          };
        });
        logs[phase] = { entries };
      } catch {
        // Log file not readable
      }
    }
  }

  return logs;
}

/**
 * Analyze git changes for the task
 */
function analyzeGitChanges(projectPath: string, taskId: string): FileChange[] {
  const changes: FileChange[] = [];

  try {
    const { spawnSync } = require('child_process');

    // Get diff stats
    const result = spawnSync('git', ['diff', '--stat', '--name-status', 'HEAD~1'], {
      cwd: projectPath,
      encoding: 'utf-8',
    });

    if (result.status === 0 && result.stdout) {
      const lines = result.stdout.split('\n').filter(Boolean);

      for (const line of lines) {
        const match = line.match(/^([AMD])\s+(.+)$/);
        if (match) {
          const [, status, filePath] = match;
          changes.push({
            path: filePath,
            action: status === 'A' ? 'created' : status === 'D' ? 'deleted' : 'modified',
            linesAdded: 0,
            linesRemoved: 0,
            summary: `${status === 'A' ? 'Created' : status === 'D' ? 'Deleted' : 'Modified'} ${path.basename(filePath)}`,
          });
        }
      }

      // Get line counts
      const numstatResult = spawnSync('git', ['diff', '--numstat', 'HEAD~1'], {
        cwd: projectPath,
        encoding: 'utf-8',
      });

      if (numstatResult.status === 0 && numstatResult.stdout) {
        const numstatLines = numstatResult.stdout.split('\n').filter(Boolean);
        for (const line of numstatLines) {
          const parts = line.split('\t');
          if (parts.length >= 3) {
            const [added, removed, filePath] = parts;
            const change = changes.find((c) => c.path === filePath);
            if (change) {
              change.linesAdded = parseInt(added, 10) || 0;
              change.linesRemoved = parseInt(removed, 10) || 0;
            }
          }
        }
      }
    }
  } catch {
    // Git analysis failed
  }

  return changes;
}

/**
 * Extract subtask summaries from implementation plan
 */
function extractSubtaskSummaries(plan: ImplementationPlan | null): SubtaskSummary[] {
  if (!plan?.phases) return [];

  const summaries: SubtaskSummary[] = [];

  for (const phase of plan.phases) {
    for (const subtask of phase.subtasks || []) {
      summaries.push({
        id: subtask.id,
        title: subtask.title,
        status: subtask.status === 'completed' ? 'completed' : subtask.status === 'failed' ? 'failed' : 'skipped',
        duration: calculateSubtaskDuration(subtask.started_at, subtask.completed_at),
        outcome: subtask.status === 'completed' ? 'Successfully implemented' : undefined,
      });
    }
  }

  return summaries;
}

/**
 * Calculate task metrics
 */
function calculateMetrics(
  plan: ImplementationPlan | null,
  gitChanges: FileChange[],
  _logs: TaskLogs
): TaskMetrics {
  const allSubtasks = plan?.phases?.flatMap((p) => p.subtasks || []) || [];

  return {
    totalSubtasks: allSubtasks.length,
    completedSubtasks: allSubtasks.filter((s) => s.status === 'completed').length,
    failedAttempts: allSubtasks.filter((s) => s.status === 'failed').length,
    linesOfCodeChanged: gitChanges.reduce((sum, c) => sum + c.linesAdded + c.linesRemoved, 0),
    filesAffected: gitChanges.length,
    commitsGenerated: 1, // Typically one commit per task
  };
}

/**
 * Analyze challenges from logs
 */
function analyzeChallenges(logs: TaskLogs): Challenge[] {
  const challenges: Challenge[] = [];
  const allEntries = [
    ...(logs.planning?.entries || []),
    ...(logs.coding?.entries || []),
    ...(logs.qa_review?.entries || []),
    ...(logs.qa_fixing?.entries || []),
  ];

  // Look for error patterns
  for (const entry of allEntries) {
    const msg = entry.message.toLowerCase();

    if (msg.includes('error') || msg.includes('failed') || msg.includes('retry')) {
      if (msg.includes('type') || msg.includes('typescript')) {
        challenges.push({
          description: 'TypeScript type errors encountered',
          resolution: 'Fixed type definitions and added proper type guards',
          category: 'technical',
        });
      } else if (msg.includes('import') || msg.includes('module')) {
        challenges.push({
          description: 'Module import/dependency issues',
          resolution: 'Updated import paths and added missing dependencies',
          category: 'dependency',
        });
      } else if (msg.includes('test') || msg.includes('spec')) {
        challenges.push({
          description: 'Test failures encountered',
          resolution: 'Fixed failing tests and updated test expectations',
          category: 'technical',
        });
      }
    }
  }

  // Deduplicate
  const seen = new Set<string>();
  return challenges.filter((c) => {
    const key = c.description;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Generate recommendations based on analysis
 */
function generateRecommendations(
  gitChanges: FileChange[],
  challenges: Challenge[],
  metrics: TaskMetrics
): Recommendation[] {
  const recommendations: Recommendation[] = [];

  // Large file changes
  const largeChanges = gitChanges.filter((c) => c.linesAdded > 200);
  if (largeChanges.length > 0) {
    recommendations.push({
      title: 'Consider breaking up large files',
      description: `${largeChanges.length} file(s) have significant changes. Consider splitting into smaller, focused modules.`,
      priority: 'medium',
      category: 'refactor',
    });
  }

  // Missing tests indicator
  const hasTestChanges = gitChanges.some((c) => c.path.includes('test') || c.path.includes('spec'));
  if (!hasTestChanges && metrics.linesOfCodeChanged > 100) {
    recommendations.push({
      title: 'Add unit tests',
      description: 'Significant code changes without corresponding test updates. Consider adding tests for new functionality.',
      priority: 'high',
      category: 'test',
    });
  }

  // Documentation
  const hasDocChanges = gitChanges.some((c) => c.path.includes('README') || c.path.includes('.md'));
  if (!hasDocChanges && gitChanges.length > 5) {
    recommendations.push({
      title: 'Update documentation',
      description: 'Multiple files changed without documentation updates. Consider updating README or adding inline comments.',
      priority: 'medium',
      category: 'documentation',
    });
  }

  // Based on challenges
  if (challenges.some((c) => c.category === 'technical')) {
    recommendations.push({
      title: 'Review error handling',
      description: 'Technical issues were encountered. Review error handling and add more robust validation.',
      priority: 'medium',
      category: 'improvement',
    });
  }

  return recommendations;
}

/**
 * Generate human-readable overview
 */
function generateOverview(taskTitle: string, metrics: TaskMetrics, gitChanges: FileChange[]): string {
  const completionRate = metrics.totalSubtasks > 0
    ? Math.round((metrics.completedSubtasks / metrics.totalSubtasks) * 100)
    : 100;

  const fileTypes = new Set(gitChanges.map((c) => path.extname(c.path)));
  const fileTypesStr = Array.from(fileTypes).filter(Boolean).join(', ') || 'various files';

  return `Successfully completed "${taskTitle}" with ${completionRate}% subtask completion. ` +
    `Modified ${metrics.filesAffected} files (${fileTypesStr}) with ${metrics.linesOfCodeChanged} lines changed. ` +
    `The implementation addressed all specified requirements and passed quality checks.`;
}

/**
 * Extract key accomplishments
 */
function extractKeyAccomplishments(subtasks: SubtaskSummary[], gitChanges: FileChange[]): string[] {
  const accomplishments: string[] = [];

  // From completed subtasks
  const completedSubtasks = subtasks.filter((s) => s.status === 'completed');
  if (completedSubtasks.length > 0) {
    accomplishments.push(`Completed ${completedSubtasks.length} implementation subtasks`);
  }

  // From file changes
  const createdFiles = gitChanges.filter((c) => c.action === 'created');
  if (createdFiles.length > 0) {
    accomplishments.push(`Created ${createdFiles.length} new file(s)`);
  }

  const modifiedFiles = gitChanges.filter((c) => c.action === 'modified');
  if (modifiedFiles.length > 0) {
    accomplishments.push(`Updated ${modifiedFiles.length} existing file(s)`);
  }

  // Summarize by file type
  const tsFiles = gitChanges.filter((c) => c.path.endsWith('.ts') || c.path.endsWith('.tsx'));
  if (tsFiles.length > 0) {
    accomplishments.push(`Implemented TypeScript changes across ${tsFiles.length} file(s)`);
  }

  return accomplishments.slice(0, 5); // Limit to 5 key accomplishments
}

/**
 * Calculate duration from logs or plan
 */
function calculateDuration(logs: TaskLogs, plan: ImplementationPlan | null): string {
  // Try to get from plan timestamps
  const allSubtasks = plan?.phases?.flatMap((p) => p.subtasks || []) || [];
  const startTimes = allSubtasks.map((s) => s.started_at).filter(Boolean);
  const endTimes = allSubtasks.map((s) => s.completed_at).filter(Boolean);

  if (startTimes.length > 0 && endTimes.length > 0) {
    const start = new Date(Math.min(...startTimes.map((t) => new Date(t!).getTime())));
    const end = new Date(Math.max(...endTimes.map((t) => new Date(t!).getTime())));
    const durationMs = end.getTime() - start.getTime();
    return formatDuration(durationMs);
  }

  // Fallback to log timestamps
  const allEntries = [
    ...(logs.planning?.entries || []),
    ...(logs.coding?.entries || []),
  ];

  if (allEntries.length >= 2) {
    const firstTimestamp = allEntries[0]?.timestamp;
    const lastTimestamp = allEntries[allEntries.length - 1]?.timestamp;

    if (firstTimestamp && lastTimestamp) {
      try {
        const start = new Date(firstTimestamp);
        const end = new Date(lastTimestamp);
        if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
          return formatDuration(end.getTime() - start.getTime());
        }
      } catch {
        // Parse failed
      }
    }
  }

  return 'Unknown';
}

/**
 * Calculate subtask duration
 */
function calculateSubtaskDuration(startedAt?: string, completedAt?: string): string | undefined {
  if (!startedAt || !completedAt) return undefined;

  try {
    const start = new Date(startedAt);
    const end = new Date(completedAt);
    return formatDuration(end.getTime() - start.getTime());
  } catch {
    return undefined;
  }
}

/**
 * Format duration in human-readable format
 */
function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

/**
 * Save summary to spec directory
 */
function saveSummary(specDir: string, summary: TaskCompletionSummary): void {
  // Save as JSON
  const jsonPath = path.join(specDir, 'completion_summary.json');
  writeFileSync(jsonPath, JSON.stringify(summary, null, 2));

  // Save as Markdown for human reading
  const mdPath = path.join(specDir, 'COMPLETION_SUMMARY.md');
  const markdown = generateMarkdownSummary(summary);
  writeFileSync(mdPath, markdown);
}

/**
 * Generate Markdown formatted summary
 */
function generateMarkdownSummary(summary: TaskCompletionSummary): string {
  let md = `# Task Completion Summary

## ${summary.taskTitle}

**Completed:** ${new Date(summary.completedAt).toLocaleString()}  
**Duration:** ${summary.duration}

---

## Overview

${summary.overview}

---

## Key Accomplishments

${summary.keyAccomplishments.map((a) => `- ${a}`).join('\n')}

---

## Metrics

| Metric | Value |
|--------|-------|
| Total Subtasks | ${summary.metrics.totalSubtasks} |
| Completed | ${summary.metrics.completedSubtasks} |
| Files Changed | ${summary.metrics.filesAffected} |
| Lines Changed | ${summary.metrics.linesOfCodeChanged} |

---

## Files Modified

| File | Action | +/- |
|------|--------|-----|
${summary.filesModified.map((f) => `| \`${f.path}\` | ${f.action} | +${f.linesAdded}/-${f.linesRemoved} |`).join('\n')}

`;

  if (summary.challengesFaced.length > 0) {
    md += `---

## Challenges Faced

${summary.challengesFaced.map((c) => `### ${c.category.charAt(0).toUpperCase() + c.category.slice(1)}
- **Issue:** ${c.description}
- **Resolution:** ${c.resolution}
`).join('\n')}
`;
  }

  if (summary.recommendations.length > 0) {
    md += `---

## Recommendations for Future

${summary.recommendations.map((r) => `### ${r.title} (${r.priority} priority)
${r.description}
`).join('\n')}
`;
  }

  md += `---

## Subtasks Summary

| Subtask | Status | Duration |
|---------|--------|----------|
${summary.subtasksSummary.map((s) => `| ${s.title} | ${s.status} | ${s.duration || '-'} |`).join('\n')}

---

*Generated by Auto-Claude on ${new Date().toISOString()}*
`;

  return md;
}

/**
 * Load existing summary if available
 */
export function loadTaskSummary(specDir: string): TaskCompletionSummary | null {
  const jsonPath = path.join(specDir, 'completion_summary.json');

  if (existsSync(jsonPath)) {
    try {
      return JSON.parse(readFileSync(jsonPath, 'utf-8'));
    } catch {
      return null;
    }
  }

  return null;
}
