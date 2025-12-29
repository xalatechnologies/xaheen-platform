/**
 * Project Data Service
 * 
 * Provides a single interface for project data access.
 * Uses Supabase as the PRIMARY source of truth, with local storage as fallback.
 * 
 * Architecture:
 * - READ: Supabase first → Local fallback
 * - WRITE: Supabase + Local (dual write for offline support)
 * - SYNC: Merges local-only projects to Supabase on connection
 */

import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseConfig, isSupabaseConfigured } from './config';
import { projectStore } from '../project-store';
import { DEFAULT_PROJECT_SETTINGS } from '../../shared/constants';
import type { Project, Task, ProjectSettings } from '../../shared/types';

// Supabase project row type
interface SupabaseProjectRow {
  id: string;
  user_id: string;
  name: string;
  source: 'github' | 'local';
  github_repo: string | null;
  github_url: string | null;
  github_branch: string | null;
  status: 'active' | 'archived' | 'deleted';
  created_at: string;
  updated_at: string;
  last_synced_at: string | null;
  local_path: string | null;
}

// Service state
interface ServiceState {
  initialized: boolean;
  online: boolean;
  lastSyncAt: Date | null;
  pendingSync: number;
}

/**
 * Project Data Service
 */
class ProjectService {
  private client: SupabaseClient | null = null;
  private userId: string | null = null;
  private realtimeChannel: RealtimeChannel | null = null;
  private onChangeCallbacks: Set<(projects: Project[]) => void> = new Set();
  
  private state: ServiceState = {
    initialized: false,
    online: false,
    lastSyncAt: null,
    pendingSync: 0,
  };

  /**
   * Initialize the service
   * 
   * For Desktop: Uses service role key if available (no user auth required)
   * For Web: Uses anon key + user authentication
   */
  async initialize(): Promise<boolean> {
    if (this.state.initialized) {
      return this.state.online;
    }

    const config = getSupabaseConfig();
    if (!config) {
      console.warn('[ProjectService] Supabase not configured, using local-only mode');
      console.warn('[ProjectService] Set SUPABASE_URL and SUPABASE_ANON_KEY in .env to enable sync');
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }

    try {
      // Use service role key for Desktop system operations (bypasses RLS)
      const key = config.serviceRoleKey || config.anonKey;
      this.client = createClient(config.url, key);
      
      // Try to get authenticated user
      const { data: { user } } = await this.client.auth.getUser();
      
      if (user) {
        // User is authenticated - use their ID
        this.userId = user.id;
        console.log('[ProjectService] Using authenticated user:', user.email);
      } else if (config.serviceRoleKey) {
        // No user but have service role key - use system identifier
        // Generate a deterministic ID from the machine for Desktop projects
        this.userId = 'desktop-system-user';
        console.log('[ProjectService] Using service role key for system operations');
      } else {
        // No user and no service role key - can't sync
        console.warn('[ProjectService] No authenticated user and no service role key');
        console.warn('[ProjectService] Set SUPABASE_SERVICE_ROLE_KEY for Desktop sync without login');
        this.state.initialized = true;
        this.state.online = false;
        return false;
      }
      
      this.state.online = true;
      this.state.initialized = true;
      
      // Set up realtime subscription
      this.setupRealtimeSubscription();
      
      // Sync unsynced local projects to Supabase
      await this.syncLocalProjectsToCloud();
      
      console.log('[ProjectService] Initialized successfully, online:', this.state.online);
      return true;
    } catch (error) {
      console.error('[ProjectService] Failed to initialize:', error);
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }
  }

  /**
   * Get service state
   */
  getState(): ServiceState {
    return { ...this.state };
  }

  /**
   * Check if online (connected to Supabase)
   */
  isOnline(): boolean {
    return this.state.online;
  }

  // ============================================
  // Project Operations
  // ============================================

