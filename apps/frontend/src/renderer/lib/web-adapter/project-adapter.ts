/**
 * XAHEEN Web Adapter - Project Operations
 * 
 * Uses Supabase for all project operations (no .xaheen folder, cloud-native).
 */

import {
  getProjects,
  getProject,
  createProject,
  deleteProject,
  findProjectByGitHubRepo,
} from '../../../shared/services/supabase-projects';
import type { Project } from '../../../shared/types';

export const projectAdapter = {
  /**
   * List all projects from Supabase
   */
  getProjects: async (): Promise<{ success: boolean; data: Project[] }> => {
    return await getProjects();
  },

  /**
   * Get single project by ID
   */
  getProject: async (
    projectId: string
  ): Promise<{ success: boolean; data: Project | null }> => {
    return await getProject(projectId);
  },

  /**
   * Add new project from GitHub import
   */
  addProject: async (
    githubUrl: string,
    name: string
  ): Promise<{ success: boolean; project?: Project; needsInit?: boolean }> => {
    // Extract owner/repo from GitHub URL
    const match = githubUrl.match(/github\.com\/([^\/]+)\/([^\/\.]+)/);
    if (!match) {
      return { success: false };
    }

    const githubRepo = `${match[1]}/${match[2]}`;

    // Check if project already exists
    const existing = await findProjectByGitHubRepo(githubRepo);
    if (existing.success && existing.data) {
      return {
        success: true,
        project: existing.data,
        needsInit: false,
      };
    }

    // Create new project
    const result = await createProject({
      name,
      githubRepo,
      githubUrl,
      githubBranch: 'main',
    });

    return {
      success: result.success,
      project: result.data || undefined,
      needsInit: false, // No .xaheen folder needed
    };
  },

  /**
   * Remove project (soft delete)
   */
  removeProject: async (
    projectId: string
  ): Promise<{ success: boolean }> => {
    return await deleteProject(projectId);
  },

  /**
   * Initialize project (no-op - no .xaheen folder needed)
   */
  initializeProject: async (
    _projectId: string
  ): Promise<{ success: boolean }> => {
    // No initialization needed - everything is in Supabase
    return { success: true };
  },

  /**
   * Check project version (no-op - no local files)
   */
  checkProjectVersion: async (
    _projectId: string
  ): Promise<{ success: boolean; data: { updateAvailable: false } }> => {
    return { success: true, data: { updateAvailable: false } };
  },

  /**
   * Update project auto-build (no-op - no local .xaheen)
   */
  updateProjectAutoBuild: async (
    _projectId: string
  ): Promise<{ success: boolean }> => {
    return { success: true };
  },

  /**
   * Select folder (not available in web mode)
   */
  selectFolder: async (): Promise<{ success: boolean; data: null }> => {
    console.warn('[WebAdapter] selectFolder not available in web mode');
    return { success: false, data: null };
  },
};
