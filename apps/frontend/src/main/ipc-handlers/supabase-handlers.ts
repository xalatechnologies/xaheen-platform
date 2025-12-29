/**
 * Supabase IPC Handlers
 * 
 * Handles communication between renderer and Supabase services.
 */

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc';
import { supabaseProvisioner } from '../supabase/supabase-provisioner';
import { supabaseProvider } from '../supabase/supabase-provider';
import { resourceSyncService } from '../supabase/resource-sync-service';
import { agentContextService, TaskDomain } from '../supabase/agent-context-service';
import { projectContextProvider } from '../supabase/project-context-provider';
import { getSupabaseConfig, isSupabaseConfigured } from '../supabase/config';
import { getSkillsByDomain } from '../supabase/anthropic-skills';
import { projectStore } from '../project-store';

// Auto-initialize Supabase from environment on startup
let supabaseInitialized = false;

async function autoInitializeSupabase(): Promise<boolean> {
  if (supabaseInitialized) return true;
  
  const config = getSupabaseConfig();
  if (!config) {
    console.log('[Supabase] No configuration found in environment');
    return false;
  }

  try {
    await supabaseProvider.initialize('default', {
      type: 'supabase',
      enabled: true,
      priority: 1,
      url: config.url,
      anonKey: config.anonKey,
      serviceRoleKey: config.serviceRoleKey,
      tables: {
        documents: 'kb_documents',
        chunks: 'kb_chunks',
        embeddings: 'kb_chunks',
        assets: 'kb_assets',
      },
      buckets: {
        images: 'project-images',
        sketches: 'project-sketches',
        exports: 'project-exports',
      },
      embeddingModel: 'openai',
      embeddingDimensions: 1536,
    });
    supabaseInitialized = true;
    console.log('[Supabase] Auto-initialized from environment');
    return true;
  } catch (err) {
    console.error('[Supabase] Failed to auto-initialize:', err);
    return false;
  }
}