  /**
   * Get all projects
   * Reads from Supabase first, falls back to local store
   */
  async getProjects(): Promise<Project[]> {
    // Try Supabase first if online
    if (this.state.online && this.client && this.userId) {
      try {
        const { data, error } = await this.client
          .from('projects')
          .select('*')
          .eq('user_id', this.userId)
          .eq('status', 'active')
          .order('updated_at', { ascending: false });

        if (!error && data) {
          const projects = data.map(row => this.toProject(row as SupabaseProjectRow));
          console.log(`[ProjectService] Loaded ${projects.length} projects from Supabase`);
          return projects;
        }
        
        console.warn('[ProjectService] Supabase query failed, falling back to local:', error);
      } catch (error) {
        console.error('[ProjectService] Supabase error, using local fallback:', error);
        this.state.online = false;
      }
    }

    // Fallback to local store
    const localProjects = projectStore.getProjects();
    console.log(`[ProjectService] Loaded ${localProjects.length} projects from local store`);
    return localProjects;
  }

  /**
   * Get a single project by ID
   */
  async getProject(projectId: string): Promise<Project | null> {
    // Try Supabase first if online
    if (this.state.online && this.client && this.userId) {
      try {
        const { data, error } = await this.client
          .from('projects')
          .select('*')
          .eq('id', projectId)
          .eq('user_id', this.userId)
          .single();

        if (!error && data) {
          return this.toProject(data as SupabaseProjectRow);
        }
      } catch (error) {
        console.warn('[ProjectService] Supabase error, using local fallback:', error);
      }
    }

    // Fallback to local store
    return projectStore.getProject(projectId) || null;
  }

  /**
   * Create a new project
   * Writes to both Supabase and local store
   */
  async createProject(params: {
    name: string;
    path: string;
    source?: 'github' | 'local';
    githubRepo?: string;
    githubUrl?: string;
    githubBranch?: string;
  }): Promise<Project | null> {
    // Always create in local store first (for offline support)
    const localProject = projectStore.addProject(params.path, params.name);

    // Then sync to Supabase if online
    if (this.state.online && this.client && this.userId) {
      try {
        const projectData = {
          user_id: this.userId,
          name: params.name,
          source: params.source || 'local',
          local_path: params.path,
          github_repo: params.githubRepo || null,
          github_url: params.githubUrl || null,
          github_branch: params.githubBranch || 'main',
          status: 'active' as const,
        };

        const { data, error } = await this.client
          .from('projects')
          .insert(projectData)
          .select()
          .single();

        if (!error && data) {
          console.log('[ProjectService] Created project in Supabase:', data.id);
          // Update local project with Supabase ID if needed
          return this.toProject(data as SupabaseProjectRow);
        }
        
        console.warn('[ProjectService] Failed to sync project to Supabase:', error);
        this.state.pendingSync++;
      } catch (error) {
        console.error('[ProjectService] Error creating project in Supabase:', error);
        this.state.pendingSync++;
      }
    }

    return localProject;
  }

  /**
   * Update a project
   */
  async updateProject(projectId: string, updates: Partial<Project>): Promise<Project | null> {
    // Update local store first
    if (updates.settings) {
      projectStore.updateProjectSettings(projectId, updates.settings);
    }

    // Sync to Supabase if online
    if (this.state.online && this.client && this.userId) {
      try {
        const supabaseUpdates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        
        if (updates.name) supabaseUpdates.name = updates.name;
        if (updates.path) supabaseUpdates.local_path = updates.path;

        const { error } = await this.client
          .from('projects')
          .update(supabaseUpdates)
          .eq('id', projectId)
          .eq('user_id', this.userId);

        if (error) {
          console.warn('[ProjectService] Failed to update in Supabase:', error);
          this.state.pendingSync++;
        }
      } catch (error) {
        console.error('[ProjectService] Error updating in Supabase:', error);
        this.state.pendingSync++;
      }
    }

    return projectStore.getProject(projectId) || null;
  }

