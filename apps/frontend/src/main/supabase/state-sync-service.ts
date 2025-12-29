/**
 * State Sync Service
 * 
 * Syncs project and task state to Supabase for cloud backup.
 * Provides dual persistence: local file storage + Supabase cloud.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig, isSupabaseConfigured } from './config';
import type { Project, Task, TaskStatus } from '../../shared/types';

interface SyncState {
  lastSyncedAt: string | null;
  pendingChanges: number;
  syncStatus: 'idle' | 'syncing' | 'error' | 'offline';
  lastError: string | null;
}

interface ProjectStateRow {
  id: string;
  external_id: string;
  name: string;
  path: string;
  settings: Record<string, unknown>;
  auto_build_path: string;
  created_at: string;
  updated_at: string;
  user_id?: string;
}

interface TaskStateRow {
  id: string;
  external_id: string;
  project_id: string;
  spec_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  review_reason?: string;
  metadata: Record<string, unknown>;
  execution_progress: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// Roadmap state sync interfaces
interface RoadmapStateRow {
  id: string;
  external_id: string;
  project_id: string;
  version: string;
  vision: string;
  target_audience: Record<string, unknown>;
  phases: Record<string, unknown>[];
  features: Record<string, unknown>[];
  status: string;
  competitor_analysis: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

// Context/Project Index state sync interface
interface ContextStateRow {
  id: string;
  external_id: string;
  project_id: string;
  tech_stack: string[];
  file_structure: Record<string, unknown>;
  dependencies: Record<string, unknown>;
  configuration: Record<string, unknown>;
  git_info: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

// Ideation state sync interface
interface IdeationStateRow {
  id: string;
  external_id: string;
  project_id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

class StateSyncService {
  private client: SupabaseClient | null = null;
  private syncState: SyncState = {
    lastSyncedAt: null,
    pendingChanges: 0,
    syncStatus: 'idle',
    lastError: null
  };
  private syncQueue: Array<() => Promise<void>> = [];
  private isSyncing = false;

  /**
   * Initialize the sync service
   */
  async initialize(): Promise<boolean> {
    if (!isSupabaseConfigured()) {
      console.warn('[StateSyncService] Supabase not configured - running in offline mode');
      this.syncState.syncStatus = 'offline';
      return false;
    }

    const config = getSupabaseConfig();
    if (!config) {
      this.syncState.syncStatus = 'offline';
      return false;
    }

    try {
      this.client = createClient(config.url, config.anonKey);
      this.syncState.syncStatus = 'idle';
      console.log('[StateSyncService] Initialized successfully');
      return true;
    } catch (error) {
      console.error('[StateSyncService] Failed to initialize:', error);
      this.syncState.syncStatus = 'error';
      this.syncState.lastError = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  /**
   * Get current sync state
   */
  getSyncState(): SyncState {
    return { ...this.syncState };
  }

  /**
   * Sync a project to Supabase
   */
  async syncProject(project: Project): Promise<boolean> {
    if (!this.client) {
      this.queueSync(async () => { await this.syncProject(project); });
      return false;
    }

    try {
      this.syncState.syncStatus = 'syncing';

      const row: Partial<ProjectStateRow> = {
        external_id: project.id,
        name: project.name,
        path: project.path,
        settings: JSON.parse(JSON.stringify(project.settings)),
        auto_build_path: project.autoBuildPath || '',
        updated_at: new Date().toISOString()
      };

      const { error } = await this.client
        .from('project_states')
        .upsert(row, { onConflict: 'external_id' });

      if (error) {
        throw error;
      }

      this.syncState.lastSyncedAt = new Date().toISOString();
      this.syncState.syncStatus = 'idle';
      console.log(`[StateSyncService] Synced project: ${project.name}`);
      return true;
    } catch (error) {
      console.error('[StateSyncService] Failed to sync project:', error);
      this.syncState.syncStatus = 'error';
      this.syncState.lastError = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  /**
   * Sync a task to Supabase
   */
  async syncTask(task: Task, projectId: string): Promise<boolean> {
    if (!this.client) {
      this.queueSync(async () => { await this.syncTask(task, projectId); });
      return false;
    }

    try {
      this.syncState.syncStatus = 'syncing';

      const row: Partial<TaskStateRow> = {
        external_id: task.id,
        project_id: projectId,
        spec_id: task.specId,
        title: task.title,
        description: task.description,
        status: task.status,
        review_reason: task.reviewReason,
        metadata: (task.metadata || {}) as Record<string, unknown>,
        execution_progress: (task.executionProgress || {}) as Record<string, unknown>,
        updated_at: new Date().toISOString()
      };

      const { error } = await this.client
        .from('task_states')
        .upsert(row, { onConflict: 'external_id' });

      if (error) {
        throw error;
      }

      this.syncState.lastSyncedAt = new Date().toISOString();
      this.syncState.syncStatus = 'idle';
      return true;
    } catch (error) {
      console.error('[StateSyncService] Failed to sync task:', error);
      this.syncState.syncStatus = 'error';
      this.syncState.lastError = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  /**
   * Sync roadmap to Supabase
   */
  async syncRoadmap(roadmap: unknown, projectId: string): Promise<boolean> {
    if (!this.client) {
      this.queueSync(async () => { await this.syncRoadmap(roadmap, projectId); });
      return false;
    }

    try {
      this.syncState.syncStatus = 'syncing';

      const r = roadmap as {
        id: string;
        version: string;
        vision: string;
        targetAudience: Record<string, unknown>;
        phases: Record<string, unknown>[];
        features: Record<string, unknown>[];
        status: string;
        competitorAnalysis?: Record<string, unknown>;
      };

      const row: Partial<RoadmapStateRow> = {
        external_id: r.id,
        project_id: projectId,
        version: r.version,
        vision: r.vision,
        target_audience: r.targetAudience,
        phases: r.phases,
        features: r.features,
        status: r.status,
        competitor_analysis: r.competitorAnalysis || null,
        updated_at: new Date().toISOString()
      };

      const { error } = await this.client
        .from('roadmap_states')
        .upsert(row, { onConflict: 'external_id' });

      if (error) {
        throw error;
      }

      this.syncState.lastSyncedAt = new Date().toISOString();
      this.syncState.syncStatus = 'idle';
      console.log(`[StateSyncService] Synced roadmap for project: ${projectId}`);
      return true;
    } catch (error) {
      console.error('[StateSyncService] Failed to sync roadmap:', error);
      this.syncState.syncStatus = 'error';
      this.syncState.lastError = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  /**
   * Sync project context/index to Supabase
   */
  async syncContext(context: unknown, projectId: string): Promise<boolean> {
    if (!this.client) {
      this.queueSync(async () => { await this.syncContext(context, projectId); });
      return false;
    }

    try {
      this.syncState.syncStatus = 'syncing';

      const ctx = context as {
        techStack?: string[];
        structure?: Record<string, unknown>;
        dependencies?: Record<string, unknown>;
        configuration?: Record<string, unknown>;
        git?: Record<string, unknown>;
      };

      const row: Partial<ContextStateRow> = {
        external_id: `context-${projectId}`,
        project_id: projectId,
        tech_stack: ctx.techStack || [],
        file_structure: ctx.structure || {},
        dependencies: ctx.dependencies || {},
        configuration: ctx.configuration || {},
        git_info: ctx.git || null,
        updated_at: new Date().toISOString()
      };

      const { error } = await this.client
        .from('context_states')
        .upsert(row, { onConflict: 'external_id' });

      if (error) {
        throw error;
      }

      this.syncState.lastSyncedAt = new Date().toISOString();
      this.syncState.syncStatus = 'idle';
      console.log(`[StateSyncService] Synced context for project: ${projectId}`);
      return true;
    } catch (error) {
      console.error('[StateSyncService] Failed to sync context:', error);
      this.syncState.syncStatus = 'error';
      this.syncState.lastError = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  /**
   * Restore roadmap from Supabase
   */
  async restoreRoadmap(projectId: string): Promise<unknown | null> {
    if (!this.client) {
      return null;
    }

    try {
      const { data, error } = await this.client
        .from('roadmap_states')
        .select('*')
        .eq('project_id', projectId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No rows found
          return null;
        }
        throw error;
      }

      if (!data) {
        return null;
      }

      const row = data as RoadmapStateRow;
      return {
        id: row.external_id,
        projectId: row.project_id,
        version: row.version,
        vision: row.vision,
        targetAudience: row.target_audience,
        phases: row.phases,
        features: row.features,
        status: row.status,
        competitorAnalysis: row.competitor_analysis,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at)
      };
    } catch (error) {
      console.error('[StateSyncService] Failed to restore roadmap:', error);
      return null;
    }
  }

  /**
   * Restore context from Supabase
   */
  async restoreContext(projectId: string): Promise<unknown | null> {
    if (!this.client) {
      return null;
    }

    try {
      const { data, error } = await this.client
        .from('context_states')
        .select('*')
        .eq('project_id', projectId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No rows found
          return null;
        }
        throw error;
      }

      if (!data) {
        return null;
      }

      const row = data as ContextStateRow;
      return {
        techStack: row.tech_stack,
        structure: row.file_structure,
        dependencies: row.dependencies,
        configuration: row.configuration,
        git: row.git_info
      };
    } catch (error) {
      console.error('[StateSyncService] Failed to restore context:', error);
      return null;
    }
  }

  /**
   * Sync all projects and tasks
   */
  async syncAll(projects: Project[], getTasksForProject: (projectId: string) => Task[]): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      this.syncState.syncStatus = 'syncing';
      let success = true;

      for (const project of projects) {
        const projectSynced = await this.syncProject(project);
        if (!projectSynced) {
          success = false;
          continue;
        }

        const tasks = getTasksForProject(project.id);
        for (const task of tasks) {
          const taskSynced = await this.syncTask(task, project.id);
          if (!taskSynced) {
            success = false;
          }
        }
      }

      this.syncState.syncStatus = success ? 'idle' : 'error';
      return success;
    } catch (error) {
      console.error('[StateSyncService] Failed to sync all:', error);
      this.syncState.syncStatus = 'error';
      this.syncState.lastError = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  /**
   * Restore projects from Supabase
   */
  async restoreProjects(): Promise<Project[]> {
    if (!this.client) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('project_states')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) {
        throw error;
      }

      if (!data || data.length === 0) {
        return [];
      }

      return data.map((row: ProjectStateRow) => ({
        id: row.external_id,
        name: row.name,
        path: row.path,
        autoBuildPath: row.auto_build_path,
        settings: row.settings,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at)
      })) as unknown as Project[];
    } catch (error) {
      console.error('[StateSyncService] Failed to restore projects:', error);
      return [];
    }
  }

  /**
   * Restore tasks for a project from Supabase
   */
  async restoreTasks(projectId: string): Promise<Task[]> {
    if (!this.client) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('task_states')
        .select('*')
        .eq('project_id', projectId)
        .order('updated_at', { ascending: false });

      if (error) {
        throw error;
      }

      if (!data || data.length === 0) {
        return [];
      }

      return data.map((row: TaskStateRow) => ({
        id: row.external_id,
        specId: row.spec_id,
        projectId: row.project_id,
        title: row.title,
        description: row.description,
        status: row.status,
        reviewReason: row.review_reason,
        metadata: row.metadata,
        executionProgress: row.execution_progress,
        subtasks: [],
        logs: [],
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at)
      })) as unknown as Task[];
    } catch (error) {
      console.error('[StateSyncService] Failed to restore tasks:', error);
      return [];
    }
  }

  /**
   * Queue a sync operation for when connection is restored
   */
  private queueSync(operation: () => Promise<void>): void {
    this.syncQueue.push(operation);
    this.syncState.pendingChanges = this.syncQueue.length;
  }

  /**
   * Process queued sync operations
   */
  async processQueue(): Promise<void> {
    if (this.isSyncing || this.syncQueue.length === 0 || !this.client) {
      return;
    }

    this.isSyncing = true;
    
    while (this.syncQueue.length > 0) {
      const operation = this.syncQueue.shift();
      if (operation) {
        try {
          await operation();
        } catch (error) {
          console.error('[StateSyncService] Queue operation failed:', error);
        }
      }
      this.syncState.pendingChanges = this.syncQueue.length;
    }

    this.isSyncing = false;
  }

  /**
   * Check if Supabase is available
   */
  isAvailable(): boolean {
    return this.client !== null && this.syncState.syncStatus !== 'offline';
  }
}

// Export singleton instance
export const stateSyncService = new StateSyncService();
