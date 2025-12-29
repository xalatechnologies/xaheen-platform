/**
 * Roadmap Service
 * 
 * Manages roadmap items in Supabase.
 * Syncs phases, features, milestones for project planning.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

// Supabase roadmap row
interface SupabaseRoadmapRow {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  item_type: 'phase' | 'feature' | 'milestone';
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  priority: number;
  parent_id: string | null;
  start_date: string | null;
  end_date: string | null;
  completion_percent: number;
  linked_tasks: string[] | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

// Roadmap item type
export interface RoadmapItem {
  id: string;
  projectId: string;
  title: string;
  description: string;
  itemType: 'phase' | 'feature' | 'milestone';
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  priority: number;
  parentId: string | null;
  startDate: string | null;
  endDate: string | null;
  completionPercent: number;
  linkedTasks: string[];
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Roadmap Service - Supabase storage
 */
class RoadmapService {
  private client: SupabaseClient | null = null;
  private online = false;

  async initialize(): Promise<boolean> {
    const config = getSupabaseConfig();
    if (!config) return false;

    try {
      this.client = createClient(config.url, config.serviceRoleKey || config.anonKey);
      this.online = true;
      console.log('[RoadmapService] Initialized');
      return true;
    } catch {
      return false;
    }
  }

  isOnline(): boolean {
    return this.online;
  }

  // ============================================
  // CRUD Operations
  // ============================================

  async getRoadmapItems(projectId: string): Promise<RoadmapItem[]> {
    if (!this.client || !this.online) return [];

    try {
      const { data, error } = await this.client
        .from('roadmap_items')
        .select('*')
        .eq('project_id', projectId)
        .order('priority', { ascending: true });

      if (error) return [];
      return (data || []).map(row => this.toRoadmapItem(row as SupabaseRoadmapRow));
    } catch {
      return [];
    }
  }

  async getPhases(projectId: string): Promise<RoadmapItem[]> {
    if (!this.client) return [];

    const { data } = await this.client
      .from('roadmap_items')
      .select('*')
      .eq('project_id', projectId)
      .eq('item_type', 'phase')
      .order('priority');

    return (data || []).map(row => this.toRoadmapItem(row as SupabaseRoadmapRow));
  }

  async createRoadmapItem(params: {
    projectId: string;
    title: string;
    description?: string;
    itemType: 'phase' | 'feature' | 'milestone';
    parentId?: string;
    priority?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<RoadmapItem | null> {
    if (!this.client || !this.online) return null;

    try {
      const { data, error } = await this.client
        .from('roadmap_items')
        .insert({
          project_id: params.projectId,
          title: params.title,
          description: params.description || null,
          item_type: params.itemType,
          status: 'planned',
          priority: params.priority || 0,
          parent_id: params.parentId || null,
          start_date: params.startDate || null,
          end_date: params.endDate || null,
          completion_percent: 0,
        })
        .select()
        .single();

      if (error || !data) return null;
      return this.toRoadmapItem(data as SupabaseRoadmapRow);
    } catch {
      return null;
    }
  }

  async updateRoadmapItem(
    itemId: string,
    updates: Partial<{
      title: string;
      description: string;
      status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
      priority: number;
      completionPercent: number;
      startDate: string;
      endDate: string;
    }>
  ): Promise<boolean> {
    if (!this.client) return false;

    try {
      const updateData: Record<string, unknown> = {};
      if (updates.title) updateData.title = updates.title;
      if (updates.description) updateData.description = updates.description;
      if (updates.status) updateData.status = updates.status;
      if (updates.priority !== undefined) updateData.priority = updates.priority;
      if (updates.completionPercent !== undefined) updateData.completion_percent = updates.completionPercent;
      if (updates.startDate) updateData.start_date = updates.startDate;
      if (updates.endDate) updateData.end_date = updates.endDate;

      const { error } = await this.client
        .from('roadmap_items')
        .update(updateData)
        .eq('id', itemId);

      return !error;
    } catch {
      return false;
    }
  }

  async deleteRoadmapItem(itemId: string): Promise<boolean> {
    if (!this.client) return false;

    const { error } = await this.client
      .from('roadmap_items')
      .delete()
      .eq('id', itemId);

    return !error;
  }

  private toRoadmapItem(row: SupabaseRoadmapRow): RoadmapItem {
    return {
      id: row.id,
      projectId: row.project_id,
      title: row.title,
      description: row.description || '',
      itemType: row.item_type,
      status: row.status,
      priority: row.priority,
      parentId: row.parent_id,
      startDate: row.start_date,
      endDate: row.end_date,
      completionPercent: row.completion_percent,
      linkedTasks: row.linked_tasks || [],
      metadata: row.metadata || {},
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}

export const roadmapService = new RoadmapService();
