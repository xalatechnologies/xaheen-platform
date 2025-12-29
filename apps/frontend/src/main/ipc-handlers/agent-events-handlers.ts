import type { BrowserWindow } from 'electron';
import path from 'path';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { IPC_CHANNELS, getSpecsDir, AUTO_BUILD_PATHS } from '../../shared/constants';
import type {
  SDKRateLimitInfo,
  Task,
  TaskStatus,
  Project,
  ImplementationPlan,
  ExecutionProgress,
  ReviewReason
} from '../../shared/types';
import { AgentManager } from '../agent';
import type { ProcessType, ExecutionProgressData } from '../agent';
import { titleGenerator } from '../title-generator';
import { fileWatcher } from '../file-watcher';
import { projectStore } from '../project-store';
import { notificationService } from '../notification-service';

/**
 * Check if task has a pending clarification checkpoint
 * Returns the checkpoint name if found, null otherwise
 */
function checkForClarificationCheckpoint(specDir: string): string | null {
  const checkpointPath = path.join(specDir, 'checkpoint_state.json');

  if (!existsSync(checkpointPath)) {
    return null;
  }

  try {
    const content = readFileSync(checkpointPath, 'utf-8');
    const state = JSON.parse(content);

    // Check for clarification pending checkpoint
    if (state.checkpoint === 'clarification_pending') {
      return 'clarification_pending';
    }

    return null;
  } catch (err) {
    console.error('[checkForClarificationCheckpoint] Failed to parse checkpoint:', err);
    return null;
  }
}

/**
 * Detect error type from error message for categorized UI feedback
 */
function detectErrorType(error: string): ExecutionProgress['errorType'] {
  const lowerError = error.toLowerCase();
  
  if (lowerError.includes('network') || lowerError.includes('connection') || 
      lowerError.includes('econnrefused') || lowerError.includes('enotfound') ||
      lowerError.includes('offline')) {
    return 'network';
  }
  if (lowerError.includes('rate limit') || lowerError.includes('too many requests') ||
      lowerError.includes('429')) {
    return 'rate_limit';
  }
  if (lowerError.includes('timeout') || lowerError.includes('timed out')) {
    return 'timeout';
  }
  if (lowerError.includes('auth') || lowerError.includes('unauthorized') ||
      lowerError.includes('401') || lowerError.includes('forbidden') ||
      lowerError.includes('403')) {
    return 'auth';
  }
  if (lowerError.includes('api') || lowerError.includes('500') || 
      lowerError.includes('502') || lowerError.includes('503')) {
    return 'api';
  }
  if (lowerError.includes('crash') || lowerError.includes('segfault') ||
      lowerError.includes('killed') || lowerError.includes('sigterm')) {
    return 'crash';
  }
  return 'unknown';
}


/**
 * Register all agent-events-related IPC handlers
 */
