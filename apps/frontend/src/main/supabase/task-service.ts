/**
 * Task Service
 * 
 * Provides a single interface for task data access.
 * Uses Supabase as the ONLY source of truth - no more .xaheen folder scanning.
 * 
 * Architecture:
 * - READ: From Supabase `tasks` table
 * - WRITE: To Supabase `tasks` table
 * - REALTIME: Subscribes to task changes for live updates
 */

import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';
import type { Task, TaskStatus } from '../../shared/types';

// Supabase task row type (matches schema)
interface SupabaseTaskRow {
  id: string;
  project_id: string;
  spec_id: string | null;
  title: string;
  description: string | null;
  status: 'pending' | 'in_progress' | 'done' | 'blocked' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  assigned_agent: string | null;
  agent_status: string | null;
  depends_on: string[] | null;
  blocks: string[] | null;
  estimated_hours: number | null;
  actual_hours: number | null;
  started_at: string | null;
  completed_at: string | null;
  tags: string[] | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

// Service state
interface ServiceState {
  initialized: boolean;
  online: boolean;
}

/**
 * Task Service - Supabase as ONLY source
 */
class TaskService {
  private client: SupabaseClient | null = null;
  private realtimeChannel: RealtimeChannel | null = null;
  private onChangeCallbacks: Map<string, Set<(tasks: Task[]) => void>> = new Map();
  
  private state: ServiceState = {
    initialized: false,
    online: false,
  };

  /**
   * Initialize the service
   */
  async initialize(): Promise<boolean> {
    if (this.state.initialized) {
      return this.state.online;
    }

    const config = getSupabaseConfig();
    if (!config) {
      console.warn('[TaskService] Supabase not configured');
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }

    try {
      // Use service role key for system operations
      const key = config.serviceRoleKey || config.anonKey;
      this.client = createClient(config.url, key);
      
      this.state.online = true;
      this.state.initialized = true;
      
      console.log('[TaskService] Initialized successfully');
      return true;
    } catch (error) {
      console.error('[TaskService] Failed to initialize:', error);
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }
  }

  /**
   * Check if service is online
   */
  isOnline(): boolean {
    return this.state.online;
  }

  // ============================================
  // Task Operations
  // ============================================

  /**
   * Get all tasks for a project
   */
  async getTasks(projectId: string): Promise<Task[]> {
    if (!this.client || !this.state.online) {
      console.warn('[TaskService] Not online, returning empty array');
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('tasks')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[TaskService] Error fetching tasks:', error);
        return [];
      }

      return (data || []).map(row => this.toTask(row as SupabaseTaskRow, projectId));
    } catch (error) {
      console.error('[TaskService] Exception fetching tasks:', error);
      return [];
    }
  }

  /**
   * Get a single task by ID
   */
  async getTask(taskId: string): Promise<Task | null> {
    if (!this.client || !this.state.online) {
      return null;
    }

    try {
      const { data, error } = await this.client
        .from('tasks')
        .select('*')
        .eq('id', taskId)
        .single();

      if (error || !data) {
        return null;
      }

      return this.toTask(data as SupabaseTaskRow, data.project_id);
    } catch (error) {
      console.error('[TaskService] Error fetching task:', error);
      return null;
    }
  }

  /**
   * Create a new task
   */
  async createTask(params: {
    projectId: string;
    specId?: string;
    title: string;
    description?: string;
    priority?: 'low' | 'medium' | 'high' | 'critical';
    tags?: string[];
    metadata?: Record<string, unknown>;
  }): Promise<Task | null> {
    if (!this.client || !this.state.online) {
      console.warn('[TaskService] Not online, cannot create task');
      return null;
    }

    try {
      const taskData = {
        project_id: params.projectId,
        spec_id: params.specId || null,
        title: params.title,
        description: params.description || null,
        status: 'pending' as const,
        priority: params.priority || 'medium',
        tags: params.tags || null,
        metadata: params.metadata || null,
      };

      const { data, error } = await this.client
        .from('tasks')
        .insert(taskData)
        .select()
        .single();

      if (error || !data) {
        console.error('[TaskService] Error creating task:', error);
        return null;
      }

      console.log('[TaskService] Created task:', data.id);
      return this.toTask(data as SupabaseTaskRow, params.projectId);
    } catch (error) {
      console.error('[TaskService] Exception creating task:', error);
      return null;
    }
  }

  /**
   * Update task status
   */
  async updateTaskStatus(
    taskId: string,
    status: 'pending' | 'in_progress' | 'done' | 'blocked' | 'cancelled',
    agentStatus?: string
  ): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const updateData: Record<string, unknown> = { status };
      
      if (agentStatus !== undefined) {
        updateData.agent_status = agentStatus;
      }
      
      if (status === 'in_progress' && !updateData.started_at) {
        updateData.started_at = new Date().toISOString();
      }
      
      if (status === 'done') {
        updateData.completed_at = new Date().toISOString();
      }

