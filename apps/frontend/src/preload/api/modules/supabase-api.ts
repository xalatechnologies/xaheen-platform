/**
 * Supabase API for renderer process
 * 
 * Exposes Supabase integration functionality to the frontend.
 */

import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../../../shared/constants/ipc';
import type { StoredAsset, VectorSearchResult } from '../../../shared/types/storage-providers';

export interface SyncResult {
  success: boolean;
  synced: {
    documents: number;
    chunks: number;
    skills: number;
    lsp: number;
  };
  errors: string[];
}

export interface SkillSuggestion {
  name: string;
  description: string;
  category: string;
}

export interface LocalSkillsResult {
  success: boolean;
  domain: string;
  skills: SkillSuggestion[];
  error?: string;
}

export interface SupabaseAPI {
  initialize: (config: { url: string; anonKey: string; serviceRoleKey?: string }) => Promise<{ success: boolean; error?: string }>;
  checkStatus: () => Promise<{ success: boolean; available: boolean; error?: string }>;
  provisionProject: (projectId: string) => Promise<{ success: boolean; supabaseProjectId?: string; error?: string }>;
  syncDocument: (projectId: string, document: {
    id: string;
    category: string;
    title: string;
    content: string;
    filePath?: string;
    fileHash?: string;
  }) => Promise<{ success: boolean; documentId?: string; error?: string }>;
  syncChunks: (projectId: string, documentId: string, chunks: Array<{
    id: string;
    content: string;
    embedding?: number[];
    position: number;
    section?: string;
  }>) => Promise<{ success: boolean; error?: string }>;
  uploadAsset: (projectId: string, fileBuffer: ArrayBuffer, options: {
    fileName: string;
    mimeType: string;
    type: 'image' | 'sketch' | 'wireframe' | 'mockup' | 'diagram' | 'screenshot' | 'export';
    category?: string;
    description?: string;
  }) => Promise<{ success: boolean; url?: string; assetId?: string; error?: string }>;
  getAssets: (projectId: string, options?: {
    type?: string;
    category?: string;
    documentId?: string;
  }) => Promise<{ success: boolean; assets: StoredAsset[]; error?: string }>;
  deleteAsset: (assetId: string) => Promise<{ success: boolean; error?: string }>;
  vectorSearch: (query: {
    embedding: number[];
    projectId: string;
    categories?: string[];
    limit?: number;
    threshold?: number;
  }) => Promise<{ success: boolean; results: VectorSearchResult[]; error?: string }>;

  // Sync all project resources (KB, skills, LSP) to Supabase
  syncAll: (projectId: string, projectPath: string) => Promise<{ success: boolean; data?: SyncResult; error?: string }>;

  // Get local skills for task creation (no Supabase required)
  getLocalSkills: (task: {
    title: string;
    description?: string;
    filePaths?: string[];
  }) => Promise<LocalSkillsResult>;
}

export const createSupabaseAPI = (): SupabaseAPI => ({
  initialize: (config) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_INITIALIZE, config),
  
  checkStatus: () => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_CHECK_STATUS),
  
  provisionProject: (projectId) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_PROVISION_PROJECT, projectId),
  
  syncDocument: (projectId, document) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_SYNC_DOCUMENT, projectId, document),
  
  syncChunks: (projectId, documentId, chunks) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_SYNC_CHUNKS, projectId, documentId, chunks),
  
  uploadAsset: (projectId, fileBuffer, options) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_UPLOAD_ASSET, projectId, fileBuffer, options),
  
  getAssets: (projectId, options) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_GET_ASSETS, projectId, options),
  
  deleteAsset: (assetId) => 
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_DELETE_ASSET, assetId),
  
  vectorSearch: (query) =>
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_VECTOR_SEARCH, query),

  syncAll: (projectId, projectPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.SUPABASE_SYNC_ALL, projectId, projectPath),

  getLocalSkills: (task) =>
    ipcRenderer.invoke(IPC_CHANNELS.AGENT_GET_LOCAL_SKILLS, task),
});
