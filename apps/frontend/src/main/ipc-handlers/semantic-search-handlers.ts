/**
 * Semantic Search IPC Handlers
 *
 * Exposes semantic search functionality to the renderer process.
 */

import { ipcMain } from 'electron';
import type { BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants';
import type { IPCResult } from '../../shared/types';
import { getSemanticSearchService, initializeSemanticSearch } from '../semantic-search-service';
import type { SearchResult, SearchOptions } from '../semantic-search-service';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { app } from 'electron';

/**
 * Load Supabase credentials from settings
 */
function getSupabaseCredentials(): { url: string; key: string } | null {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json');
    if (!existsSync(settingsPath)) {
      return null;
    }

    const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    const url = settings.supabaseUrl || process.env.VITE_SUPABASE_URL;
    const key = settings.supabaseAnonKey || process.env.VITE_SUPABASE_ANON_KEY;

    if (!url || !key) {
      return null;
    }

    return { url, key };
  } catch {
    return null;
  }
}

/**
 * Get initialized search service
 */
function getSearchService() {
  const credentials = getSupabaseCredentials();
  if (!credentials) {
    throw new Error('Supabase credentials not configured');
  }

  initializeSemanticSearch(credentials.url, credentials.key);
  return getSemanticSearchService(credentials.url, credentials.key);
}

/**
 * Register semantic search IPC handlers
 */
export function registerSemanticSearchHandlers(
  _getMainWindow: () => BrowserWindow | null
): void {
  // Search knowledge base
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH,
    async (_, query: string, options?: SearchOptions): Promise<IPCResult<SearchResult[]>> => {
      try {
        const searchService = getSearchService();
        const results = await searchService.search(query, options);
        return { success: true, data: results };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Search failed'
        };
      }
    }
  );

  // Search by category
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH_BY_CATEGORY,
    async (_, query: string, category: string, options?: Omit<SearchOptions, 'categories'>): Promise<IPCResult<SearchResult[]>> => {
      try {
        const searchService = getSearchService();
        const results = await searchService.searchByCategory(query, category, options);
        return { success: true, data: results };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Search failed'
        };
      }
    }
  );

  // Search across multiple categories
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH_MULTIPLE_CATEGORIES,
    async (_, query: string, categories: string[], options?: Omit<SearchOptions, 'categories'>): Promise<IPCResult<SearchResult[]>> => {
      try {
        const searchService = getSearchService();
        const results = await searchService.searchMultipleCategories(query, categories, options);
        return { success: true, data: results };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Search failed'
        };
      }
    }
  );

  // Get search status
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH_STATUS,
    async (): Promise<IPCResult<{
      available: boolean;
      embeddingProvider?: string;
      supabaseConfigured: boolean;
    }>> => {
      try {
        const searchService = getSearchService();
        const status = searchService.getStatus();
        return { success: true, data: status };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to get search status'
        };
      }
    }
  );
}
