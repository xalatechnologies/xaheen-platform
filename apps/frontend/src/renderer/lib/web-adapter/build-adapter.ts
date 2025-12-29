/**
 * XAHEEN Web Adapter - Build/Task Operations
 * 
 * Handles build execution via FastAPI.
 */

import { webApiClient } from './api-client';
import type { Task } from '../../../shared/types';

interface BuildStatus {
  is_running: boolean;
  current_task?: string;
  progress?: number;
}

interface SpecProgress {
  spec_id: string;
  total_tasks: number;
  completed: number;
  progress_percent: number;
  current_task?: string;
}

export const buildAdapter = {
  /**
   * Get tasks for a project
   */
  getTasks: async (
    projectId: string
  ): Promise<{ success: boolean; data: Task[] }> => {
    const result = await webApiClient.get<SpecProgress>(
      `/api/v1/specs/${projectId}/progress`
    );

    if (!result.success) {
      return { success: false, data: [] };
    }

    // For now, return empty - tasks come from GitHub issues
    return { success: true, data: [] };
  },

  /**
   * Start build
   */
  startBuild: async (
    specId: string,
    autoQa: boolean = true
  ): Promise<{ success: boolean; data?: { message: string } }> => {
    const result = await webApiClient.post<{ message: string }>(
      '/api/v1/builds/start',
      {
        spec_id: specId,
        auto_qa: autoQa,
      }
    );

    return result;
  },

  /**
   * Stop build
   */
  stopBuild: async (
    specId: string
  ): Promise<{ success: boolean }> => {
    const result = await webApiClient.post<{ message: string }>(
      `/api/v1/builds/stop/${specId}`
    );
    return { success: result.success };
  },

  /**
   * Get build status
   */
  getBuildStatus: async (
    specId: string
  ): Promise<{ success: boolean; data: BuildStatus }> => {
    const result = await webApiClient.get<BuildStatus>(
      `/api/v1/builds/${specId}/status`
    );

    if (!result.success || !result.data) {
      return {
        success: false,
        data: { is_running: false },
      };
    }

    return { success: true, data: result.data };
  },

  /**
   * Get spec progress
   */
  getProgress: async (
    specId: string
  ): Promise<{ success: boolean; data: SpecProgress | null }> => {
    const result = await webApiClient.get<SpecProgress>(
      `/api/v1/specs/${specId}/progress`
    );

    if (!result.success) {
      return { success: false, data: null };
    }

    return { success: true, data: result.data || null };
  },

  /**
   * Merge spec to main
   */
  mergeSpec: async (
    specId: string
  ): Promise<{ success: boolean; data?: { output: string } }> => {
    const result = await webApiClient.post<{ output: string }>(
      `/api/v1/builds/merge/${specId}`
    );
    return result;
  },

  /**
   * Run QA validation
   */
  runQA: async (
    specId: string
  ): Promise<{ success: boolean }> => {
    // QA is typically auto-run after build
    console.warn('[WebAdapter] runQA - use startBuild with auto_qa=true');
    return { success: true };
  },

  /**
   * Create task (create spec)
   */
  createTask: async (
    projectId: string,
    data: { title: string; description?: string }
  ): Promise<{ success: boolean; data?: Task }> => {
    const result = await webApiClient.post<{ spec_id: string }>(
      '/api/v1/builds/create-spec',
      {
        task_description: `${data.title}${data.description ? '\n\n' + data.description : ''}`,
        complexity: 'standard',
      }
    );

    if (!result.success || !result.data) {
      return { success: false };
    }

    return {
      success: true,
      data: {
        id: result.data.spec_id,
        specId: result.data.spec_id,
        projectId,
        title: data.title,
        description: data.description || '',
        status: 'backlog',
        subtasks: [],
        logs: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    };
  },

  /**
   * Update task status
   */
  updateTask: async (
    _taskId: string,
    _updates: Partial<Task>
  ): Promise<{ success: boolean }> => {
    // TODO: Implement when API supports task updates
    return { success: true };
  },

  /**
   * Delete task
   */
  deleteTask: async (_taskId: string): Promise<{ success: boolean }> => {
    // TODO: Implement when API supports task deletion
    return { success: true };
  },
};
