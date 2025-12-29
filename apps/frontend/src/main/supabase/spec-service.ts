/**
 * Spec Service
 * 
 * Manages specs/PRDs in Supabase with vector embeddings for semantic search.
 * Replaces local .xaheen/specs/*.md files with cloud storage.
 * 
 * Architecture:
 * - Specs stored in `specs` table with full content
 * - Embeddings generated for semantic search
 * - Used by agent context retrieval
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

// Supabase spec row type (matches schema)
interface SupabaseSpecRow {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  content: string;
  status: 'draft' | 'review' | 'approved' | 'rejected' | 'implemented';
  version: number;
  spec_type: string;
  complexity: 'simple' | 'standard' | 'complex' | null;
  estimated_hours: number | null;
  embedding: number[] | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

// Spec type for application use
export interface Spec {
  id: string;
  projectId: string;
  title: string;
  description: string;
  content: string;
  status: 'draft' | 'review' | 'approved' | 'rejected' | 'implemented';
  version: number;
  specType: string;
  complexity: 'simple' | 'standard' | 'complex' | null;
  estimatedHours: number | null;
  createdAt: Date;
  updatedAt: Date;
}

// Service state
interface ServiceState {
  initialized: boolean;
  online: boolean;
}

/**
 * Spec Service - Supabase storage with embeddings
 */
