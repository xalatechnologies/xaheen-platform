/**
 * Storage Provider Types
 * 
 * Defines the abstraction layer for different storage backends:
 * - File-based (local, default)
 * - Notion (optional, via MCP)
 * - Supabase (optional, for vector embeddings)
 */

// ============================================
// Provider Base Types
// ============================================

export type StorageProviderType = 'file' | 'notion' | 'supabase';

export interface StorageProviderConfig {
  type: StorageProviderType;
  enabled: boolean;
  priority: number; // Lower = higher priority for reads
}

// ============================================
// File Provider (Default)
// ============================================

export interface FileProviderConfig extends StorageProviderConfig {
  type: 'file';
  basePath: string; // Project path
}

// ============================================
// Notion Provider
// ============================================

export interface NotionProviderConfig extends StorageProviderConfig {
  type: 'notion';
  apiKey?: string;
  workspaceId?: string;
  projectPageId?: string; // Root page for this project's docs
  databases: {
    knowledgeBase?: string;  // Database ID for KB docs
    roadmap?: string;        // Database ID for roadmap
    tasks?: string;          // Database ID for tasks
    artifacts?: string;      // Database ID for BMAD artifacts
  };
  syncMode: 'manual' | 'auto' | 'bidirectional';
  lastSyncedAt?: string;
}

// ============================================
// Supabase Provider (Vector DB)
// ============================================

export interface SupabaseProviderConfig extends StorageProviderConfig {
  type: 'supabase';
  url: string;
  anonKey: string;
  serviceRoleKey?: string; // For admin operations
  tables: {
    documents: string;     // Table for document metadata
    chunks: string;        // Table for document chunks with vectors
    embeddings: string;    // Table for embeddings (pgvector)
    assets: string;        // Table for asset metadata (images, sketches)
  };
  buckets: {
    images: string;        // Storage bucket for images
    sketches: string;      // Storage bucket for UI sketches/wireframes
    exports: string;       // Storage bucket for exports (PDFs, etc.)
  };
  embeddingModel: 'openai' | 'ollama' | 'voyage';
  embeddingDimensions: number; // 1536 for OpenAI, varies for others
}

// ============================================
// Asset Types for Supabase Storage
// ============================================

export type AssetType = 'image' | 'sketch' | 'wireframe' | 'mockup' | 'diagram' | 'screenshot' | 'export';

export interface StoredAsset {
  id: string;
  projectId: string;
  documentId?: string;      // Optional link to a document
  type: AssetType;
  name: string;
  description?: string;
  
  /** Storage info */
  bucket: string;
  path: string;
  url: string;              // Public or signed URL
  mimeType: string;
  size: number;             // Bytes
  
  /** Metadata */
  metadata: {
    width?: number;
    height?: number;
    category?: string;      // e.g., 'ui-ux', 'architecture', 'erd'
    tags?: string[];
  };
  
  createdAt: string;
  updatedAt: string;
}

// ============================================
// Combined Project Storage Config
// ============================================

export interface ProjectStorageConfig {
  /** Primary storage (always file-based for offline support) */
  primary: FileProviderConfig;
  
  /** Optional Notion integration */
  notion?: NotionProviderConfig;
  
  /** Optional Supabase vector store */
  supabase?: SupabaseProviderConfig;
  
  /** Sync settings */
  sync: {
    autoSync: boolean;
    syncInterval: number; // Minutes between auto-syncs
    conflictResolution: 'local-wins' | 'remote-wins' | 'manual';
  };
}

// ============================================
// Document Types for Storage
// ============================================

export interface StoredDocument {
  id: string;
  projectId: string;
  category: string;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
  
  /** Source tracking */
  sources: {
    file?: { path: string; hash: string; modifiedAt: string };
    notion?: { pageId: string; lastEditedAt: string };
    supabase?: { rowId: string; updatedAt: string };
  };
  
  createdAt: string;
  updatedAt: string;
}

export interface StoredChunk {
  id: string;
  documentId: string;
  projectId: string;
  content: string;
  embedding?: number[];
  metadata: {
    category: string;
    section?: string;
    position: number;
  };
  
  /** Source tracking */
  sources: {
    file?: { path: string };
    supabase?: { rowId: string };
  };
}

// ============================================
// Vector Search Types
// ============================================

export interface VectorSearchQuery {
  query: string;
  projectId: string;
  categories?: string[];
  limit?: number;
  threshold?: number; // Minimum similarity score
}

export interface VectorSearchResult {
  chunk: StoredChunk;
  score: number;
  document: {
    id: string;
    title: string;
    category: string;
  };
}

// ============================================
// Sync Status Types
// ============================================

export interface SyncStatus {
  provider: StorageProviderType;
  status: 'idle' | 'syncing' | 'error' | 'offline';
  lastSyncedAt?: string;
  pendingChanges: number;
  error?: string;
}

export interface ProjectSyncStatus {
  file: SyncStatus;
  notion?: SyncStatus;
  supabase?: SyncStatus;
  overallStatus: 'synced' | 'syncing' | 'pending' | 'error';
}

// ============================================
// Provider Interface
// ============================================

export interface StorageProvider {
  type: StorageProviderType;
  
  /** Initialize provider for a project */
  initialize(projectId: string, config: StorageProviderConfig): Promise<void>;
  
  /** Check if provider is available */
  isAvailable(): Promise<boolean>;
  
  /** Document operations */
  getDocument(documentId: string): Promise<StoredDocument | null>;
  listDocuments(category?: string): Promise<StoredDocument[]>;
  saveDocument(document: StoredDocument): Promise<void>;
  deleteDocument(documentId: string): Promise<void>;
  
  /** Chunk operations */
  getChunks(documentId: string): Promise<StoredChunk[]>;
  saveChunks(chunks: StoredChunk[]): Promise<void>;
  
  /** Vector search (only for providers with vector support) */
  vectorSearch?(query: VectorSearchQuery): Promise<VectorSearchResult[]>;
  
  /** Sync operations */
  getSyncStatus(): SyncStatus;
  sync(): Promise<void>;
}

// ============================================
// Default Configurations
// ============================================

export const DEFAULT_FILE_PROVIDER: FileProviderConfig = {
  type: 'file',
  enabled: true,
  priority: 0,
  basePath: '',
};

export const DEFAULT_SUPABASE_CONFIG: Partial<SupabaseProviderConfig> = {
  type: 'supabase',
  enabled: false,
  priority: 1,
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
};

export const DEFAULT_NOTION_CONFIG: Partial<NotionProviderConfig> = {
  type: 'notion',
  enabled: false,
  priority: 2,
  syncMode: 'manual',
  databases: {},
};

export const DEFAULT_STORAGE_CONFIG: ProjectStorageConfig = {
  primary: DEFAULT_FILE_PROVIDER,
  sync: {
    autoSync: false,
    syncInterval: 30,
    conflictResolution: 'local-wins',
  },
};
