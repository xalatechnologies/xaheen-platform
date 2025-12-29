/**
 * Task Retrospective IPC Handlers
 * Handles retrieval and regeneration of post-build retrospectives
 */

import { ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import { IPC_CHANNELS } from '../../../shared/constants/ipc';
import { getSpecsDir } from '../../../shared/constants';
import type { IPCResult } from '../../../shared/types';
import { findTaskAndProject } from './shared';

/**
 * Retrospective data structure
 */
export interface TaskRetrospective {
  taskId: string;
  taskName: string;
  generatedAt: string;
  
  // Metrics
  durationMinutes: number;
  qaIterations: number;
  filesModified: number;
  linesAdded: number;
  linesRemoved: number;
  subtasksCompleted: number;
  subtasksTotal: number;
  
  // Content
  summary: string;
  keyAccomplishments: string[];
  decisions: Array<{
    type: string;
    title: string;
    description: string;
    rationale: string;
  }>;
  standardsFollowed: string[];
  rulesBroken: Array<{
    standard: string;
    violation: string;
    reason: string;
  }>;
  constraints: string[];
  issues: Array<{
    title: string;
    description: string;
    severity: string;
    resolution?: string;
  }>;
  improvements: Array<{
    title: string;
    description: string;
    category: string;
    priority: string;
  }>;
  acceptanceCriteria: Array<{
    criterion: string;
    status: string;
    evidence: string;
  }>;
  vulnerabilitiesFixed: Array<{
    title: string;
    description: string;
    severity: string;
  }>;
  nextSteps: string[];
  followUpTasks: string[];
  codebaseInsights: Array<{
    category: string;
    title: string;
    description: string;
    recommendation: string;
    severity: string;
  }>;
  
  // Full markdown
  markdownContent: string;
}

/**
 * Load retrospective from spec directory
 */
function loadRetrospective(specDir: string): TaskRetrospective | null {
  const jsonPath = path.join(specDir, 'retrospective.json');
  const mdPath = path.join(specDir, 'TASK_RETROSPECTIVE.md');
  
  // Try JSON first (structured data)
  if (fs.existsSync(jsonPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
      return {
        taskId: data.task_id || '',
        taskName: data.task_name || '',
        generatedAt: data.generated_at || '',
        durationMinutes: data.duration_minutes || 0,
        qaIterations: data.qa_iterations || 0,
        filesModified: data.files_modified || 0,
        linesAdded: data.lines_added || 0,
        linesRemoved: data.lines_removed || 0,
        subtasksCompleted: data.subtasks_completed || 0,
        subtasksTotal: data.subtasks_total || 0,
        summary: data.summary || '',
        keyAccomplishments: data.key_accomplishments || [],
        decisions: data.decisions || [],
        standardsFollowed: data.standards_followed || [],
        rulesBroken: data.rules_broken || [],
        constraints: data.constraints || [],
        issues: data.issues || [],
        improvements: data.improvements || [],
        acceptanceCriteria: data.acceptance_criteria || [],
        vulnerabilitiesFixed: data.vulnerabilities_fixed || [],
        nextSteps: data.next_steps || [],
        followUpTasks: data.follow_up_tasks || [],
        codebaseInsights: data.codebase_insights || [],
        markdownContent: data.markdown_content || '',
      };
    } catch (error) {
      console.error('[loadRetrospective] Failed to parse JSON:', error);
    }
  }
  
  // Fall back to markdown only
  if (fs.existsSync(mdPath)) {
    try {
      const content = fs.readFileSync(mdPath, 'utf-8');
      return {
        taskId: path.basename(specDir),
        taskName: '',
        generatedAt: '',
        durationMinutes: 0,
        qaIterations: 0,
        filesModified: 0,
        linesAdded: 0,
        linesRemoved: 0,
        subtasksCompleted: 0,
        subtasksTotal: 0,
        summary: '',
        keyAccomplishments: [],
        decisions: [],
        standardsFollowed: [],
        rulesBroken: [],
        constraints: [],
        issues: [],
        improvements: [],
        acceptanceCriteria: [],
        vulnerabilitiesFixed: [],
        nextSteps: [],
        followUpTasks: [],
        codebaseInsights: [],
        markdownContent: content,
      };
    } catch (error) {
      console.error('[loadRetrospective] Failed to read markdown:', error);
    }
  }
  
  return null;
}

/**
 * Check if retrospective exists
 */
function retrospectiveExists(specDir: string): boolean {
  const jsonPath = path.join(specDir, 'retrospective.json');
  const mdPath = path.join(specDir, 'TASK_RETROSPECTIVE.md');
  return fs.existsSync(jsonPath) || fs.existsSync(mdPath);
}

/**
 * Register task retrospective handlers
 */
export function registerTaskRetrospectiveHandlers(): void {
  /**
   * Get task retrospective
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_GET_RETROSPECTIVE,
    async (_, taskId: string): Promise<IPCResult<TaskRetrospective>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        const retrospective = loadRetrospective(specDir);

        if (retrospective) {
          return { success: true, data: retrospective };
        }

        return { success: false, error: 'No retrospective available' };
      } catch (error) {
        console.error('[TASK_GET_RETROSPECTIVE] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to get retrospective',
        };
      }
    }
  );

  /**
   * Check if retrospective exists
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_RETROSPECTIVE_EXISTS,
    async (_, taskId: string): Promise<IPCResult<boolean>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: true, data: false };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        return { success: true, data: retrospectiveExists(specDir) };
      } catch (error) {
        console.error('[TASK_RETROSPECTIVE_EXISTS] Error:', error);
        return { success: true, data: false };
      }
    }
  );

  /**
   * Regenerate task retrospective
   * This triggers the backend to regenerate the retrospective
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_REGENERATE_RETROSPECTIVE,
    async (_, taskId: string): Promise<IPCResult<TaskRetrospective>> => {
      try {
        const { task, project } = findTaskAndProject(taskId);

        if (!task || !project) {
          return { success: false, error: 'Task not found' };
        }

        const specsBaseDir = getSpecsDir(project.autoBuildPath);
        const specDir = path.join(project.path, specsBaseDir, task.specId);

        // Import and call the Python backend for regeneration
        // This would typically spawn a Python process
        // For now, we'll return the existing retrospective if available
        
        console.log('[TASK_REGENERATE_RETROSPECTIVE] Regeneration requested for:', taskId);
        console.log('  Project path:', project.path);
        console.log('  Spec dir:', specDir);
        
        // TODO: Implement Python backend call for regeneration
        // For now, try to load existing
        const retrospective = loadRetrospective(specDir);

        if (retrospective) {
          return { success: true, data: retrospective };
        }

        return { 
          success: false, 
          error: 'Retrospective regeneration not yet implemented. Please regenerate from CLI.' 
        };
      } catch (error) {
        console.error('[TASK_REGENERATE_RETROSPECTIVE] Error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to regenerate retrospective',
        };
      }
    }
  );
}