class SpecService {
  private client: SupabaseClient | null = null;
  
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
      console.warn('[SpecService] Supabase not configured');
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }

    try {
      const key = config.serviceRoleKey || config.anonKey;
      this.client = createClient(config.url, key);
      
      this.state.online = true;
      this.state.initialized = true;
      
      console.log('[SpecService] Initialized successfully');
      return true;
    } catch (error) {
      console.error('[SpecService] Failed to initialize:', error);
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
  // Spec Operations
  // ============================================

  /**
   * Get all specs for a project
   */
  async getSpecs(projectId: string): Promise<Spec[]> {
    if (!this.client || !this.state.online) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('specs')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[SpecService] Error fetching specs:', error);
        return [];
      }

      return (data || []).map(row => this.toSpec(row as SupabaseSpecRow));
    } catch (error) {
      console.error('[SpecService] Exception fetching specs:', error);
      return [];
    }
  }

  /**
   * Get a single spec by ID
   */
  async getSpec(specId: string): Promise<Spec | null> {
    if (!this.client || !this.state.online) {
      return null;
    }

    try {
      const { data, error } = await this.client
        .from('specs')
        .select('*')
        .eq('id', specId)
        .single();

      if (error || !data) {
        return null;
      }

      return this.toSpec(data as SupabaseSpecRow);
    } catch (error) {
      console.error('[SpecService] Error fetching spec:', error);
      return null;
    }
  }

  /**
   * Create a new spec
   */
  async createSpec(params: {
    projectId: string;
    title: string;
    description?: string;
    content: string;
    specType?: string;
    complexity?: 'simple' | 'standard' | 'complex';
  }): Promise<Spec | null> {
    if (!this.client || !this.state.online) {
      console.warn('[SpecService] Not online, cannot create spec');
      return null;
    }

    try {
      const specData = {
        project_id: params.projectId,
        title: params.title,
        description: params.description || null,
        content: params.content,
        status: 'draft' as const,
        version: 1,
        spec_type: params.specType || 'prd',
        complexity: params.complexity || null,
      };

      const { data, error } = await this.client
        .from('specs')
        .insert(specData)
        .select()
        .single();

      if (error || !data) {
        console.error('[SpecService] Error creating spec:', error);
        return null;
      }

      console.log('[SpecService] Created spec:', data.id);
      
      // Generate embedding in background (non-blocking)
      this.generateEmbedding(data.id, params.content).catch(err => {
        console.warn('[SpecService] Failed to generate embedding:', err);
      });

      return this.toSpec(data as SupabaseSpecRow);
    } catch (error) {
      console.error('[SpecService] Exception creating spec:', error);
      return null;
    }
  }

  /**
   * Update a spec
   */
  async updateSpec(
    specId: string,
    updates: Partial<{
      title: string;
      description: string;
      content: string;
      status: 'draft' | 'review' | 'approved' | 'rejected' | 'implemented';
      complexity: 'simple' | 'standard' | 'complex';
    }>
  ): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const updateData: Record<string, unknown> = {};
      
      if (updates.title !== undefined) updateData.title = updates.title;
      if (updates.description !== undefined) updateData.description = updates.description;
      if (updates.content !== undefined) updateData.content = updates.content;
      if (updates.status !== undefined) updateData.status = updates.status;
      if (updates.complexity !== undefined) updateData.complexity = updates.complexity;

      const { error } = await this.client
        .from('specs')
        .update(updateData)
        .eq('id', specId);

      if (error) {
        console.error('[SpecService] Error updating spec:', error);
        return false;
      }

      // Re-generate embedding if content changed
      if (updates.content) {
        this.generateEmbedding(specId, updates.content).catch(err => {
          console.warn('[SpecService] Failed to update embedding:', err);
        });
      }

      return true;
    } catch (error) {
      console.error('[SpecService] Exception updating spec:', error);
      return false;
    }
  }

  /**
   * Delete a spec
   */
  async deleteSpec(specId: string): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const { error } = await this.client
        .from('specs')
        .delete()
        .eq('id', specId);

      if (error) {
        console.error('[SpecService] Error deleting spec:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[SpecService] Exception deleting spec:', error);
      return false;
    }
  }

  // ============================================
  // Semantic Search
  // ============================================

  /**
   * Search specs by semantic similarity
   * Uses the search_project_content RPC function
   */
  async searchSpecs(
    projectId: string,
    query: string,
    limit: number = 5
  ): Promise<Spec[]> {
    if (!this.client || !this.state.online) {
      return [];
    }

    try {
      // Generate embedding for query
      const queryEmbedding = await this.getEmbedding(query);
      if (!queryEmbedding) {
        // Fall back to text search if embedding fails
        return this.textSearchSpecs(projectId, query, limit);
      }

      // Use RPC for vector search
      const { data, error } = await this.client.rpc('search_project_content', {
        p_project_id: projectId,
        p_query_embedding: queryEmbedding,
        p_match_count: limit,
      });

      if (error) {
        console.error('[SpecService] Vector search error:', error);
        return this.textSearchSpecs(projectId, query, limit);
      }

      // Filter to only spec results and convert
      const specResults = (data || []).filter((r: { content_type: string }) => r.content_type === 'spec');
      return specResults.map((r: { id: string }) => this.getSpec(r.id)).filter(Boolean) as unknown as Spec[];
    } catch (error) {
      console.error('[SpecService] Search exception:', error);
      return [];
    }
  }

  /**
   * Text-based search fallback
   */
  private async textSearchSpecs(
    projectId: string,
    query: string,
    limit: number
  ): Promise<Spec[]> {
    if (!this.client) return [];

    try {
      const { data, error } = await this.client
        .from('specs')
        .select('*')
        .eq('project_id', projectId)
        .or(`title.ilike.%${query}%,content.ilike.%${query}%`)
        .limit(limit);

      if (error) {
        return [];
      }

      return (data || []).map(row => this.toSpec(row as SupabaseSpecRow));
    } catch {
      return [];
    }
  }

  // ============================================
  // Embedding Helpers
  // ============================================

  /**
   * Generate and store embedding for a spec
   */
  private async generateEmbedding(specId: string, content: string): Promise<void> {
    if (!this.client) return;

    const embedding = await this.getEmbedding(content);
    if (!embedding) return;

    await this.client
      .from('specs')
      .update({ embedding })
      .eq('id', specId);
  }

  /**
   * Get embedding for text using OpenAI or local model
   * Returns null if embedding generation fails
   */
  private async getEmbedding(text: string): Promise<number[] | null> {
    // TODO: Integrate with embedding service (OpenAI ada-002, Ollama, etc.)
    // For now, return null to fall back to text search
    console.log('[SpecService] Embedding generation not yet implemented, using text search fallback');
    return null;
  }

  // ============================================
  // Conversion Helpers
  // ============================================

  /**
   * Convert Supabase row to Spec type
   */
  private toSpec(row: SupabaseSpecRow): Spec {
    return {
      id: row.id,
      projectId: row.project_id,
      title: row.title,
      description: row.description || '',
      content: row.content,
      status: row.status,
      version: row.version,
      specType: row.spec_type,
      complexity: row.complexity,
      estimatedHours: row.estimated_hours,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}

// Export singleton instance
export const specService = new SpecService();
