/**
 * Insights Service
 * 
 * Manages task learnings and insights in Supabase.
 * Captures lessons learned, codebase discoveries, and recommendations.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

// Supabase row types
interface SupabaseInsightRow {
  id: string;
  project_id: string;
  task_id: string | null;
  insight_type: 'learning' | 'discovery' | 'recommendation' | 'pattern';
  title: string;
  content: string;
  category: string | null;
  tags: string[] | null;
  confidence: number;
  source_agent: string | null;
  embedding: number[] | null;
  created_at: string;
  updated_at: string;
}

// Insight type
export interface Insight {
  id: string;
  projectId: string;
  taskId: string | null;
  insightType: 'learning' | 'discovery' | 'recommendation' | 'pattern';
  title: string;
  content: string;
  category: string | null;
  tags: string[];
  confidence: number;
  sourceAgent: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Insights Service - Knowledge capture
 */
class InsightsService {
  private client: SupabaseClient | null = null;
  private online = false;

  async initialize(): Promise<boolean> {
    const config = getSupabaseConfig();
    if (!config) return false;

    try {
      this.client = createClient(config.url, config.serviceRoleKey || config.anonKey);
      this.online = true;
      console.log('[InsightsService] Initialized');
      return true;
    } catch {
      return false;
    }
  }

  isOnline(): boolean {
    return this.online;
  }

  // ============================================
  // Insight Operations
  // ============================================

  async getInsights(projectId: string): Promise<Insight[]> {
    if (!this.client || !this.online) return [];

    try {
      const { data, error } = await this.client
        .from('task_learnings')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) return [];
      return (data || []).map(row => this.toInsight(row as SupabaseInsightRow));
    } catch {
      return [];
    }
  }

  async getInsightsByTask(taskId: string): Promise<Insight[]> {
    if (!this.client) return [];

    const { data } = await this.client
      .from('task_learnings')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at', { ascending: false });

    return (data || []).map(row => this.toInsight(row as SupabaseInsightRow));
  }

  async getInsightsByType(
    projectId: string,
    type: 'learning' | 'discovery' | 'recommendation' | 'pattern'
  ): Promise<Insight[]> {
    if (!this.client) return [];

    const { data } = await this.client
      .from('task_learnings')
      .select('*')
      .eq('project_id', projectId)
      .eq('insight_type', type);

    return (data || []).map(row => this.toInsight(row as SupabaseInsightRow));
  }

  async createInsight(params: {
    projectId: string;
    taskId?: string;
    insightType: 'learning' | 'discovery' | 'recommendation' | 'pattern';
    title: string;
    content: string;
    category?: string;
    tags?: string[];
    confidence?: number;
    sourceAgent?: string;
  }): Promise<Insight | null> {
    if (!this.client || !this.online) return null;

    try {
      const { data, error } = await this.client
        .from('task_learnings')
        .insert({
          project_id: params.projectId,
          task_id: params.taskId || null,
          insight_type: params.insightType,
          title: params.title,
          content: params.content,
          category: params.category || null,
          tags: params.tags || null,
          confidence: params.confidence || 0.8,
          source_agent: params.sourceAgent || null,
        })
        .select()
        .single();

      if (error || !data) return null;
      console.log('[InsightsService] Created insight:', data.id);
      return this.toInsight(data as SupabaseInsightRow);
    } catch {
      return null;
    }
  }

  async searchInsights(projectId: string, query: string, limit = 10): Promise<Insight[]> {
    if (!this.client) return [];

    try {
      const { data } = await this.client
        .from('task_learnings')
        .select('*')
        .eq('project_id', projectId)
        .or(`title.ilike.%${query}%,content.ilike.%${query}%`)
        .limit(limit);

      return (data || []).map(row => this.toInsight(row as SupabaseInsightRow));
    } catch {
      return [];
    }
  }

  private toInsight(row: SupabaseInsightRow): Insight {
    return {
      id: row.id,
      projectId: row.project_id,
      taskId: row.task_id,
      insightType: row.insight_type,
      title: row.title,
      content: row.content,
      category: row.category,
      tags: row.tags || [],
      confidence: row.confidence,
      sourceAgent: row.source_agent,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}

export const insightsService = new InsightsService();
