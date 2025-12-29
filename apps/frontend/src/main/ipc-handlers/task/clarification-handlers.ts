/**
 * Task Clarification IPC Handlers
 * Handles pre-build clarification questions for spec alignment
 */

import { ipcMain } from 'electron';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs';
import path from 'path';
import { IPC_CHANNELS } from '../../../shared/constants/ipc';
import { getSpecsDir } from '../../../shared/constants';
import type { IPCResult, Clarifications, ClarificationQuestion, CheckpointState } from '../../../shared/types';
import { findTaskAndProject } from './shared';

/**
 * Load clarifications from spec directory
 */
function loadClarifications(specDir: string): Clarifications | null {
  const jsonPath = path.join(specDir, 'clarifications.json');

  if (!existsSync(jsonPath)) {
    return null;
  }

  try {
    const data = JSON.parse(readFileSync(jsonPath, 'utf-8'));
    return {
      status: data.status || 'pending',
      questions: (data.questions || []).map((q: Record<string, unknown>) => ({
        id: q.id as string,
        category: q.category as ClarificationQuestion['category'],
        question: q.question as string,
        context: q.context as string,
        options: q.options as string[],
        answer: q.answer as string | null,
      })),
      createdAt: data.created_at || data.createdAt || '',
      answeredAt: data.answered_at || data.answeredAt || null,
      noQuestionsNeeded: data.no_questions_needed || data.noQuestionsNeeded,
    };
  } catch (error) {
    console.error('[loadClarifications] Failed to parse JSON:', error);
    return null;
  }
}

/**
 * Save clarifications to spec directory
 */
function saveClarifications(specDir: string, clarifications: Clarifications): boolean {
  const jsonPath = path.join(specDir, 'clarifications.json');

  try {
    // Convert to snake_case for Python backend compatibility
    const data = {
      status: clarifications.status,
      questions: clarifications.questions.map(q => ({
        id: q.id,
        category: q.category,
        question: q.question,
        context: q.context,
        options: q.options,
        answer: q.answer,
      })),
      created_at: clarifications.createdAt,
      answered_at: clarifications.answeredAt,
      no_questions_needed: clarifications.noQuestionsNeeded,
    };

    writeFileSync(jsonPath, JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('[saveClarifications] Failed to save:', error);
    return false;
  }
}

/**
 * Load checkpoint state from spec directory
 */
function loadCheckpointState(specDir: string): CheckpointState | null {
  const jsonPath = path.join(specDir, 'checkpoint_state.json');

  if (!existsSync(jsonPath)) {
    return null;
  }

  try {
    const data = JSON.parse(readFileSync(jsonPath, 'utf-8'));
    return {
      checkpoint: data.checkpoint || '',
      currentPhase: data.current_phase || data.currentPhase || '',
      remainingPhases: data.remaining_phases || data.remainingPhases || [],
      createdAt: data.created_at || data.createdAt || '',
    };
  } catch (error) {
    console.error('[loadCheckpointState] Failed to parse JSON:', error);
    return null;
  }
}

/**
 * Clear checkpoint state after clarifications are answered
 */
function clearCheckpointState(specDir: string): boolean {
  const jsonPath = path.join(specDir, 'checkpoint_state.json');

  if (!existsSync(jsonPath)) {
    return true;
  }

  try {
    unlinkSync(jsonPath);
    return true;
  } catch (error) {
    console.error('[clearCheckpointState] Failed to delete:', error);
    return false;
  }
}

/**
 * Check if clarification questions are pending for a task
 */
export function hasPendingClarifications(specDir: string): boolean {
  const clarifications = loadClarifications(specDir);
  if (!clarifications) {
    return false;
  }

  if (clarifications.status !== 'pending') {
    return false;
  }

  return clarifications.questions.some(q => q.answer === null);
}

/**
 * Register task clarification handlers
 */
export function registerTaskClarificationHandlers(): void {
  /**
   * Get clarification questions for a task
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_CLARIFICATION_GET,
    async (_, taskId: string): Promise<IPCResult<Clarifications>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        const clarifications = loadClarifications(specDir);

        if (clarifications) {
          return { success: true, data: clarifications };
        }

        return { success: false, error: 'No clarification questions available' };
      } catch (error) {
        console.error('[TASK_CLARIFICATION_GET] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to get clarifications',
        };
      }
    }
  );

  /**
   * Submit answers to clarification questions
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_CLARIFICATION_SUBMIT,
    async (
      _,
      taskId: string,
      answers: Record<string, string>
    ): Promise<IPCResult<Clarifications>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        const clarifications = loadClarifications(specDir);

        if (!clarifications) {
          return { success: false, error: 'No clarification questions found' };
        }

        // Apply answers to questions
        for (const question of clarifications.questions) {
          if (answers[question.id]) {
            question.answer = answers[question.id];
          }
        }

        // Check if all questions are answered
        const allAnswered = clarifications.questions.every(q => q.answer !== null);

        if (allAnswered) {
          clarifications.status = 'answered';
          clarifications.answeredAt = new Date().toISOString();
        }

        // Save updated clarifications
        if (!saveClarifications(specDir, clarifications)) {
          return { success: false, error: 'Failed to save answers' };
        }

        // NOTE: Do NOT clear checkpoint_state.json here!
        // The orchestrator needs it to know which phases to resume from.
        // The orchestrator will clear it after successfully resuming.

        return { success: true, data: clarifications };
      } catch (error) {
        console.error('[TASK_CLARIFICATION_SUBMIT] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to submit answers',
        };
      }
    }
  );

  /**
   * Skip clarification questions (proceed without answering)
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_CLARIFICATION_SKIP,
    async (_, taskId: string): Promise<IPCResult<boolean>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        const clarifications = loadClarifications(specDir);

        if (!clarifications) {
          return { success: true, data: true }; // Nothing to skip
        }

        // Mark as skipped
        clarifications.status = 'skipped';
        clarifications.answeredAt = new Date().toISOString();

        if (!saveClarifications(specDir, clarifications)) {
          return { success: false, error: 'Failed to update clarification status' };
        }

        // NOTE: Do NOT clear checkpoint_state.json here!
        // The orchestrator needs it to know which phases to resume from.
        // The orchestrator will clear it after successfully resuming.

        return { success: true, data: true };
      } catch (error) {
        console.error('[TASK_CLARIFICATION_SKIP] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to skip clarifications',
        };
      }
    }
  );
}
