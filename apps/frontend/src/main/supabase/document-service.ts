/**
 * Document Service
 * 
 * Manages knowledge base documents in Supabase with vector embeddings.
 * Replaces local .xaheen/kb/ files with cloud storage.
 * 
 * Architecture:
 * - Documents stored in `documents` table
 * - Assets stored in Supabase Storage buckets
 * - Embeddings for semantic search
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

// Supabase document row type
interface SupabaseDocumentRow {
  id: string;
  project_id: string;
  path: string;
  title: string;
  content_type: string;
  status: 'draft' | 'published' | 'archived';
  summary: string | null;
  content: string | null;
  raw_content: string | null;
  embedding: number[] | null;
  created_at: string;
  updated_at: string;
}

// Document type for application use
export interface Document {
  id: string;
  projectId: string;
  path: string;
  title: string;
  contentType: string;
  status: 'draft' | 'published' | 'archived';
  summary: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

// Service state
interface ServiceState {
  initialized: boolean;
  online: boolean;
}

/**
 * Document Service - KB storage in Supabase
 */
class DocumentService {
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
      console.warn('[DocumentService] Supabase not configured');
      this.state.initialized = true;
      this.state.online = false;
      return false;
    }

    try {
      const key = config.serviceRoleKey || config.anonKey;
      this.client = createClient(config.url, key);
      
      this.state.online = true;
      this.state.initialized = true;
      
      console.log('[DocumentService] Initialized successfully');
      return true;
    } catch (error) {
      console.error('[DocumentService] Failed to initialize:', error);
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
  // Document Operations
  // ============================================

  /**
   * Get all documents for a project
   */
  async getDocuments(projectId: string): Promise<Document[]> {
    if (!this.client || !this.state.online) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('documents')
        .select('*')
        .eq('project_id', projectId)
        .eq('status', 'published')
        .order('path', { ascending: true });

      if (error) {
        console.error('[DocumentService] Error fetching documents:', error);
        return [];
      }

      return (data || []).map(row => this.toDocument(row as SupabaseDocumentRow));
    } catch (error) {
      console.error('[DocumentService] Exception fetching documents:', error);
      return [];
    }
  }

  /**
   * Get a document by path
   */
  async getDocumentByPath(projectId: string, path: string): Promise<Document | null> {
    if (!this.client || !this.state.online) {
      return null;
    }

    try {
      const { data, error } = await this.client
        .from('documents')
        .select('*')
        .eq('project_id', projectId)
        .eq('path', path)
        .single();

      if (error || !data) {
        return null;
      }

      return this.toDocument(data as SupabaseDocumentRow);
    } catch (error) {
      console.error('[DocumentService] Error fetching document:', error);
      return null;
    }
  }

  /**
   * Create or update a document
   */
  async upsertDocument(params: {
    projectId: string;
    path: string;
    title: string;
    content: string;
    contentType?: string;
    summary?: string;
  }): Promise<Document | null> {
    if (!this.client || !this.state.online) {
      console.warn('[DocumentService] Not online, cannot upsert document');
      return null;
    }

    try {
      const docData = {
        project_id: params.projectId,
        path: params.path,
        title: params.title,
        content: params.content,
        content_type: params.contentType || 'markdown',
        summary: params.summary || null,
        status: 'published' as const,
      };

      const { data, error } = await this.client
        .from('documents')
        .upsert(docData, { onConflict: 'project_id,path' })
        .select()
        .single();

      if (error || !data) {
        console.error('[DocumentService] Error upserting document:', error);
        return null;
      }

      console.log('[DocumentService] Upserted document:', data.path);
      return this.toDocument(data as SupabaseDocumentRow);
    } catch (error) {
      console.error('[DocumentService] Exception upserting document:', error);
      return null;
    }
  }

  /**
   * Delete a document
   */
  async deleteDocument(projectId: string, path: string): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const { error } = await this.client
        .from('documents')
        .delete()
        .eq('project_id', projectId)
        .eq('path', path);

      if (error) {
        console.error('[DocumentService] Error deleting document:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[DocumentService] Exception deleting document:', error);
      return false;
    }
  }

  // ============================================
  // Storage Operations (Assets)
  // ============================================

  /**
   * Upload an asset to Storage
   */
  async uploadAsset(
    projectId: string,
    filePath: string,
    fileBuffer: Buffer,
    contentType: string
  ): Promise<string | null> {
    if (!this.client || !this.state.online) {
      return null;
    }

    try {
      const storagePath = `${projectId}/${filePath}`;
      
      const { data, error } = await this.client
        .storage
        .from('project-assets')
        .upload(storagePath, fileBuffer, {
          contentType,
          upsert: true,
        });

      if (error) {
        console.error('[DocumentService] Error uploading asset:', error);
        return null;
      }

      // Get public URL
      const { data: urlData } = this.client
        .storage
        .from('project-assets')
        .getPublicUrl(data.path);

      return urlData.publicUrl;
    } catch (error) {
      console.error('[DocumentService] Exception uploading asset:', error);
      return null;
    }
  }

  /**
   * Delete an asset from Storage
   */
  async deleteAsset(projectId: string, filePath: string): Promise<boolean> {
    if (!this.client || !this.state.online) {
      return false;
    }

    try {
      const storagePath = `${projectId}/${filePath}`;
      
      const { error } = await this.client
        .storage
        .from('project-assets')
        .remove([storagePath]);

      if (error) {
        console.error('[DocumentService] Error deleting asset:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[DocumentService] Exception deleting asset:', error);
      return false;
    }
  }

  // ============================================
  // Semantic Search
  // ============================================

  /**
   * Search documents by content
   */
  async searchDocuments(
    projectId: string,
    query: string,
    limit: number = 10
  ): Promise<Document[]> {
    if (!this.client || !this.state.online) {
      return [];
    }

    try {
      const { data, error } = await this.client
        .from('documents')
        .select('*')
        .eq('project_id', projectId)
        .eq('status', 'published')
        .or(`title.ilike.%${query}%,content.ilike.%${query}%,summary.ilike.%${query}%`)
        .limit(limit);

      if (error) {
        console.error('[DocumentService] Search error:', error);
        return [];
      }

      return (data || []).map(row => this.toDocument(row as SupabaseDocumentRow));
    } catch (error) {
      console.error('[DocumentService] Search exception:', error);
      return [];
    }
  }

  // ============================================
  // Conversion Helpers
  // ============================================

  /**
   * Convert Supabase row to Document type
   */
  private toDocument(row: SupabaseDocumentRow): Document {
    return {
      id: row.id,
      projectId: row.project_id,
      path: row.path,
      title: row.title,
      contentType: row.content_type,
      status: row.status,
      summary: row.summary || '',
      content: row.content || row.raw_content || '',
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}

// Export singleton instance
export const documentService = new DocumentService();
