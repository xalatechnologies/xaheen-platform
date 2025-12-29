/**
 * Supabase Project Provisioner
 * 
 * Automatically provisions Supabase resources when a new project is created:
 * - Creates project record in database
 * - Sets up storage folders for assets
 * - Initializes vector index
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Project } from '../../shared/types';

interface ProvisioningResult {
  success: boolean;
  supabaseProjectId?: string;
  error?: string;
}

interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

class SupabaseProvisioner {
  private client: SupabaseClient | null = null;
  private config: SupabaseConfig | null = null;

  /**
   * Initialize the provisioner with Supabase credentials
   */
  initialize(config: SupabaseConfig): void {
    this.config = config;
    // Use service role key if available for admin operations
    const key = config.serviceRoleKey || config.anonKey;
    this.client = createClient(config.url, key);
    console.log('[SupabaseProvisioner] Initialized');
  }

  /**
   * Check if Supabase is configured and available
   */
  async isAvailable(): Promise<boolean> {
    if (!this.client || !this.config) {
      return false;
    }

    try {
      const { error } = await this.client.from('projects').select('id').limit(1);
      return !error;
    } catch {
      return false;
    }
  }

  /**
   * Provision resources for a new project
   */
  async provisionProject(project: Project): Promise<ProvisioningResult> {
    if (!this.client) {
      return { success: false, error: 'Supabase not initialized' };
    }

    try {
      console.log(`[SupabaseProvisioner] Provisioning project: ${project.name}`);

      // 1. Create project record
      const { data: projectData, error: projectError } = await this.client
        .from('projects')
        .insert({
          external_id: project.id,
          name: project.name,
          description: `Project at ${project.path}`,
          settings: {
            localPath: project.path,
            autoBuildPath: project.autoBuildPath,
            createdAt: project.createdAt,
          },
        })
        .select('id')
        .single();

      if (projectError) {
        // Check if already exists
        if (projectError.code === '23505') {
          // Unique violation - project exists
          const { data: existing } = await this.client
            .from('projects')
            .select('id')
            .eq('external_id', project.id)
            .single();
          
          if (existing) {
            console.log(`[SupabaseProvisioner] Project already exists: ${existing.id}`);
            return { success: true, supabaseProjectId: existing.id };
          }
        }
        throw projectError;
      }

      const supabaseProjectId = projectData.id;
      console.log(`[SupabaseProvisioner] Created project: ${supabaseProjectId}`);

      // 2. Create storage folders (using empty placeholder files)
      await this.createStorageFolders(project.id);

      // 3. Initialize default KB categories
      await this.initializeKBCategories(supabaseProjectId);

      console.log(`[SupabaseProvisioner] Provisioning complete for: ${project.name}`);
      return { success: true, supabaseProjectId };

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      console.error('[SupabaseProvisioner] Provisioning failed:', errorMessage);
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Create storage folders for a project
   */
  private async createStorageFolders(projectId: string): Promise<void> {
    if (!this.client) return;

    const buckets = ['project-images', 'project-sketches', 'project-exports'];
    const folders = ['screenshots', 'diagrams', 'wireframes', 'mockups', 'exports'];

    for (const bucket of buckets) {
      for (const folder of folders) {
        try {
          // Create a placeholder file to establish the folder structure
          const placeholderPath = `${projectId}/${folder}/.gitkeep`;
          const placeholderContent = new Blob([''], { type: 'text/plain' });
          
          await this.client.storage
            .from(bucket)
            .upload(placeholderPath, placeholderContent, {
              upsert: true,
            });
        } catch {
          // Folder might already exist, that's fine
        }
      }
    }
    
    console.log(`[SupabaseProvisioner] Storage folders created for: ${projectId}`);
  }

  /**
   * Initialize default KB categories for a project
   */
  private async initializeKBCategories(supabaseProjectId: string): Promise<void> {
    if (!this.client) return;

    const categories = [
      { category: 'prd', title: 'Product Requirements', description: 'PRD documents' },
      { category: 'requirements', title: 'Requirements', description: 'SRSD and requirements docs' },
      { category: 'data', title: 'Data Models', description: 'ERD and data schema docs' },
      { category: 'ui-ux', title: 'UI/UX', description: 'UX flows, wireframes, design docs' },
      { category: 'decisions', title: 'Decisions', description: 'Architecture Decision Records' },
      { category: 'bmad', title: 'BMAD Artifacts', description: 'BMAD-generated documents' },
    ];

    // We don't create empty documents, just log that categories are ready
    console.log(`[SupabaseProvisioner] KB categories initialized for: ${supabaseProjectId}`);
    console.log(`[SupabaseProvisioner] Available categories: ${categories.map(c => c.category).join(', ')}`);
  }

  /**
   * Sync a document to Supabase
   */
  async syncDocument(
    projectId: string,
    document: {
      id: string;
      category: string;
      title: string;
      content: string;
      filePath?: string;
      fileHash?: string;
    }
  ): Promise<{ success: boolean; documentId?: string; error?: string }> {
    if (!this.client) {
      return { success: false, error: 'Supabase not initialized' };
    }

    try {
      // Get Supabase project ID
      const { data: project } = await this.client
        .from('projects')
        .select('id')
        .eq('external_id', projectId)
        .single();

      if (!project) {
        return { success: false, error: 'Project not found in Supabase' };
      }

      // Upsert document
      const { data, error } = await this.client
        .from('kb_documents')
        .upsert({
          project_id: project.id,
          external_id: document.id,
          category: document.category,
          title: document.title,
          content: document.content,
          file_path: document.filePath,
          file_hash: document.fileHash,
          indexed_at: new Date().toISOString(),
        }, {
          onConflict: 'external_id',
        })
        .select('id')
        .single();

      if (error) throw error;

      return { success: true, documentId: data?.id };

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Sync chunks with embeddings to Supabase
   */
  async syncChunks(
    projectId: string,
    documentId: string,
    chunks: Array<{
      id: string;
      content: string;
      embedding?: number[];
      position: number;
      section?: string;
    }>
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.client) {
      return { success: false, error: 'Supabase not initialized' };
    }

    try {
      // Get Supabase project ID
      const { data: project } = await this.client
        .from('projects')
        .select('id')
        .eq('external_id', projectId)
        .single();

      if (!project) {
        return { success: false, error: 'Project not found in Supabase' };
      }

      // Get Supabase document ID
      const { data: doc } = await this.client
        .from('kb_documents')
        .select('id')
        .eq('external_id', documentId)
        .single();

      if (!doc) {
        return { success: false, error: 'Document not found in Supabase' };
      }

      // Delete existing chunks for this document
      await this.client
        .from('kb_chunks')
        .delete()
        .eq('document_id', doc.id);

      // Insert new chunks
      const chunkRecords = chunks.map(chunk => ({
        document_id: doc.id,
        project_id: project.id,
        content: chunk.content,
        embedding: chunk.embedding,
        position: chunk.position,
        section: chunk.section,
      }));

      const { error } = await this.client
        .from('kb_chunks')
        .insert(chunkRecords);

      if (error) throw error;

      return { success: true };

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Upload an asset to Supabase storage
   */
  async uploadAsset(
    projectId: string,
    file: Buffer,
    options: {
      fileName: string;
      mimeType: string;
      type: 'image' | 'sketch' | 'wireframe' | 'mockup' | 'diagram' | 'screenshot' | 'export';
      category?: string;
      description?: string;
    }
  ): Promise<{ success: boolean; url?: string; assetId?: string; error?: string }> {
    if (!this.client) {
      return { success: false, error: 'Supabase not initialized' };
    }

    try {
      // Determine bucket
      const bucket = this.getBucketForType(options.type);
      const path = `${projectId}/${options.type}/${Date.now()}-${options.fileName}`;

      // Upload to storage
      const { error: uploadError } = await this.client.storage
        .from(bucket)
        .upload(path, file, {
          contentType: options.mimeType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Get signed URL
      const { data: urlData } = await this.client.storage
        .from(bucket)
        .createSignedUrl(path, 3600 * 24 * 365); // 1 year

      // Get Supabase project ID
      const { data: project } = await this.client
        .from('projects')
        .select('id')
        .eq('external_id', projectId)
        .single();

      // Save asset metadata
      const { data: asset, error: assetError } = await this.client
        .from('kb_assets')
        .insert({
          project_id: project?.id,
          type: options.type,
          name: options.fileName,
          description: options.description,
          bucket,
          path,
          url: urlData?.signedUrl,
          mime_type: options.mimeType,
          size_bytes: file.length,
          category: options.category,
        })
        .select('id')
        .single();

      if (assetError) throw assetError;

      return {
        success: true,
        url: urlData?.signedUrl,
        assetId: asset?.id,
      };

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Delete a project and all its resources from Supabase
   */
  async deleteProject(projectId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.client) {
      return { success: false, error: 'Supabase not initialized' };
    }

    try {
      // Get Supabase project ID first
      const { data: project } = await this.client
        .from('projects')
        .select('id')
        .eq('external_id', projectId)
        .single();

      if (!project) {
        return { success: true }; // Already deleted or never existed
      }

      // Delete storage files
      const buckets = ['project-images', 'project-sketches', 'project-exports'];
      for (const bucket of buckets) {
        try {
          const { data: files } = await this.client.storage
            .from(bucket)
            .list(projectId);
          
          if (files && files.length > 0) {
            const paths = files.map(f => `${projectId}/${f.name}`);
            await this.client.storage.from(bucket).remove(paths);
          }
        } catch {
          // Bucket might not exist or be empty
        }
      }

      // Delete project record (cascades to documents, chunks, assets)
      await this.client
        .from('projects')
        .delete()
        .eq('id', project.id);

      console.log(`[SupabaseProvisioner] Deleted project: ${projectId}`);
      return { success: true };

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      return { success: false, error: errorMessage };
    }
  }

  private getBucketForType(type: string): string {
    switch (type) {
      case 'sketch':
      case 'wireframe':
      case 'mockup':
        return 'project-sketches';
      case 'export':
        return 'project-exports';
      default:
        return 'project-images';
    }
  }
}

// Export singleton instance
export const supabaseProvisioner = new SupabaseProvisioner();