export function registerAgenteventsHandlers(
  agentManager: AgentManager,
  getMainWindow: () => BrowserWindow | null
): void {
  // ============================================
  // Agent Manager Events → Renderer
  // ============================================

  agentManager.on('log', (taskId: string, log: string) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.TASK_LOG, taskId, log);
    }
  });

  agentManager.on('error', (taskId: string, error: string) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.TASK_ERROR, taskId, error);
      
      // Also send execution progress with error state for interactive UI feedback
      const errorType = detectErrorType(error);
      mainWindow.webContents.send(IPC_CHANNELS.TASK_EXECUTION_PROGRESS, taskId, {
        phase: 'failed',
        phaseProgress: 0,
        overallProgress: 0,
        message: error,
        lastError: error,
        errorType,
        errorTimestamp: new Date().toISOString(),
        isPaused: true
      });
    }
  });

  // Handle SDK rate limit events from agent manager
  agentManager.on('sdk-rate-limit', (rateLimitInfo: SDKRateLimitInfo) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.CLAUDE_SDK_RATE_LIMIT, rateLimitInfo);
    }
  });

  // Handle SDK rate limit events from title generator
  titleGenerator.on('sdk-rate-limit', (rateLimitInfo: SDKRateLimitInfo) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.CLAUDE_SDK_RATE_LIMIT, rateLimitInfo);
    }
  });

  agentManager.on('exit', (taskId: string, code: number | null, processType: ProcessType) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      // Stop file watcher
      fileWatcher.unwatch(taskId);

      // Determine new status based on process type and exit code
      // Flow: Planning → In Progress → AI Review (QA agent) → Human Review (QA passed)
      let newStatus: TaskStatus;

      if (processType === 'task-execution') {
        // Task execution completed (includes spec_runner → run.py chain)
        // Success (code 0) = QA agent signed off → Human Review
        // Failure = needs human attention → Human Review
        newStatus = 'human_review';
      } else if (processType === 'qa-process') {
        // QA retry process completed
        newStatus = 'human_review';
      } else if (processType === 'spec-creation') {
        // Spec creation completed - either start implementation or wait for approval
        if (code === 0) {
          // Find task to check if auto-approve is enabled
          const projects = projectStore.getProjects();
          let task: Task | undefined;
          let project: Project | undefined;

          for (const p of projects) {
            const tasks = projectStore.getTasks(p.id);
            task = tasks.find((t) => t.id === taskId || t.specId === taskId);
            if (task) {
              project = p;
              break;
            }
          }

          // Enhanced diagnostic logging
          if (!task) {
            console.error(`[Task ${taskId}] DIAGNOSTIC: Task not found in projectStore after spec creation`);
            console.error(`[Task ${taskId}] DIAGNOSTIC: Available projects:`, projects.map(p => p.id));
          } else {
            console.warn(`[Task ${taskId}] DIAGNOSTIC: Task found - metadata:`, task.metadata);
          }

          if (!project) {
            console.error(`[Task ${taskId}] DIAGNOSTIC: Project not found`);
          }

          // Check if task and project were found
          if (!task || !project) {
            // Critical failure: Task or project not found after spec creation
            // This shouldn't happen, but we handle it gracefully
            const errorMsg = !task
              ? `Task ${taskId} not found after spec creation. The spec files may not have been created properly.`
              : `Project not found for task ${taskId}.`;

            console.error(`[Task ${taskId}] ${errorMsg}`);
            mainWindow.webContents.send(IPC_CHANNELS.TASK_ERROR, taskId, errorMsg);

            // Send to human_review so user can investigate
            mainWindow.webContents.send(IPC_CHANNELS.TASK_STATUS_CHANGE, taskId, 'human_review');
            return;
          }

          // ============================================================================
          // CHECK FOR CLARIFICATION CHECKPOINT
          // ============================================================================
          const specsBaseDir = getSpecsDir(project.autoBuildPath);
          const specDir = path.join(project.path, specsBaseDir, task.specId);
          const clarificationCheckpoint = checkForClarificationCheckpoint(specDir);

          if (clarificationCheckpoint) {
            // Clarification questions are pending - pause for user input
            console.warn(`[Task ${taskId}] Spec creation paused - clarification questions pending`);
            newStatus = 'human_review';

            // Update plan with clarification status and reviewReason
            try {
              const planPath = path.join(specDir, AUTO_BUILD_PATHS.IMPLEMENTATION_PLAN);

              if (existsSync(planPath)) {
                const planContent = readFileSync(planPath, 'utf-8');
                const plan = JSON.parse(planContent);

                plan.status = 'human_review';
                plan.reviewReason = 'clarification';
                plan.updated_at = new Date().toISOString();
                writeFileSync(planPath, JSON.stringify(plan, null, 2));
                console.warn(`[Task ${taskId}] Set reviewReason='clarification' for clarification questions`);
              }
            } catch (err) {
              console.error(`[Task ${taskId}] Failed to update plan for clarification:`, err);
            }

            // Notify renderer about clarification pending
            mainWindow.webContents.send(IPC_CHANNELS.TASK_CLARIFICATION_PENDING, taskId);

            // Send status change with reviewReason
            mainWindow.webContents.send(
              IPC_CHANNELS.TASK_STATUS_CHANGE,
              taskId,
              newStatus,
              'clarification' as ReviewReason
            );
            return;
          }

          const requiresReview = task.metadata?.requireReviewBeforeCoding ?? false;
          console.warn(`[Task ${taskId}] DIAGNOSTIC: requiresReview=${requiresReview} (metadata.requireReviewBeforeCoding=${task.metadata?.requireReviewBeforeCoding})`);

          if (requiresReview) {
            // ============================================================================
            // MANUAL APPROVAL FLOW
            // ============================================================================
            console.warn(`[Task ${taskId}] Spec creation completed - awaiting plan review`);
            newStatus = 'human_review';

            // Update plan status to 'review' to trigger approval UI
            try {
              const specsBaseDir = getSpecsDir(project.autoBuildPath);
              const specDir = path.join(project.path, specsBaseDir, task.specId);
              const planPath = path.join(specDir, AUTO_BUILD_PATHS.IMPLEMENTATION_PLAN);

              if (existsSync(planPath)) {
                const planContent = readFileSync(planPath, 'utf-8');
                const plan = JSON.parse(planContent);

                // Mark as review stage - this triggers PlanApprovalMessage UI
                plan.planStatus = 'review';
                plan.status = 'human_review';
                writeFileSync(planPath, JSON.stringify(plan, null, 2));
                console.warn(`[Task ${taskId}] Set planStatus='review' for manual approval`);
              } else {
                console.error(`[Task ${taskId}] implementation_plan.json not found at ${planPath}`);
              }
            } catch (err) {
              console.error(`[Task ${taskId}] Failed to update plan status:`, err);
              mainWindow.webContents.send(
                IPC_CHANNELS.TASK_ERROR,
                taskId,
                'Failed to prepare plan for review. Please try again.'
              );
            }
          } else {
            // ============================================================================
            // AUTO-APPROVE FLOW
            // ============================================================================
            console.warn(`[Task ${taskId}] Spec creation completed - auto-starting implementation`);

            // startTaskExecution returns false if pre-flight checks fail (auth, missing files, etc.)
            const started = agentManager.startTaskExecution(
              taskId,
              project.path,
              task.specId,
              {
                parallel: false,
                workers: 1
              }
            );

            if (started) {
              console.warn(`[Task ${taskId}] ✅ Auto-started task execution successfully`);
              newStatus = 'in_progress';
            } else {
              // Pre-flight checks failed (error event already emitted by AgentManager)
              console.error(`[Task ${taskId}] ❌ Auto-start failed - pre-flight checks failed`);
              console.error(`[Task ${taskId}] Check the error message above for details (auth, missing files, etc.)`);

              // Error message already sent to renderer by AgentManager.startTaskExecution
              // Just notify user they can try manual start
              mainWindow.webContents.send(
                IPC_CHANNELS.TASK_ERROR,
                taskId,
                'Auto-start failed. Please check the error above and try starting the task manually.'
              );

              // Fall back to human_review so user can manually start after fixing the issue
              newStatus = 'human_review';
            }
          }
        } else {
          // Spec creation failed - stay in backlog for retry
          console.warn(`[Task ${taskId}] Spec creation failed with code ${code}`);
          mainWindow.webContents.send(
            IPC_CHANNELS.TASK_STATUS_CHANGE,
            taskId,
            'backlog'
          );
          return;
        }
      } else {
        // Unknown process type
        newStatus = 'human_review';
      }

      // Find task and project for status persistence and notifications
      let task: Task | undefined;
      let project: Project | undefined;

      try {
        const projects = projectStore.getProjects();

        for (const p of projects) {
          const tasks = projectStore.getTasks(p.id);
          task = tasks.find((t) => t.id === taskId || t.specId === taskId);
          if (task) {
            project = p;
            break;
          }
        }

        // Persist status to disk so it survives hot reload
        // This is a backup in case the Python backend didn't sync properly
        if (task && project) {
          const specsBaseDir = getSpecsDir(project.autoBuildPath);
          const specDir = path.join(project.path, specsBaseDir, task.specId);
          const planPath = path.join(specDir, AUTO_BUILD_PATHS.IMPLEMENTATION_PLAN);

          if (existsSync(planPath)) {
            const planContent = readFileSync(planPath, 'utf-8');
            const plan = JSON.parse(planContent);

            // Only update if not already set to a "further along" status
            // (e.g., don't override 'done' with 'human_review')
            const currentStatus = plan.status;
            const shouldUpdate = !currentStatus ||
              currentStatus === 'in_progress' ||
              currentStatus === 'ai_review' ||
              currentStatus === 'backlog' ||
              currentStatus === 'pending';

            if (shouldUpdate) {
              plan.status = newStatus;
              plan.planStatus = 'review';
              plan.updated_at = new Date().toISOString();
              writeFileSync(planPath, JSON.stringify(plan, null, 2));
              console.warn(`[Task ${taskId}] Persisted status '${newStatus}' to implementation_plan.json`);
            }
          }
        }
      } catch (persistError) {
        console.error(`[Task ${taskId}] Failed to persist status:`, persistError);
      }

      // Send notifications based on task completion status
      if (task && project) {
        const taskTitle = task.title || task.specId;

        if (code === 0) {
          // Task completed successfully - ready for review
          notificationService.notifyReviewNeeded(taskTitle, project.id, taskId);
        } else {
          // Task failed
          notificationService.notifyTaskFailed(taskTitle, project.id, taskId);
        }
      }

      mainWindow.webContents.send(
        IPC_CHANNELS.TASK_STATUS_CHANGE,
        taskId,
        newStatus
      );
    }
  });

  agentManager.on('execution-progress', (taskId: string, progress: ExecutionProgressData) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.TASK_EXECUTION_PROGRESS, taskId, progress);

      // Auto-move task to AI Review when entering qa_review phase
      if (progress.phase === 'qa_review') {
        mainWindow.webContents.send(
          IPC_CHANNELS.TASK_STATUS_CHANGE,
          taskId,
          'ai_review'
        );
      }
    }
  });

  // ============================================
  // File Watcher Events → Renderer
  // ============================================

  fileWatcher.on('progress', (taskId: string, plan: ImplementationPlan) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.TASK_PROGRESS, taskId, plan);
    }
  });

  fileWatcher.on('error', (taskId: string, error: string) => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.webContents.send(IPC_CHANNELS.TASK_ERROR, taskId, error);
    }
  });
}