      const { error } = await this.client
        .from('tasks')
        .update(updateData)
        .eq('id', taskId);

      if (error) {
        console.error('[TaskService] Error updating status:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[TaskService] Exception updating status:', error);
      return false;
    }
  }

  /**
   * Update task
   */
  async updateTask(
    taskId: string,
    updates: Partial<{
      title: string;
      description: string;
      priority: 'low' | 'medium' | 'high' | 'critical';
      assignedAgent: string;
      estimatedHours: number;
      actualHours: number;
      tags: string[];
      metadata: Record<string, unknown>;
    }>
  ): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const updateData: Record<string, unknown> = {};
      
      if (updates.title !== undefined) updateData.title = updates.title;
      if (updates.description !== undefined) updateData.description = updates.description;
      if (updates.priority !== undefined) updateData.priority = updates.priority;
      if (updates.assignedAgent !== undefined) updateData.assigned_agent = updates.assignedAgent;
      if (updates.estimatedHours !== undefined) updateData.estimated_hours = updates.estimatedHours;
      if (updates.actualHours !== undefined) updateData.actual_hours = updates.actualHours;
      if (updates.tags !== undefined) updateData.tags = updates.tags;
      if (updates.metadata !== undefined) updateData.metadata = updates.metadata;

      const { error } = await this.client
        .from('tasks')
        .update(updateData)
        .eq('id', taskId);

      if (error) {
        console.error('[TaskService] Error updating task:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[TaskService] Exception updating task:', error);
      return false;
    }
  }

  /**
   * Delete a task
   */
  async deleteTask(taskId: string): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const { error } = await this.client
        .from('tasks')
        .delete()
        .eq('id', taskId);

      if (error) {
        console.error('[TaskService] Error deleting task:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[TaskService] Exception deleting task:', error);
      return false;
    }
  }

  // ============================================
  // Realtime Subscriptions
  // ============================================

  /**
   * Subscribe to task changes for a project
   */
  subscribeToTasks(
    projectId: string,
    callback: (tasks: Task[]) => void
  ): () => void {
    if (!this.client) {
      return () => {};
    }

    // Track callback
    if (!this.onChangeCallbacks.has(projectId)) {
      this.onChangeCallbacks.set(projectId, new Set());
    }
    this.onChangeCallbacks.get(projectId)!.add(callback);

    // Set up realtime channel if not already
    if (!this.realtimeChannel) {
      this.realtimeChannel = this.client
        .channel('tasks-realtime')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'tasks',
          },
          async (payload) => {
            const affectedProjectId = (payload.new as SupabaseTaskRow)?.project_id ||
                                     (payload.old as SupabaseTaskRow)?.project_id;
            
            if (affectedProjectId) {
              // Refetch tasks for affected project
              const tasks = await this.getTasks(affectedProjectId);
              const callbacks = this.onChangeCallbacks.get(affectedProjectId);
              if (callbacks) {
                for (const cb of callbacks) {
                  try {
                    cb(tasks);
                  } catch (e) {
                    console.error('[TaskService] Callback error:', e);
                  }
                }
              }
            }
          }
        )
        .subscribe();
    }

    // Return unsubscribe function
    return () => {
      const callbacks = this.onChangeCallbacks.get(projectId);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.onChangeCallbacks.delete(projectId);
        }
      }
    };
  }

  // ============================================
  // Conversion Helpers
  // ============================================

  /**
   * Convert Supabase row to Task type
   */
  private toTask(row: SupabaseTaskRow, projectId: string): Task {
    // Map Supabase status to frontend TaskStatus
    const statusMap: Record<string, TaskStatus> = {
      'pending': 'backlog',
      'in_progress': 'in_progress',
      'done': 'done',
      'blocked': 'human_review',
      'cancelled': 'done',
    };

    // Map Supabase priority to TaskPriority ('critical' -> 'urgent')
    const priorityMap: Record<string, 'low' | 'medium' | 'high' | 'urgent' | undefined> = {
      'low': 'low',
      'medium': 'medium',
      'high': 'high',
      'critical': 'urgent',
    };

    // Build TaskMetadata from row data
    const metadata = {
      priority: priorityMap[row.priority],
      // Store additional Supabase fields that don't have direct TaskMetadata equivalents
      // in the nested metadata object for now
      ...(row.metadata || {}),
    };

    return {
      id: row.id,
      specId: row.spec_id || row.id, // Use task ID as specId if no spec
      projectId,
      title: row.title,
      description: row.description || '',
      status: statusMap[row.status] || 'backlog',
      subtasks: [], // Subtasks will be separate table or in metadata
      logs: [],
      metadata,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  /**
   * Cleanup
   */
  async dispose(): Promise<void> {
    if (this.realtimeChannel) {
      await this.realtimeChannel.unsubscribe();
      this.realtimeChannel = null;
    }
    this.onChangeCallbacks.clear();
    this.client = null;
    this.state.initialized = false;
  }
}

// Export singleton instance
export const taskService = new TaskService();
