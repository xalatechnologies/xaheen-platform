/**
 * Slack Task Integration Service
 * Hooks into AgentManager events and sends Slack notifications
 */

import { slackNotifier, TaskEventType } from './slack-notifier';
import type { AgentManager } from '../agent';
import { projectStore } from '../project-store';
import { generateTaskSummary, loadTaskSummary } from './task-summary-generator';
import path from 'path';
import { getSpecsDir } from '../../shared/constants';

/**
 * Initialize Slack integration with AgentManager events
 * Call this after AgentManager is created
 */
export function initSlackTaskIntegration(agentManager: AgentManager): void {
  // Listen for task start
  agentManager.on('start', (taskId: string) => {
    const config = getSlackConfigForTask(taskId);
    if (!config?.slackEnabled || !config.slackNotifyOnStart) return;

    const taskInfo = getTaskInfo(taskId);
    notifySlack('task_started', taskId, taskInfo?.title || taskId, 'Task execution started');
  });

  // Listen for task progress (for phase transitions)
  agentManager.on('progress', (taskId: string, data: { phase?: string; message?: string }) => {
    const config = getSlackConfigForTask(taskId);
    if (!config?.slackEnabled) return;

    // Notify on review required phase
    if (data.phase === 'review' || data.message?.toLowerCase().includes('review')) {
      if (config.slackNotifyOnReview) {
        const taskInfo = getTaskInfo(taskId);
        slackNotifier.requestReview(
          taskId,
          taskInfo?.title || taskId,
          data.message || 'Human review required'
        );
      }
    }
  });

  // Listen for task completion
  agentManager.on('exit', async (taskId: string, code: number | null) => {
    const config = getSlackConfigForTask(taskId);
    if (!config?.slackEnabled) return;

    const taskInfo = getTaskInfo(taskId);

    if (code === 0) {
      // Success - generate and include summary
      if (config.slackNotifyOnComplete) {
        let summaryDetails: Record<string, unknown> = {};
        
        try {
          // Try to generate/load task summary for completed task
          const projectInfo = getProjectInfoForTask(taskId);
          if (projectInfo) {
            const specDir = path.join(projectInfo.path, getSpecsDir(projectInfo.autoBuildPath), taskInfo?.specId || taskId);
            const summary = await generateTaskSummary(
              taskId,
              taskInfo?.title || taskId,
              specDir,
              projectInfo.path
            );
            
            // Include key summary info in Slack notification
            summaryDetails = {
              duration: summary.duration,
              filesChanged: summary.metrics.filesAffected,
              linesChanged: summary.metrics.linesOfCodeChanged,
              subtasksCompleted: `${summary.metrics.completedSubtasks}/${summary.metrics.totalSubtasks}`,
              keyAccomplishments: summary.keyAccomplishments.slice(0, 3).join(', '),
              recommendations: summary.recommendations.length > 0
                ? summary.recommendations[0].title
                : undefined,
            };
          }
        } catch (error) {
          console.error('[Slack] Failed to generate summary for notification:', error);
        }

        notifySlack(
          'task_completed',
          taskId,
          taskInfo?.title || taskId,
          'Task completed successfully',
          summaryDetails
        );
      }
    } else if (code !== null) {
      // Failure
      if (config.slackNotifyOnError) {
        notifySlack(
          'task_failed',
          taskId,
          taskInfo?.title || taskId,
          `Task failed with exit code ${code}`
        );
      }
    }
  });

  // Listen for task errors
  agentManager.on('error', (taskId: string, error: string) => {
    const config = getSlackConfigForTask(taskId);
    if (!config?.slackEnabled || !config.slackNotifyOnError) return;

    const taskInfo = getTaskInfo(taskId);
    notifySlack(
      'task_failed',
      taskId,
      taskInfo?.title || taskId,
      `Error: ${error.substring(0, 200)}`
    );
  });

  // Listen for agent swap (provider fallback)
  agentManager.on('auto-swap-restart-task', (taskId: string, newProfileId: string) => {
    const config = getSlackConfigForTask(taskId);
    if (!config?.slackEnabled) return;

    const taskInfo = getTaskInfo(taskId);
    notifySlack(
      'provider_fallback',
      taskId,
      taskInfo?.title || taskId,
      `Switching to profile: ${newProfileId}`,
      { newProfile: newProfileId }
    );
  });

  console.log('[Slack] Task integration initialized');
}

/**
 * Get Slack config for a task's project
 */
function getSlackConfigForTask(taskId: string): {
  slackEnabled?: boolean;
  slackNotifyOnStart?: boolean;
  slackNotifyOnComplete?: boolean;
  slackNotifyOnError?: boolean;
  slackNotifyOnReview?: boolean;
} | null {
  // Find the project for this task
  const projects = projectStore.getProjects();
  
  for (const project of projects) {
    const tasks = projectStore.getTasks(project.id);
    const task = tasks.find(t => t.id === taskId || t.specId === taskId);
    if (task) {
      // Return project's env config with Slack settings
      // In a real implementation, this would load from the project's .env file
      // For now, return env vars if set
      return {
        slackEnabled: !!process.env.SLACK_BOT_TOKEN,
        slackNotifyOnStart: process.env.SLACK_NOTIFY_ON_START !== 'false',
        slackNotifyOnComplete: process.env.SLACK_NOTIFY_ON_COMPLETE !== 'false',
        slackNotifyOnError: process.env.SLACK_NOTIFY_ON_ERROR !== 'false',
        slackNotifyOnReview: process.env.SLACK_NOTIFY_ON_REVIEW !== 'false',
      };
    }
  }
  
  return null;
}

/**
 * Get task info for display in Slack
 */
function getTaskInfo(taskId: string): { title: string; specId: string } | null {
  const projects = projectStore.getProjects();
  
  for (const project of projects) {
    const tasks = projectStore.getTasks(project.id);
    const task = tasks.find(t => t.id === taskId || t.specId === taskId);
    if (task) {
      return {
        title: task.title,
        specId: task.specId,
      };
    }
  }
  
  return null;
}

/**
 * Get project info for a task (needed for summary generation)
 */
function getProjectInfoForTask(taskId: string): { path: string; autoBuildPath?: string } | null {
  const projects = projectStore.getProjects();
  
  for (const project of projects) {
    const tasks = projectStore.getTasks(project.id);
    const task = tasks.find(t => t.id === taskId || t.specId === taskId);
    if (task) {
      return {
        path: project.path,
        autoBuildPath: project.autoBuildPath,
      };
    }
  }
  
  return null;
}

/**
 * Send Slack notification
 */
async function notifySlack(
  type: TaskEventType,
  taskId: string,
  taskName: string,
  message: string,
  details?: Record<string, unknown>
): Promise<void> {
  try {
    await slackNotifier.notifyTaskEvent({
      type,
      taskId,
      taskName,
      message,
      details,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Slack] Failed to send notification:', error);
  }
}
