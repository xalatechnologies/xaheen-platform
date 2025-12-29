/**
 * Perplexity Preload API
 * Exposes Perplexity search and research operations to the renderer process
 */

import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../../../shared/constants';
import type { IPCResult } from '../../../shared/types';

/** Perplexity model types */
export type PerplexityModel =
  | 'sonar'
  | 'sonar-pro'
  | 'sonar-reasoning'
  | 'sonar-reasoning-pro';

/** Search focus areas */
export type SearchFocus =
  | 'web'
  | 'academic'
  | 'news'
  | 'youtube'
  | 'reddit'
  | 'writing';

/** Citation from search results */
export interface PerplexityCitation {
  url: string;
  title?: string;
  snippet?: string;
}

/** Search request options */
export interface PerplexitySearchOptions {
  query: string;
  model?: PerplexityModel;
  focus?: SearchFocus;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  returnCitations?: boolean;
  returnImages?: boolean;
}

/** Research request options */
export interface PerplexityResearchOptions {
  topic: string;
  context?: string;
  depth?: 'quick' | 'standard' | 'deep';
  focus?: SearchFocus;
  followUpQuestions?: string[];
}

/** Search/Research result */
export interface PerplexityResult {
  id: string;
  content: string;
  citations: PerplexityCitation[];
  images?: string[];
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/** Stream chunk for real-time responses */
export interface PerplexityStreamChunk {
  id: string;
  delta: string;
  citations?: PerplexityCitation[];
  done: boolean;
}

export interface PerplexityAPI {
  checkApiKey: (apiKey?: string) => Promise<IPCResult<{ valid: boolean; error?: string }>>;
  search: (options: PerplexitySearchOptions) => Promise<IPCResult<PerplexityResult>>;
  research: (options: PerplexityResearchOptions, useStreaming?: boolean) => Promise<IPCResult<PerplexityResult>>;
  onStreamChunk: (callback: (chunk: PerplexityStreamChunk) => void) => () => void;
  onStreamComplete: (callback: (chunk: PerplexityStreamChunk) => void) => () => void;
  onStreamError: (callback: (error: { error: string }) => void) => () => void;
}

export function createPerplexityAPI(): PerplexityAPI {
  return {
    checkApiKey: (apiKey?: string): Promise<IPCResult<{ valid: boolean; error?: string }>> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERPLEXITY_CHECK_API_KEY, apiKey),

    search: (options: PerplexitySearchOptions): Promise<IPCResult<PerplexityResult>> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERPLEXITY_SEARCH, options),

    research: (options: PerplexityResearchOptions, useStreaming: boolean = true): Promise<IPCResult<PerplexityResult>> =>
      ipcRenderer.invoke(IPC_CHANNELS.PERPLEXITY_RESEARCH, options, useStreaming),

    onStreamChunk: (callback: (chunk: PerplexityStreamChunk) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, chunk: PerplexityStreamChunk): void => {
        callback(chunk);
      };
      ipcRenderer.on(IPC_CHANNELS.PERPLEXITY_STREAM_CHUNK, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PERPLEXITY_STREAM_CHUNK, handler);
    },

    onStreamComplete: (callback: (chunk: PerplexityStreamChunk) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, chunk: PerplexityStreamChunk): void => {
        callback(chunk);
      };
      ipcRenderer.on(IPC_CHANNELS.PERPLEXITY_STREAM_COMPLETE, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PERPLEXITY_STREAM_COMPLETE, handler);
    },

    onStreamError: (callback: (error: { error: string }) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, error: { error: string }): void => {
        callback(error);
      };
      ipcRenderer.on(IPC_CHANNELS.PERPLEXITY_STREAM_ERROR, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PERPLEXITY_STREAM_ERROR, handler);
    }
  };
}
