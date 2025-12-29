/**
 * ERD Canvas Preload API
 * Exposes ERD canvas operations to the renderer process
 */

import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../../../shared/constants';
import type { IPCResult } from '../../../shared/types';

interface ERDCanvasState {
  version: number;
  entities: unknown[];
  relationships: unknown[];
  layout: {
    nodes: unknown[];
    viewport: { x: number; y: number; zoom: number };
  };
}

interface ERDGenerationProgress {
  status: 'generating' | 'complete' | 'error';
  message: string;
}

interface ERDFileSelection {
  filePath: string;
  content: string;
}

export interface ERDAPI {
  loadCanvas: (projectPath: string) => Promise<IPCResult<ERDCanvasState>>;
  saveCanvas: (projectPath: string, canvas: ERDCanvasState) => Promise<IPCResult<void>>;
  exportPrisma: (projectPath: string, content: string) => Promise<IPCResult<void>>;
  exportMermaid: (projectPath: string, content: string) => Promise<IPCResult<void>>;
  findSources: (projectPath: string) => Promise<IPCResult<string[]>>;
  generateFromFile: (filePath: string, projectContext?: string) => Promise<IPCResult<ERDCanvasState>>;
  generateFromContent: (content: string, projectContext?: string) => Promise<IPCResult<ERDCanvasState>>;
  selectFile: () => Promise<IPCResult<ERDFileSelection | null>>;
  onGenerationProgress: (callback: (progress: ERDGenerationProgress) => void) => () => void;
  onGenerationComplete: (callback: (canvas: ERDCanvasState) => void) => () => void;
  onGenerationError: (callback: (error: { error: string }) => void) => () => void;
}

export function createERDAPI(): ERDAPI {
  return {
    loadCanvas: (projectPath: string): Promise<IPCResult<ERDCanvasState>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_LOAD, projectPath),

    saveCanvas: (projectPath: string, canvas: ERDCanvasState): Promise<IPCResult<void>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_SAVE, projectPath, canvas),

    exportPrisma: (projectPath: string, content: string): Promise<IPCResult<void>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_EXPORT_PRISMA, projectPath, content),

    exportMermaid: (projectPath: string, content: string): Promise<IPCResult<void>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_EXPORT_MERMAID, projectPath, content),

    findSources: (projectPath: string): Promise<IPCResult<string[]>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_FIND_SOURCES, projectPath),

    generateFromFile: (filePath: string, projectContext?: string): Promise<IPCResult<ERDCanvasState>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_GENERATE_FROM_FILE, filePath, projectContext),

    generateFromContent: (content: string, projectContext?: string): Promise<IPCResult<ERDCanvasState>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_GENERATE_FROM_CONTENT, content, projectContext),

    selectFile: (): Promise<IPCResult<ERDFileSelection | null>> =>
      ipcRenderer.invoke(IPC_CHANNELS.ERD_SELECT_FILE),

    onGenerationProgress: (callback: (progress: ERDGenerationProgress) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: ERDGenerationProgress): void => {
        callback(progress);
      };
      ipcRenderer.on(IPC_CHANNELS.ERD_GENERATION_PROGRESS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.ERD_GENERATION_PROGRESS, handler);
    },

    onGenerationComplete: (callback: (canvas: ERDCanvasState) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, canvas: ERDCanvasState): void => {
        callback(canvas);
      };
      ipcRenderer.on(IPC_CHANNELS.ERD_GENERATION_COMPLETE, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.ERD_GENERATION_COMPLETE, handler);
    },

    onGenerationError: (callback: (error: { error: string }) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, error: { error: string }): void => {
        callback(error);
      };
      ipcRenderer.on(IPC_CHANNELS.ERD_GENERATION_ERROR, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.ERD_GENERATION_ERROR, handler);
    }
  };
}
