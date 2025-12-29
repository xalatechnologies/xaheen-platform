/**
 * Knowledge Base Preload API
 * Exposes knowledge base operations to the renderer process
 */

import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../../../shared/constants';
import type { IPCResult } from '../../../shared/types';

/** Knowledge base file categories */
export type KBCategory = 'prd' | 'requirements' | 'data' | 'ui-ux' | 'decisions' | 'tasks' | 'bmad';

/** Knowledge base file info */
export interface KBFile {
  name: string;
  path: string;
  relativePath: string;
  category: KBCategory;
  size: number;
  modifiedAt: string;
  isTemplate: boolean;
}

/** Knowledge base file content */
export interface KBFileContent {
  path: string;
  relativePath: string;
  content: string;
  category: KBCategory;
}

/** Document chunk for vector storage */
export interface KBChunk {
  id: string;
  documentId: string;
  content: string;
  metadata: {
    category: KBCategory;
    filename: string;
    section?: string;
    position: number;
  };
  embedding?: number[];
}

/** Indexed document metadata */
export interface KBDocument {
  id: string;
  filename: string;
  category: KBCategory;
  path: string;
  hash: string;
  chunks: number;
  indexedAt: string;
  size: number;
}

/** Vector index for a project */
export interface KBIndex {
  version: number;
  projectPath: string;
  documents: KBDocument[];
  lastUpdated: string;
}

/** Processing progress event */
export interface KBProcessingProgress {
  stage: 'converting' | 'chunking' | 'embedding' | 'indexing' | 'complete' | 'error';
  message: string;
  progress?: number;
}

/** Search result */
export interface KBSearchResult {
  chunk: KBChunk;
  score: number;
}

export interface KBAPI {
  listFiles: (projectPath: string) => Promise<IPCResult<KBFile[]>>;
  readFile: (projectPath: string, relativePath: string) => Promise<IPCResult<KBFileContent>>;
  writeFile: (projectPath: string, relativePath: string, content: string) => Promise<IPCResult<void>>;
  deleteFile: (projectPath: string, relativePath: string) => Promise<IPCResult<void>>;
  selectUpload: (projectPath: string, category: KBCategory) => Promise<IPCResult<KBFileContent | null>>;
  createFromTemplate: (projectPath: string, category: KBCategory, templateIndex?: number) => Promise<IPCResult<KBFileContent>>;
  processDocument: (projectPath: string, content: string, category: KBCategory, filename: string, convert?: boolean) => Promise<IPCResult<{ convertedContent: string; document: KBDocument }>>;
  search: (projectPath: string, query: string, limit?: number) => Promise<IPCResult<KBSearchResult[]>>;
  getIndex: (projectPath: string) => Promise<IPCResult<KBIndex>>;
  onProcessingProgress: (callback: (progress: KBProcessingProgress) => void) => () => void;
}

export function createKBAPI(): KBAPI {
  return {
    listFiles: (projectPath: string): Promise<IPCResult<KBFile[]>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_LIST_FILES, projectPath),

    readFile: (projectPath: string, relativePath: string): Promise<IPCResult<KBFileContent>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_READ_FILE, projectPath, relativePath),

    writeFile: (projectPath: string, relativePath: string, content: string): Promise<IPCResult<void>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_WRITE_FILE, projectPath, relativePath, content),

    deleteFile: (projectPath: string, relativePath: string): Promise<IPCResult<void>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_DELETE_FILE, projectPath, relativePath),

    selectUpload: (projectPath: string, category: KBCategory): Promise<IPCResult<KBFileContent | null>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_SELECT_UPLOAD, projectPath, category),

    createFromTemplate: (projectPath: string, category: KBCategory, templateIndex?: number): Promise<IPCResult<KBFileContent>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_CREATE_FROM_TEMPLATE, projectPath, category, templateIndex),

    processDocument: (projectPath: string, content: string, category: KBCategory, filename: string, convert: boolean = true): Promise<IPCResult<{ convertedContent: string; document: KBDocument }>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_PROCESS_DOCUMENT, projectPath, content, category, filename, convert),

    search: (projectPath: string, query: string, limit: number = 10): Promise<IPCResult<KBSearchResult[]>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_SEARCH, projectPath, query, limit),

    getIndex: (projectPath: string): Promise<IPCResult<KBIndex>> =>
      ipcRenderer.invoke(IPC_CHANNELS.KB_GET_INDEX, projectPath),

    onProcessingProgress: (callback: (progress: KBProcessingProgress) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: KBProcessingProgress): void => {
        callback(progress);
      };
      ipcRenderer.on(IPC_CHANNELS.KB_PROCESSING_PROGRESS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.KB_PROCESSING_PROGRESS, handler);
    }
  };
}
