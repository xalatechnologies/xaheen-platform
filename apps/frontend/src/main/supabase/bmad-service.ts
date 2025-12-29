/**
 * BMAD Service
 * 
 * Manages BMAD artifacts in Supabase.
 * BMAD = Build, Measure, Analyze, Decide methodology.
 * 
 * Syncs:
 * - PRDs, Architecture docs, Tech specs
 * - Security, Testing, DevOps, UX specs
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';
import type { 
  BMADArtifact, 
  ArtifactType, 
  ArtifactStatus, 
  AgentRole, 
  BMADPhase 
} from '../../shared/types/bmad';

// Supabase BMAD artifact row
interface SupabaseBMADRow {
  id: string;
  project_id: string;
  artifact_type: string;
  title: string;
  content: string;
  summary: string | null;
  generated_by: string;
  phase: string;
  status: string;
  linked_tasks: string[] | null;
  version: number;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  approved_by: string | null;
}

// Service state
interface ServiceState {
  initialized: boolean;
  online: boolean;
}

/**
 * BMAD Service - Supabase artifact storage
 */
class BMADService {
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
      console.warn('[BMADService] Supabase not configured');
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }

    try {
      const key = config.serviceRoleKey || config.anonKey;
      this.client = createClient(config.url, key);
      
      this.state.online = true;
      this.state.initialized = true;
      
      console.log('[BMADService] Initialized successfully');
      return true;
    } catch (error) {
      console.error('[BMADService] Failed to initialize:', error);
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }
  }

  isOnline(): boolean {
    return this.state.online;
  }

  // ============================================
  // Artifact CRUD
  // ============================================

  /**
   * Get all artifacts for a project
   */
  async getArtifacts(projectId: string): Promise<BMADArtifact[]> {
    if (!this.client || !this.state.online) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('bmad_artifacts')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[BMADService] Error fetching artifacts:', error);
        return [];
      }

      return (data || []).map(row => this.toArtifact(row as SupabaseBMADRow));
    } catch (error) {
      console.error('[BMADService] Exception:', error);
      return [];
    }
  }

  /**
   * Get artifacts by type
   */
  async getArtifactsByType(
    projectId: string, 
    type: ArtifactType
  ): Promise<BMADArtifact[]> {
    if (!this.client || !this.state.online) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('bmad_artifacts')
        .select('*')
        .eq('project_id', projectId)
        .eq('artifact_type', type)
        .order('version', { ascending: false });

      if (error) {
        return [];
      }

      return (data || []).map(row => this.toArtifact(row as SupabaseBMADRow));
    } catch {
      return [];
    }
  }

  /**
   * Get artifact by ID
   */
  async getArtifact(artifactId: string): Promise<BMADArtifact | null> {
    if (!this.client || !this.state.online) {
      return null;
    }

    try {
      const { data, error } = await this.client
        .from('bmad_artifacts')
        .select('*')
        .eq('id', artifactId)
        .single();

      if (error || !data) {
        return null;
      }

      return this.toArtifact(data as SupabaseBMADRow);
    } catch {
      return null;
    }
  }

  /**
   * Create a new artifact
   */
  async createArtifact(params: {
    projectId: string;
    type: ArtifactType;
    title: string;
    content: string;
    summary?: string;
    generatedBy: AgentRole;
    phase: BMADPhase;
    linkedTasks?: string[];
  }): Promise<BMADArtifact | null> {
    if (!this.client || !this.state.online) {
      console.warn('[BMADService] Not online');
      return null;
    }

    try {
      const artifactData = {
        project_id: params.projectId,
        artifact_type: params.type,
        title: params.title,
        content: params.content,
        summary: params.summary || null,
        generated_by: params.generatedBy,
        phase: params.phase,
        status: 'draft' as const,
        linked_tasks: params.linkedTasks || null,
        version: 1,
      };

      const { data, error } = await this.client
        .from('bmad_artifacts')
        .insert(artifactData)
        .select()
        .single();

      if (error || !data) {
        console.error('[BMADService] Error creating artifact:', error);
        return null;
      }

      console.log('[BMADService] Created artifact:', data.id);
      return this.toArtifact(data as SupabaseBMADRow);
    } catch (error) {
      console.error('[BMADService] Exception:', error);
      return null;
    }
  }

  /**
   * Update artifact content (creates new version)
   */
  async updateArtifact(
    artifactId: string,
    updates: Partial<{
      title: string;
      content: string;
      summary: string;
      status: ArtifactStatus;
    }>
  ): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const updateData: Record<string, unknown> = {};
      
      if (updates.title) updateData.title = updates.title;
      if (updates.content) updateData.content = updates.content;
      if (updates.summary) updateData.summary = updates.summary;
      if (updates.status) updateData.status = updates.status;

      const { error } = await this.client
        .from('bmad_artifacts')
        .update(updateData)
        .eq('id', artifactId);

      if (error) {
        console.error('[BMADService] Error updating:', error);
        return false;
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Approve an artifact
   */
  async approveArtifact(
    artifactId: string, 
    approvedBy: string
  ): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const { error } = await this.client
        .from('bmad_artifacts')
        .update({
          status: 'approved',
          approved_at: new Date().toISOString(),
          approved_by: approvedBy,
        })
        .eq('id', artifactId);

      return !error;
    } catch {
      return false;
    }
  }

  /**
   * Delete an artifact
   */
  async deleteArtifact(artifactId: string): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const { error } = await this.client
        .from('bmad_artifacts')
        .delete()
        .eq('id', artifactId);

      return !error;
    } catch {
      return false;
    }
  }

  // ============================================
  // Conversion
  // ============================================

  private toArtifact(row: SupabaseBMADRow): BMADArtifact {
    return {
      id: row.id,
      projectId: row.project_id,
      type: row.artifact_type as ArtifactType,
      title: row.title,
      content: row.content,
      summary: row.summary || undefined,
      generatedBy: row.generated_by as AgentRole,
      phase: row.phase as BMADPhase,
      status: row.status as ArtifactStatus,
      linkedTasks: row.linked_tasks || [],
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      approvedAt: row.approved_at || undefined,
      approvedBy: row.approved_by || undefined,
    };
  }
}

// Export singleton
export const bmadService = new BMADService();
