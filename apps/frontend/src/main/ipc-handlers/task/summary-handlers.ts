/**
 * Task Summary IPC Handlers
 * Handles generation and retrieval of task completion summaries
 */

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../../shared/constants/ipc';
import type { IPCResult } from '../../../shared/types';
import type { TaskCompletionSummary } from '../../../shared/types/task-summary';
import {
  generateTaskSummary,
  loadTaskSummary,
} from '../../services/task-summary-generator';
import { findTaskAndProject } from './shared';
import path from 'path';
import { getSpecsDir } from '../../../shared/constants';

/**
 * Register task summary handlers
 */
export function registerTaskSummaryHandlers(): void {
  /**
   * Get task completion summary
   * Loads existing summary or generates a new one
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_GET_SUMMARY,
    async (_, taskId: string, specDir?: string): Promise<IPCResult<TaskCompletionSummary>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        // Determine spec directory
        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const effectiveSpecDir = specDir || path.join(project.path, specsBaseDir, task.specId);

        // Try to load existing summary
        let summary = loadTaskSummary(effectiveSpecDir);

        // Generate if not exists and task is completed
        if (!summary && (task.status === 'done' || task.status === 'human_review')) {
          summary = await generateTaskSummary(
            taskId,
            task.title,
            effectiveSpecDir,
            project.path
          );
        }

        if (summary) {
          return { success: true, data: summary };
        }

        return { success: false, error: 'No summary available' };
      } catch (error) {
        console.error('[TASK_GET_SUMMARY] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to get task summary',
        };
      }
    }
  );

  /**
   * Generate task completion summary on demand
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_GENERATE_SUMMARY,
    async (_, taskId: string): Promise<IPCResult<TaskCompletionSummary>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        // Check for worktree
        const worktreePath = path.join(project.path, '.worktrees', task.specId);

        const summary = await generateTaskSummary(
          taskId,
          task.title,
          specDir,
          project.path,
          worktreePath
        );

        return { success: true, data: summary };
      } catch (error) {
        console.error('[TASK_GENERATE_SUMMARY] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to generate task summary',
        };
      }
    }
  );
}
