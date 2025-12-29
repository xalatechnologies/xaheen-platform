/**
 * Perplexity IPC Handlers
 * Handles web search and deep research operations via Perplexity AI
 */

import { ipcMain } from 'electron';
import type { BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants';
import type { IPCResult } from '../../shared/types';
import {
  perplexityService,
  type PerplexitySearchOptions,
  type PerplexityResearchOptions,
  type PerplexityResult,
  type PerplexityStreamChunk
} from '../perplexity-service';

export function registerPerplexityHandlers(getMainWindow?: () => BrowserWindow | null): void {
  // Check if API key is valid
  ipcMain.handle(
    IPC_CHANNELS.PERPLEXITY_CHECK_API_KEY,
    async (_event, apiKey?: string): Promise<IPCResult<{ valid: boolean; error?: string }>> => {
      try {
        if (apiKey) {
          perplexityService.setApiKey(apiKey);
        }
        const result = await perplexityService.checkApiKey();
        return { success: true, data: result };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to check API key';
        return { success: false, error: message };
      }
    }
  );

  // Perform web search
  ipcMain.handle(
    IPC_CHANNELS.PERPLEXITY_SEARCH,
    async (_event, options: PerplexitySearchOptions): Promise<IPCResult<PerplexityResult>> => {
      try {
        const result = await perplexityService.search(options);
        return { success: true, data: result };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Search failed';
        console.error('[Perplexity] Search error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Perform deep research with streaming
  ipcMain.handle(
    IPC_CHANNELS.PERPLEXITY_RESEARCH,
    async (_event, options: PerplexityResearchOptions, useStreaming: boolean = true): Promise<IPCResult<PerplexityResult>> => {
      try {
        const mainWindow = getMainWindow?.();

        if (useStreaming && mainWindow) {
          const onChunk = (chunk: PerplexityStreamChunk): void => {
            mainWindow.webContents.send(IPC_CHANNELS.PERPLEXITY_STREAM_CHUNK, chunk);
            if (chunk.done) {
              mainWindow.webContents.send(IPC_CHANNELS.PERPLEXITY_STREAM_COMPLETE, chunk);
            }
          };

          const result = await perplexityService.research(options, onChunk);
          return { success: true, data: result };
        } else {
          const result = await perplexityService.research(options);
          return { success: true, data: result };
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Research failed';
        console.error('[Perplexity] Research error:', message);
        
        const mainWindow = getMainWindow?.();
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.PERPLEXITY_STREAM_ERROR, { error: message });
        }
        
        return { success: false, error: message };
      }
    }
  );
}
