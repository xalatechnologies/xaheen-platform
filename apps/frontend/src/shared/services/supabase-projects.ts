/**
 * Supabase Projects Service
 * 
 * CRUD operations for projects stored in Supabase.
 * Used by Web app and can be queried by MCP server.
 */

import { supabase, isSupabaseAvailable, type SupabaseProject, type ProjectInsert, type ProjectUpdate, getCurrentUser } from './supabase-client';
import { DEFAULT_PROJECT_SETTINGS } from '../constants';
import type { Project, ProjectSettings } from '../types';

/**
 * Convert Supabase project to app Project format
 */
function toAppProject(supabaseProject: SupabaseProject): Project {
  return {
    id: supabaseProject.id,
    name: supabaseProject.name,
    path: supabaseProject.github_url || supabaseProject.local_path || '',
    autoBuildPath: supabaseProject.github_url || '', // GitHub projects are always "initialized"
    createdAt: new Date(supabaseProject.created_at),
    updatedAt: new Date(supabaseProject.updated_at),
    settings: { ...DEFAULT_PROJECT_SETTINGS } as ProjectSettings,
    source: supabaseProject.source,
    githubRepo: supabaseProject.github_repo || undefined,
    githubUrl: supabaseProject.github_url || undefined,
    githubBranch: supabaseProject.github_branch || undefined,
  };
}

/**
 * Get all active projects for current user
 */
export async function getProjects(): Promise<{ success: boolean; data: Project[] }> {
  try {
    if (!supabase) {
      return { success: false, data: [] };
    }

    const user = await getCurrentUser();
    if (!user) {
      return { success: false, data: [] };
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('[SupabaseProjects] Error fetching projects:', error);
      return { success: false, data: [] };
    }

    return {
      success: true,
      data: data.map(toAppProject),
    };
  } catch (error) {
    console.error('[SupabaseProjects] Exception fetching projects:', error);
    return { success: false, data: [] };
  }
}

/**
 * Get a single project by ID
 */
export async function getProject(projectId: string): Promise<{ success: boolean; data: Project | null }> {
  try {
    if (!supabase) {
      return { success: false, data: null };
    }

    const user = await getCurrentUser();
    if (!user) {
      return { success: false, data: null };
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (error || !data) {
      console.error('[SupabaseProjects] Error fetching project:', error);
      return { success: false, data: null };
    }

    return {
      success: true,
      data: toAppProject(data),
    };
  } catch (error) {
    console.error('[SupabaseProjects] Exception fetching project:', error);
    return { success: false, data: null };
  }
}

/**
 * Create a new project (from GitHub import)
 */
export async function createProject(params: {
  name: string;
  githubRepo: string;
  githubUrl: string;
  githubBranch?: string;
}): Promise<{ success: boolean; data: Project | null }> {
  try {
    if (!supabase) {
      return { success: false, data: null };
    }

    const user = await getCurrentUser();
    if (!user) {
      throw new Error('User not authenticated');
    }

    const projectData: ProjectInsert = {
      user_id: user.id,
      name: params.name,
      source: 'github',
      github_repo: params.githubRepo,
      github_url: params.githubUrl,
      github_branch: params.githubBranch || 'main',
      status: 'active',
    };

    const { data, error } = await supabase
      .from('projects')
      .insert(projectData)
      .select()
      .single();

    if (error || !data) {
      console.error('[SupabaseProjects] Error creating project:', error);
      return { success: false, data: null };
    }

    return {
      success: true,
      data: toAppProject(data),
    };
  } catch (error) {
    console.error('[SupabaseProjects] Exception creating project:', error);
    return { success: false, data: null };
  }
}

/**
 * Update a project
 */
export async function updateProject(
  projectId: string,
  updates: ProjectUpdate
): Promise<{ success: boolean; data: Project | null }> {
  try {
    if (!supabase) {
      return { success: false, data: null };
    }

    const user = await getCurrentUser();
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('projects')
      .update(updates)
      .eq('id', projectId)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error || !data) {
      console.error('[SupabaseProjects] Error updating project:', error);
      return { success: false, data: null };
    }

    return {
      success: true,
      data: toAppProject(data),
    };
  } catch (error) {
    console.error('[SupabaseProjects] Exception updating project:', error);
    return { success: false, data: null };
  }
}

/**
 * Delete a project (soft delete - mark as deleted)
 */
export async function deleteProject(projectId: string): Promise<{ success: boolean }> {
  try {
    if (!supabase) {
      return { success: false };
    }

    const user = await getCurrentUser();
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { error } = await supabase
      .from('projects')
      .update({ status: 'deleted' })
      .eq('id', projectId)
      .eq('user_id', user.id);

    if (error) {
      console.error('[SupabaseProjects] Error deleting project:', error);
      return { success: false };
    }

    return { success: true };
  } catch (error) {
    console.error('[SupabaseProjects] Exception deleting project:', error);
    return { success: false };
  }
}

/**
 * Find project by GitHub repo
 */
export async function findProjectByGitHubRepo(
  githubRepo: string
): Promise<{ success: boolean; data: Project | null }> {
  try {
    if (!supabase) {
      return { success: false, data: null };
    }

    const user = await getCurrentUser();
    if (!user) {
      return { success: false, data: null };
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', user.id)
      .eq('github_repo', githubRepo)
      .eq('status', 'active')
      .maybeSingle();

    if (error) {
      console.error('[SupabaseProjects] Error finding project by repo:', error);
      return { success: false, data: null };
    }

    if (!data) {
      return { success: true, data: null };
    }

    return {
      success: true,
      data: toAppProject(data),
    };
  } catch (error) {
    console.error('[SupabaseProjects] Exception finding project by repo:', error);
    return { success: false, data: null };
  }
}

/**
 * Subscribe to realtime project updates
 */
export function subscribeToProjects(
  callback: (projects: Project[]) => void
): () => void {
  if (!supabase) {
    console.warn('[SupabaseProjects] Cannot subscribe - Supabase not configured');
    return () => {}; // No-op unsubscribe
  }

  const channel = supabase
    .channel('projects-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'projects',
      },
      async () => {
        // Refetch all projects when any change occurs
        const result = await getProjects();
        if (result.success) {
          callback(result.data);
        }
      }
    )
    .subscribe();

  // Return unsubscribe function
  return () => {
    supabase?.removeChannel(channel);
  };
}