  /**
   * Delete a project (soft delete)
   */
  async deleteProject(projectId: string): Promise<boolean> {
    // Remove from local store
    const removed = projectStore.removeProject(projectId);

    // Soft delete in Supabase if online
    if (this.state.online && this.client && this.userId) {
      try {
        const { error } = await this.client
          .from('projects')
          .update({ status: 'deleted' })
          .eq('id', projectId)
          .eq('user_id', this.userId);

        if (error) {
          console.warn('[ProjectService] Failed to delete in Supabase:', error);
        }
      } catch (error) {
        console.error('[ProjectService] Error deleting in Supabase:', error);
      }
    }

    return removed;
  }

  // ============================================
  // Realtime & Sync
  // ============================================

  /**
   * Subscribe to project changes
   */
  onProjectsChange(callback: (projects: Project[]) => void): () => void {
    this.onChangeCallbacks.add(callback);
    return () => {
      this.onChangeCallbacks.delete(callback);
    };
  }

  /**
   * Set up realtime subscription for project changes
   */
  private setupRealtimeSubscription(): void {
    if (!this.client || !this.userId) return;

    this.realtimeChannel = this.client
      .channel('projects-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'projects',
          filter: `user_id=eq.${this.userId}`,
        },
        async () => {
          // Refetch and notify all subscribers
          const projects = await this.getProjects();
          this.notifyChange(projects);
        }
      )
      .subscribe();
    
    console.log('[ProjectService] Realtime subscription active');
  }

  /**
   * Notify all subscribers of project changes
   */
  private notifyChange(projects: Project[]): void {
    for (const callback of this.onChangeCallbacks) {
      try {
        callback(projects);
      } catch (error) {
        console.error('[ProjectService] Error in change callback:', error);
      }
    }
  }

  /**
   * Sync local-only projects to Supabase
   */
  private async syncLocalProjectsToCloud(): Promise<void> {
    if (!this.client || !this.userId) return;

    const localProjects = projectStore.getProjects();
    
    // Get existing Supabase projects by local_path
    const { data: cloudProjects } = await this.client
      .from('projects')
      .select('local_path')
      .eq('user_id', this.userId)
      .eq('status', 'active');

    const cloudPaths = new Set((cloudProjects || []).map(p => p.local_path));

    // Find local-only projects
    const unsyncedProjects = localProjects.filter(p => !cloudPaths.has(p.path));

    if (unsyncedProjects.length > 0) {
      console.log(`[ProjectService] Syncing ${unsyncedProjects.length} local projects to Supabase`);
      
      for (const project of unsyncedProjects) {
        try {
          await this.client
            .from('projects')
            .insert({
              user_id: this.userId,
              name: project.name,
              source: project.source || 'local',
              local_path: project.path,
              status: 'active',
            });
        } catch (error) {
          console.error(`[ProjectService] Failed to sync project ${project.name}:`, error);
        }
      }

      this.state.lastSyncAt = new Date();
    }
  }

  // ============================================
  // Conversion Helpers
  // ============================================

  /**
   * Convert Supabase row to Project type
   */
  private toProject(row: SupabaseProjectRow): Project {
    return {
      id: row.id,
      name: row.name,
      path: row.local_path || row.github_url || '',
      autoBuildPath: '', // Will be set by project-initializer
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      settings: { ...DEFAULT_PROJECT_SETTINGS } as ProjectSettings,
      source: row.source,
      githubRepo: row.github_repo || undefined,
      githubUrl: row.github_url || undefined,
      githubBranch: row.github_branch || undefined,
    };
  }

  /**
   * Cleanup on app exit
   */
  async dispose(): Promise<void> {
    if (this.realtimeChannel) {
      await this.realtimeChannel.unsubscribe();
      this.realtimeChannel = null;
    }
    this.client = null;
    this.state.initialized = false;
  }
}

// Export singleton instance
export const projectService = new ProjectService();
