/**
 * Supabase Storage Provider
 * 
 * Provides vector DB for knowledge base semantic search
 * and storage for images, sketches, and visual assets.
 */

import type {
  StorageProvider,
  SupabaseProviderConfig,
  StoredDocument,
  StoredChunk,
  StoredAsset,
  VectorSearchQuery,
  VectorSearchResult,
  SyncStatus,
  AssetType
} from '../../shared/types/storage-providers';

// Supabase client will be dynamically imported to avoid bundling issues
let supabaseClient: SupabaseClient | null = null;

interface SupabaseClient {
  from: (table: string) => SupabaseQueryBuilder;
  storage: {
    from: (bucket: string) => SupabaseStorageBucket;
  };
  rpc: (fn: string, params: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
}

interface SupabaseQueryBuilder {
  select: (columns?: string) => SupabaseQueryBuilder;
  insert: (data: unknown) => SupabaseQueryBuilder;
  update: (data: unknown) => SupabaseQueryBuilder;
  delete: () => SupabaseQueryBuilder;
  eq: (column: string, value: unknown) => SupabaseQueryBuilder;
  in: (column: string, values: unknown[]) => SupabaseQueryBuilder;
  order: (column: string, options?: { ascending?: boolean }) => SupabaseQueryBuilder;
  limit: (count: number) => SupabaseQueryBuilder;
  single: () => Promise<{ data: unknown; error: unknown }>;
  then: (resolve: (result: { data: unknown; error: unknown }) => void) => Promise<unknown>;
}

interface SupabaseStorageBucket {
  upload: (path: string, file: Blob | File, options?: { contentType?: string }) => Promise<{ data: { path: string } | null; error: unknown }>;
  download: (path: string) => Promise<{ data: Blob | null; error: unknown }>;
  remove: (paths: string[]) => Promise<{ data: unknown; error: unknown }>;
  getPublicUrl: (path: string) => { data: { publicUrl: string } };
  createSignedUrl: (path: string, expiresIn: number) => Promise<{ data: { signedUrl: string } | null; error: unknown }>;
}

export class SupabaseProvider implements StorageProvider {
  type: 'supabase' = 'supabase';
  
  private config: SupabaseProviderConfig | null = null;
  private projectId: string | null = null;
  private supabaseProjectId: string | null = null; // UUID in Supabase
  private syncStatus: SyncStatus = {
    provider: 'supabase',
    status: 'idle',
    pendingChanges: 0,
  };

  /**
   * Initialize the provider for a project
   */
  async initialize(projectId: string, config: SupabaseProviderConfig): Promise<void> {
    this.config = config;
    this.projectId = projectId;

    if (!config.url || !config.anonKey) {
      throw new Error('Supabase URL and anon key are required');
    }

    // Dynamically import Supabase client
    try {
      const { createClient } = await import('@supabase/supabase-js');
      supabaseClient = createClient(config.url, config.anonKey);
    } catch (err) {
      console.error('[SupabaseProvider] Failed to initialize Supabase client:', err);
      this.syncStatus.status = 'error';
      this.syncStatus.error = 'Failed to initialize Supabase client';
      throw err;
    }

    // Ensure project exists in Supabase
    await this.ensureProject();
  }

  /**
   * Check if provider is available
   */
  async isAvailable(): Promise<boolean> {
    if (!supabaseClient || !this.config?.enabled) {
      return false;
    }

    try {
      const { error } = await supabaseClient.from('projects').select('id').limit(1);
      return !error;
    } catch {
      return false;
    }
  }

  /**
   * Ensure project exists in Supabase
   */
  private async ensureProject(): Promise<void> {
    if (!supabaseClient || !this.projectId) return;

    const { data, error } = await supabaseClient
      .from('projects')
      .select('id')
      .eq('external_id', this.projectId)
      .single();

    if (error || !data) {
      // Create project
      const { data: newProject, error: createError } = await supabaseClient
        .from('projects')
        .insert({ external_id: this.projectId, name: this.projectId })
        .select('id')
        .single();

      if (createError) {
        console.error('[SupabaseProvider] Failed to create project:', createError);
        return;
      }

      this.supabaseProjectId = (newProject as { id: string })?.id;
    } else {
      this.supabaseProjectId = (data as { id: string })?.id;
    }
  }

