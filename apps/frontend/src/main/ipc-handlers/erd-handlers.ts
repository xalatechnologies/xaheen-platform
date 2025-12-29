/**
 * ERD Canvas IPC Handlers
 * Handles loading/saving ERD canvas data, exporting to Prisma/Mermaid, and AI generation
 */

import { ipcMain, dialog } from 'electron';
import type { BrowserWindow } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC_CHANNELS } from '../../shared/constants';
import type { IPCResult } from '../../shared/types';
import { ensureDir, safeReadFile, safeWriteFile } from '../fs-utils';
import { erdGenerator } from '../erd-generator';

interface ERDCanvasState {
  version: number;
  entities: unknown[];
  relationships: unknown[];
  layout: {
    nodes: unknown[];
    viewport: { x: number; y: number; zoom: number };
  };
}

const DEFAULT_CANVAS_STATE: ERDCanvasState = {
  version: 1,
  entities: [],
  relationships: [],
  layout: {
    nodes: [],
    viewport: { x: 0, y: 0, zoom: 1 }
  }
};

function getERDPaths(projectPath: string): {
  canvasPath: string;
  prismaPath: string;
  mermaidPath: string;
  dataDir: string;
} {
  const dataDir = path.join(projectPath, 'docs', 'knowledge_base', 'data');
  return {
    dataDir,
    canvasPath: path.join(dataDir, 'erd.canvas.json'),
    prismaPath: path.join(dataDir, 'schema.prisma'),
    mermaidPath: path.join(dataDir, 'erd.mmd')
  };
}

export function registerERDHandlers(getMainWindow?: () => BrowserWindow | null): void {
  // Set up rate limit listener for ERD generator
  if (getMainWindow) {
    erdGenerator.on('sdk-rate-limit', (rateLimitInfo) => {
      const mainWindow = getMainWindow();
      if (mainWindow) {
        mainWindow.webContents.send(IPC_CHANNELS.CLAUDE_SDK_RATE_LIMIT, rateLimitInfo);
      }
    });
  }
  ipcMain.handle(
    IPC_CHANNELS.ERD_LOAD,
    async (_event, projectPath: string): Promise<IPCResult<ERDCanvasState>> => {
      try {
        const { canvasPath, dataDir } = getERDPaths(projectPath);

        ensureDir(dataDir);

        if (!fs.existsSync(canvasPath)) {
          fs.writeFileSync(canvasPath, JSON.stringify(DEFAULT_CANVAS_STATE, null, 2), 'utf-8');
          return { success: true, data: DEFAULT_CANVAS_STATE };
        }

        const content = safeReadFile(canvasPath);
        if (!content) {
          return { success: true, data: DEFAULT_CANVAS_STATE };
        }

        const canvas = JSON.parse(content) as ERDCanvasState;
        return { success: true, data: canvas };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load ERD canvas';
        console.error('[ERD] Load error:', message);
        return { success: false, error: message };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.ERD_SAVE,
    async (_event, projectPath: string, canvas: ERDCanvasState): Promise<IPCResult<void>> => {
      try {
        const { canvasPath, dataDir } = getERDPaths(projectPath);

        ensureDir(dataDir);

        const content = JSON.stringify(canvas, null, 2);
        safeWriteFile(canvasPath, content);

        return { success: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to save ERD canvas';
        console.error('[ERD] Save error:', message);
        return { success: false, error: message };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.ERD_EXPORT_PRISMA,
    async (_event, projectPath: string, content: string): Promise<IPCResult<void>> => {
      try {
        const { prismaPath, dataDir } = getERDPaths(projectPath);

        ensureDir(dataDir);
        safeWriteFile(prismaPath, content);

        return { success: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to export Prisma schema';
        console.error('[ERD] Prisma export error:', message);
        return { success: false, error: message };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.ERD_EXPORT_MERMAID,
    async (_event, projectPath: string, content: string): Promise<IPCResult<void>> => {
      try {
        const { mermaidPath, dataDir } = getERDPaths(projectPath);

        ensureDir(dataDir);
        safeWriteFile(mermaidPath, content);

        return { success: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to export Mermaid ERD';
        console.error('[ERD] Mermaid export error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Find potential ERD source files in a project
  ipcMain.handle(
    IPC_CHANNELS.ERD_FIND_SOURCES,
    async (_event, projectPath: string): Promise<IPCResult<string[]>> => {
      try {
        const sources = erdGenerator.findERDSources(projectPath);
        return { success: true, data: sources };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to find ERD sources';
        console.error('[ERD] Find sources error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Generate ERD from a file using AI
  ipcMain.handle(
    IPC_CHANNELS.ERD_GENERATE_FROM_FILE,
    async (_event, filePath: string, projectContext?: string): Promise<IPCResult<ERDCanvasState>> => {
      try {
        const mainWindow = getMainWindow?.();
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_PROGRESS, {
            status: 'generating',
            message: 'Analyzing document with AI...'
          });
        }

        const result = await erdGenerator.generateFromFile(filePath, projectContext);

        if (result) {
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_COMPLETE, result);
          }
          return { success: true, data: result };
        } else {
          const error = 'AI generation returned no result';
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_ERROR, { error });
          }
          return { success: false, error };
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to generate ERD from file';
        console.error('[ERD] Generate from file error:', message);
        const mainWindow = getMainWindow?.();
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_ERROR, { error: message });
        }
        return { success: false, error: message };
      }
    }
  );

  // Generate ERD from markdown content using AI
  ipcMain.handle(
    IPC_CHANNELS.ERD_GENERATE_FROM_CONTENT,
    async (_event, content: string, projectContext?: string): Promise<IPCResult<ERDCanvasState>> => {
      try {
        const mainWindow = getMainWindow?.();
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_PROGRESS, {
            status: 'generating',
            message: 'Analyzing content with AI...'
          });
        }

        const result = await erdGenerator.generateFromMarkdown(content, projectContext);

        if (result) {
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_COMPLETE, result);
          }
          return { success: true, data: result };
        } else {
          const error = 'AI generation returned no result';
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_ERROR, { error });
          }
          return { success: false, error };
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to generate ERD from content';
        console.error('[ERD] Generate from content error:', message);
        const mainWindow = getMainWindow?.();
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.ERD_GENERATION_ERROR, { error: message });
        }
        return { success: false, error: message };
      }
    }
  );

  // Select a file for ERD generation
  ipcMain.handle(
    IPC_CHANNELS.ERD_SELECT_FILE,
    async (): Promise<IPCResult<{ filePath: string; content: string } | null>> => {
      try {
        const mainWindow = getMainWindow?.();
        const dialogOptions: Electron.OpenDialogOptions = {
          properties: ['openFile'],
          filters: [
            { name: 'Markdown & Text', extensions: ['md', 'markdown', 'txt', 'prisma'] },
            { name: 'All Files', extensions: ['*'] }
          ],
          title: 'Select ERD Source File'
        };

        const result = mainWindow
          ? await dialog.showOpenDialog(mainWindow, dialogOptions)
          : await dialog.showOpenDialog(dialogOptions);

        if (result.canceled || result.filePaths.length === 0) {
          return { success: true, data: null };
        }

        const filePath = result.filePaths[0];
        const content = fs.readFileSync(filePath, 'utf-8');

        return {
          success: true,
          data: { filePath, content }
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to select file';
        console.error('[ERD] File select error:', message);
        return { success: false, error: message };
      }
    }
  );
}