export function registerSupabaseHandlers(): void {
  console.log('[IPC] Registering Supabase handlers');

  // Initialize Supabase with credentials
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_INITIALIZE,
    async (_event, config: { url: string; anonKey: string; serviceRoleKey?: string }) => {
      try {
        supabaseProvisioner.initialize(config);
        
        // Also initialize the provider
        await supabaseProvider.initialize('', {
          type: 'supabase',
          enabled: true,
          priority: 1,
          url: config.url,
          anonKey: config.anonKey,
          serviceRoleKey: config.serviceRoleKey,
          tables: {
            documents: 'kb_documents',
            chunks: 'kb_chunks',
            embeddings: 'kb_embeddings',
            assets: 'kb_assets',
          },
          buckets: {
            images: 'project-images',
            sketches: 'project-sketches',
            exports: 'project-exports',
          },
          embeddingModel: 'openai',
          embeddingDimensions: 1536,
        });

        return { success: true };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to initialize Supabase' 
        };
      }
    }
  );

  // Check Supabase connection status
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_CHECK_STATUS,
    async () => {
      try {
        const available = await supabaseProvisioner.isAvailable();
        return { success: true, available };
      } catch (err) {
        return { 
          success: false, 
          available: false,
          error: err instanceof Error ? err.message : 'Failed to check status' 
        };
      }
    }
  );

  // Provision a project in Supabase
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_PROVISION_PROJECT,
    async (_event, projectId: string) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        const result = await supabaseProvisioner.provisionProject(project);
        return result;
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to provision project' 
        };
      }
    }
  );

  // Sync a document to Supabase
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SYNC_DOCUMENT,
    async (_event, projectId: string, document: {
      id: string;
      category: string;
      title: string;
      content: string;
      filePath?: string;
      fileHash?: string;
    }) => {
      try {
        const result = await supabaseProvisioner.syncDocument(projectId, document);
        return result;
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to sync document' 
        };
      }
    }
  );

  // Sync chunks with embeddings to Supabase
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SYNC_CHUNKS,
    async (_event, projectId: string, documentId: string, chunks: Array<{
      id: string;
      content: string;
      embedding?: number[];
      position: number;
      section?: string;
    }>) => {
      try {
        const result = await supabaseProvisioner.syncChunks(projectId, documentId, chunks);
        return result;
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to sync chunks' 
        };
      }
    }
  );

  // Upload an asset to Supabase storage
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_UPLOAD_ASSET,
    async (_event, projectId: string, fileBuffer: ArrayBuffer, options: {
      fileName: string;
      mimeType: string;
      type: 'image' | 'sketch' | 'wireframe' | 'mockup' | 'diagram' | 'screenshot' | 'export';
      category?: string;
      description?: string;
    }) => {
      try {
        const buffer = Buffer.from(fileBuffer);
        const result = await supabaseProvisioner.uploadAsset(projectId, buffer, options);
        return result;
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to upload asset' 
        };
      }
    }
  );

  // Get assets for a project
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_GET_ASSETS,
    async (_event, projectId: string, options?: {
      type?: string;
      category?: string;
      documentId?: string;
    }) => {
      try {
        // Re-initialize provider with project
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, assets: [], error: 'Project not found' };
        }

        const assets = await supabaseProvider.getAssets(options as Parameters<typeof supabaseProvider.getAssets>[0]);
        return { success: true, assets };
      } catch (err) {
        return { 
          success: false, 
          assets: [],
          error: err instanceof Error ? err.message : 'Failed to get assets' 
        };
      }
    }
  );

  // Delete an asset
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_DELETE_ASSET,
    async (_event, assetId: string) => {
      try {
        await supabaseProvider.deleteAsset(assetId);
        return { success: true };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to delete asset' 
        };
      }
    }
  );

  // Vector search in knowledge base
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_VECTOR_SEARCH,
    async (_event, query: {
      embedding: number[];
      projectId: string;
      categories?: string[];
      limit?: number;
      threshold?: number;
    }) => {
      try {
        const results = await supabaseProvider.vectorSearch({
          query: query.embedding as unknown as string, // Provider expects this format
          projectId: query.projectId,
          categories: query.categories,
          limit: query.limit,
          threshold: query.threshold,
        });
        return { success: true, results };
      } catch (err) {
        return { 
          success: false, 
          results: [],
          error: err instanceof Error ? err.message : 'Failed to search' 
        };
      }
    }
  );

  // ============================================
  // Resource Sync Handlers (KB + Skills + LSP)
  // ============================================

  // Sync all resources
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SYNC_ALL,
    async (_event, projectId: string, config: { url: string; anonKey: string }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        await resourceSyncService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
          projectPath: project.path,
        });

        const result = await resourceSyncService.syncAll();
        return result;
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Sync failed' 
        };
      }
    }
  );

  // Sync Knowledge Base only
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SYNC_KB,
    async (_event, projectId: string, config: { url: string; anonKey: string }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        await resourceSyncService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
          projectPath: project.path,
        });

        const result = await resourceSyncService.syncKnowledgeBase();
        return { success: true, ...result };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'KB sync failed' 
        };
      }
    }
  );

  // Sync Skills only
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SYNC_SKILLS,
    async (_event, projectId: string, config: { url: string; anonKey: string }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        await resourceSyncService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
          projectPath: project.path,
        });

        const result = await resourceSyncService.syncDefaultSkills();
        return { success: true, ...result };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Skills sync failed' 
        };
      }
    }
  );

  // Sync LSP data only
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SYNC_LSP,
    async (_event, projectId: string, config: { url: string; anonKey: string }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        await resourceSyncService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
          projectPath: project.path,
        });

        const result = await resourceSyncService.syncLSPData();
        return { success: true, ...result };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'LSP sync failed' 
        };
      }
    }
  );

  // Add a custom skill
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_ADD_SKILL,
    async (_event, projectId: string, config: { url: string; anonKey: string }, skill: {
      type: 'anthropic' | 'tool' | 'mcp' | 'custom';
      name: string;
      description?: string;
      content: string;
      category?: string;
      source?: string;
      version?: string;
    }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        await resourceSyncService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
          projectPath: project.path,
        });

        const result = await resourceSyncService.addSkill(skill);
        return result;
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to add skill' 
        };
      }
    }
  );

  // Search all resources (KB + Skills + LSP)
  ipcMain.handle(
    IPC_CHANNELS.SUPABASE_SEARCH_ALL,
    async (_event, projectId: string, config: { url: string; anonKey: string }, query: {
      embedding: number[];
      resourceTypes?: ('kb' | 'skills' | 'lsp')[];
      threshold?: number;
      limit?: number;
    }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, results: [], error: 'Project not found' };
        }

        await resourceSyncService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
          projectPath: project.path,
        });

        const results = await resourceSyncService.searchAll(query.embedding, {
          resourceTypes: query.resourceTypes,
          threshold: query.threshold,
          limit: query.limit,
        });

        return { success: true, results };
      } catch (err) {
        return { 
          success: false, 
          results: [],
          error: err instanceof Error ? err.message : 'Search failed' 
        };
      }
    }
  );

  // ============================================
  // Agent Context Handlers (Task-aware retrieval)
  // ============================================

  // Get full context for a task
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GET_CONTEXT,
    async (_event, projectId: string, config: { url: string; anonKey: string }, task: {
      taskId: string;
      title: string;
      description?: string;
      domain?: TaskDomain;
      languages?: string[];
      frameworks?: string[];
      filePaths?: string[];
    }) => {
      try {
        await agentContextService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
        });

        const context = await agentContextService.buildContextForTask(task);
        const domain = task.domain || agentContextService.detectTaskDomain(task);
        const prompt = agentContextService.formatContextForPrompt(context, domain);

        return { 
          success: true, 
          context,
          formattedPrompt: prompt,
          detectedDomain: domain,
        };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to get context' 
        };
      }
    }
  );

  // Get skills for a specific task
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GET_SKILLS_FOR_TASK,
    async (_event, projectId: string, config: { url: string; anonKey: string }, task: {
      taskId: string;
      title: string;
      description?: string;
      domain?: TaskDomain;
      languages?: string[];
      frameworks?: string[];
      filePaths?: string[];
    }) => {
      try {
        await agentContextService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
        });

        const skills = await agentContextService.getSkillsForTask(task);
        return { success: true, skills };
      } catch (err) {
        return { 
          success: false, 
          skills: [],
          error: err instanceof Error ? err.message : 'Failed to get skills' 
        };
      }
    }
  );

  // Get LSP data for a specific task
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GET_LSP_FOR_TASK,
    async (_event, projectId: string, config: { url: string; anonKey: string }, task: {
      taskId: string;
      title: string;
      description?: string;
      domain?: TaskDomain;
      languages?: string[];
      frameworks?: string[];
      filePaths?: string[];
    }) => {
      try {
        await agentContextService.initialize({
          supabaseUrl: config.url,
          supabaseKey: config.anonKey,
          projectId,
        });

        const lspData = await agentContextService.getLSPForTask(task);
        return { success: true, lspData };
      } catch (err) {
        return { 
          success: false, 
          lspData: [],
          error: err instanceof Error ? err.message : 'Failed to get LSP data' 
        };
      }
    }
  );

  // Detect task domain
  ipcMain.handle(
    IPC_CHANNELS.AGENT_DETECT_DOMAIN,
    async (_event, task: {
      taskId: string;
      title: string;
      description?: string;
      filePaths?: string[];
    }) => {
      try {
        const domain = agentContextService.detectTaskDomain(task);
        return { success: true, domain };
      } catch (err) {
        return {
          success: false,
          domain: 'general',
          error: err instanceof Error ? err.message : 'Failed to detect domain'
        };
      }
    }
  );

  // Get local skills for a domain (no Supabase required)
  // Used for skill suggestions during task creation
  ipcMain.handle(
    IPC_CHANNELS.AGENT_GET_LOCAL_SKILLS,
    async (_event, task: {
      title: string;
      description?: string;
      filePaths?: string[];
    }) => {
      try {
        // First detect domain from task details
        const domain = agentContextService.detectTaskDomain({
          taskId: 'temp',
          title: task.title,
          description: task.description,
          filePaths: task.filePaths,
        });

        // Get local skills for this domain
        const skills = getSkillsByDomain(domain);

        return {
          success: true,
          domain,
          skills: skills.map(s => ({
            name: s.name,
            description: s.description,
            category: s.category,
          })),
        };
      } catch (err) {
        return {
          success: false,
          domain: 'general',
          skills: [],
          error: err instanceof Error ? err.message : 'Failed to get skills',
        };
      }
    }
  );

  // ============================================
  // Project Context Handlers (KB-aware context)
  // ============================================

  // Load complete project context (ALWAYS called before agent works)
  ipcMain.handle(
    IPC_CHANNELS.PROJECT_LOAD_CONTEXT,
    async (_event, projectId: string, options?: {
      taskId?: string;
      taskTitle?: string;
      taskDescription?: string;
      filePaths?: string[];
      forceRefresh?: boolean;
    }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        const context = await projectContextProvider.loadProjectContext(
          projectId,
          project.path,
          options || {}
        );

        return { 
          success: true, 
          context,
          summary: projectContextProvider.getContextSummary(context),
        };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to load context' 
        };
      }
    }
  );

  // Get formatted context prompt for agent injection
  ipcMain.handle(
    IPC_CHANNELS.PROJECT_GET_CONTEXT_PROMPT,
    async (_event, projectId: string, options?: {
      taskId?: string;
      taskTitle?: string;
      taskDescription?: string;
      filePaths?: string[];
    }) => {
      try {
        const project = projectStore.getProjects().find(p => p.id === projectId);
        if (!project) {
          return { success: false, error: 'Project not found' };
        }

        const context = await projectContextProvider.loadProjectContext(
          projectId,
          project.path,
          options || {}
        );

        const prompt = projectContextProvider.formatAsSystemPrompt(context);

        return { 
          success: true, 
          prompt,
          contextSummary: projectContextProvider.getContextSummary(context),
        };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to get context prompt' 
        };
      }
    }
  );

  // Clear context cache
  ipcMain.handle(
    IPC_CHANNELS.PROJECT_CLEAR_CONTEXT_CACHE,
    async (_event, projectId?: string) => {
      try {
        projectContextProvider.clearCache(projectId);
        return { success: true };
      } catch (err) {
        return { 
          success: false, 
          error: err instanceof Error ? err.message : 'Failed to clear cache' 
        };
      }
    }
  );

  console.log('[IPC] Supabase handlers registered');
}