  /**
   * Get a document by ID
   */
  async getDocument(documentId: string): Promise<StoredDocument | null> {
    if (!supabaseClient || !this.supabaseProjectId) return null;

    const { data, error } = await supabaseClient
      .from(this.config?.tables.documents || 'kb_documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (error || !data) return null;

    return this.mapToStoredDocument(data as Record<string, unknown>);
  }

  /**
   * List all documents for the project
   */
  async listDocuments(category?: string): Promise<StoredDocument[]> {
    if (!supabaseClient || !this.supabaseProjectId) return [];

    let query = supabaseClient
      .from(this.config?.tables.documents || 'kb_documents')
      .select('*')
      .eq('project_id', this.supabaseProjectId);

    if (category) {
      query = query.eq('category', category);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error || !data) return [];

    return (data as Record<string, unknown>[]).map(d => this.mapToStoredDocument(d));
  }

  /**
   * Save a document
   */
  async saveDocument(document: StoredDocument): Promise<void> {
    if (!supabaseClient || !this.supabaseProjectId) return;

    const dbDoc = {
      id: document.id,
      project_id: this.supabaseProjectId,
      external_id: document.id,
      category: document.category,
      title: document.title,
      content: document.content,
      file_path: document.sources.file?.path,
      file_hash: document.sources.file?.hash,
      metadata: document.metadata,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabaseClient
      .from(this.config?.tables.documents || 'kb_documents')
      .upsert(dbDoc, { onConflict: 'external_id' });

    if (error) {
      console.error('[SupabaseProvider] Failed to save document:', error);
    }
  }

  /**
   * Delete a document
   */
  async deleteDocument(documentId: string): Promise<void> {
    if (!supabaseClient) return;

    await supabaseClient
      .from(this.config?.tables.documents || 'kb_documents')
      .delete()
      .eq('id', documentId);
  }

  /**
   * Get chunks for a document
   */
  async getChunks(documentId: string): Promise<StoredChunk[]> {
    if (!supabaseClient) return [];

    const { data, error } = await supabaseClient
      .from(this.config?.tables.chunks || 'kb_chunks')
      .select('*')
      .eq('document_id', documentId)
      .order('position', { ascending: true });

    if (error || !data) return [];

    return (data as Record<string, unknown>[]).map(c => this.mapToStoredChunk(c));
  }

  /**
   * Save chunks with embeddings
   */
  async saveChunks(chunks: StoredChunk[]): Promise<void> {
    if (!supabaseClient || !this.supabaseProjectId || chunks.length === 0) return;

    const dbChunks = chunks.map(chunk => ({
      id: chunk.id,
      document_id: chunk.documentId,
      project_id: this.supabaseProjectId,
      content: chunk.content,
      embedding: chunk.embedding,
      position: chunk.metadata.position,
      section: chunk.metadata.section,
      metadata: chunk.metadata,
    }));

    const { error } = await supabaseClient
      .from(this.config?.tables.chunks || 'kb_chunks')
      .upsert(dbChunks);

    if (error) {
      console.error('[SupabaseProvider] Failed to save chunks:', error);
    }
  }

  /**
   * Vector similarity search
   */
  async vectorSearch(query: VectorSearchQuery): Promise<VectorSearchResult[]> {
    if (!supabaseClient || !this.supabaseProjectId) return [];

    // Note: query.query should already be an embedding vector
    // If it's a string, you need to generate embeddings first
    const embedding = query.query as unknown as number[];

    const { data, error } = await supabaseClient.rpc('search_kb_chunks', {
      query_embedding: embedding,
      match_project_id: this.supabaseProjectId,
      match_categories: query.categories || null,
      match_threshold: query.threshold || 0.7,
      match_count: query.limit || 10,
    });

    if (error || !data) {
      console.error('[SupabaseProvider] Vector search failed:', error);
      return [];
    }

    return (data as Record<string, unknown>[]).map(r => ({
      chunk: {
        id: r.id as string,
        documentId: r.document_id as string,
        projectId: this.projectId!,
        content: r.content as string,
        metadata: {
          category: r.category as string,
          section: r.section as string | undefined,
          position: 0,
        },
        sources: {},
      },
      score: r.similarity as number,
      document: {
        id: r.document_id as string,
        title: r.document_title as string,
        category: r.category as string,
      },
    }));
  }

  // ============================================
  // Asset Storage Methods
  // ============================================

  /**
   * Upload an asset to storage
   */
  async uploadAsset(
    file: Blob | File,
    options: {
      type: AssetType;
      name: string;
      description?: string;
      category?: string;
      documentId?: string;
      tags?: string[];
    }
  ): Promise<StoredAsset | null> {
    if (!supabaseClient || !this.supabaseProjectId || !this.config) return null;

    // Determine bucket based on asset type
    const bucket = this.getBucketForType(options.type);
    const path = `${this.projectId}/${Date.now()}-${options.name}`;

    // Upload to storage
    const { data: uploadData, error: uploadError } = await supabaseClient.storage
      .from(bucket)
      .upload(path, file, {
        contentType: file.type,
      });

    if (uploadError || !uploadData) {
      console.error('[SupabaseProvider] Failed to upload asset:', uploadError);
      return null;
    }

    // Get signed URL
    const { data: urlData } = await supabaseClient.storage
      .from(bucket)
      .createSignedUrl(path, 3600 * 24 * 7); // 7 days

    // Save metadata to database
    const assetRecord = {
      project_id: this.supabaseProjectId,
      document_id: options.documentId,
      type: options.type,
      name: options.name,
      description: options.description,
      bucket,
      path,
      url: urlData?.signedUrl,
      mime_type: file.type,
      size_bytes: file.size,
      category: options.category,
      tags: options.tags,
    };

    const { data: assetData, error: assetError } = await supabaseClient
      .from(this.config.tables.assets)
      .insert(assetRecord)
      .select()
      .single();

    if (assetError || !assetData) {
      console.error('[SupabaseProvider] Failed to save asset metadata:', assetError);
      return null;
    }

    return this.mapToStoredAsset(assetData as Record<string, unknown>);
  }

  /**
   * Get assets for the project
   */
  async getAssets(options?: { type?: AssetType; category?: string; documentId?: string }): Promise<StoredAsset[]> {
    if (!supabaseClient || !this.supabaseProjectId || !this.config) return [];

    let query = supabaseClient
      .from(this.config.tables.assets)
      .select('*')
      .eq('project_id', this.supabaseProjectId);

    if (options?.type) {
      query = query.eq('type', options.type);
    }
    if (options?.category) {
      query = query.eq('category', options.category);
    }
    if (options?.documentId) {
      query = query.eq('document_id', options.documentId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error || !data) return [];

    return (data as Record<string, unknown>[]).map(a => this.mapToStoredAsset(a));
  }

  /**
   * Delete an asset
   */
  async deleteAsset(assetId: string): Promise<void> {
    if (!supabaseClient || !this.config) return;

    // Get asset to find storage path
    const { data: asset } = await supabaseClient
      .from(this.config.tables.assets)
      .select('bucket, path')
      .eq('id', assetId)
      .single();

    if (asset) {
      const { bucket, path } = asset as { bucket: string; path: string };
      await supabaseClient.storage.from(bucket).remove([path]);
    }

    await supabaseClient
      .from(this.config.tables.assets)
      .delete()
      .eq('id', assetId);
  }

  // ============================================
  // Sync Methods
  // ============================================

  /**
   * Get current sync status
   */
  getSyncStatus(): SyncStatus {
    return this.syncStatus;
  }

  /**
   * Sync local data to Supabase
   */
  async sync(): Promise<void> {
    this.syncStatus.status = 'syncing';
    
    try {
      // Sync logic would go here
      // For now, just mark as synced
      this.syncStatus.status = 'idle';
      this.syncStatus.lastSyncedAt = new Date().toISOString();
      this.syncStatus.pendingChanges = 0;
    } catch (err) {
      this.syncStatus.status = 'error';
      this.syncStatus.error = err instanceof Error ? err.message : 'Sync failed';
    }
  }

  // ============================================
  // Helper Methods
  // ============================================

  private getBucketForType(type: AssetType): string {
    switch (type) {
      case 'sketch':
      case 'wireframe':
      case 'mockup':
        return this.config?.buckets.sketches || 'project-sketches';
      case 'export':
        return this.config?.buckets.exports || 'project-exports';
      default:
        return this.config?.buckets.images || 'project-images';
    }
  }

  private mapToStoredDocument(data: Record<string, unknown>): StoredDocument {
    return {
      id: data.id as string,
      projectId: this.projectId!,
      category: data.category as string,
      title: data.title as string,
      content: data.content as string,
      metadata: (data.metadata as Record<string, unknown>) || {},
      sources: {
        file: data.file_path ? {
          path: data.file_path as string,
          hash: data.file_hash as string,
          modifiedAt: data.updated_at as string,
        } : undefined,
        supabase: {
          rowId: data.id as string,
          updatedAt: data.updated_at as string,
        },
      },
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
    };
  }

  private mapToStoredChunk(data: Record<string, unknown>): StoredChunk {
    return {
      id: data.id as string,
      documentId: data.document_id as string,
      projectId: this.projectId!,
      content: data.content as string,
      embedding: data.embedding as number[] | undefined,
      metadata: {
        category: (data.metadata as Record<string, unknown>)?.category as string || '',
        section: data.section as string | undefined,
        position: data.position as number,
      },
      sources: {
        supabase: { rowId: data.id as string },
      },
    };
  }

  private mapToStoredAsset(data: Record<string, unknown>): StoredAsset {
    return {
      id: data.id as string,
      projectId: this.projectId!,
      documentId: data.document_id as string | undefined,
      type: data.type as AssetType,
      name: data.name as string,
      description: data.description as string | undefined,
      bucket: data.bucket as string,
      path: data.path as string,
      url: data.url as string,
      mimeType: data.mime_type as string,
      size: data.size_bytes as number,
      metadata: {
        width: data.width as number | undefined,
        height: data.height as number | undefined,
        category: data.category as string | undefined,
        tags: data.tags as string[] | undefined,
      },
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
    };
  }
}

// Export singleton instance
export const supabaseProvider = new SupabaseProvider();
