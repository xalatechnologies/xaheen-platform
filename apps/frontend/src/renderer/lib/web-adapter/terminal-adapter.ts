/**
 * XAHEEN Web Adapter - Terminal Operations
 * 
 * WebSocket-based terminal for web mode.
 */

import { webApiClient } from './api-client';

// Terminal instances
const terminals: Map<string, WebSocket> = new Map();

export const terminalAdapter = {
  /**
   * Create terminal session
   */
  createTerminal: async (
    specId: string
  ): Promise<{ success: boolean; data: { id: string } }> => {
    const terminalId = `terminal-${specId}-${Date.now()}`;
    
    try {
      const ws = webApiClient.createWebSocket(`/ws/terminal/${specId}`);
      
      ws.onopen = () => {
        console.log(`[WebAdapter] Terminal connected: ${terminalId}`);
      };
      
      ws.onerror = (err) => {
        console.error(`[WebAdapter] Terminal error:`, err);
      };
      
      ws.onclose = () => {
        console.log(`[WebAdapter] Terminal closed: ${terminalId}`);
        terminals.delete(terminalId);
      };
      
      terminals.set(terminalId, ws);
      
      return { success: true, data: { id: terminalId } };
    } catch (err) {
      console.error('[WebAdapter] Failed to create terminal:', err);
      return { success: false, data: { id: '' } };
    }
  },

  /**
   * Write to terminal
   */
  writeToTerminal: async (
    terminalId: string,
    data: string
  ): Promise<void> => {
    const ws = terminals.get(terminalId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'input', data }));
    }
  },

  /**
   * Resize terminal
   */
  resizeTerminal: async (
    terminalId: string,
    cols: number,
    rows: number
  ): Promise<void> => {
    const ws = terminals.get(terminalId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'resize', cols, rows }));
    }
  },

  /**
   * Close terminal
   */
  closeTerminal: async (terminalId: string): Promise<void> => {
    const ws = terminals.get(terminalId);
    if (ws) {
      ws.close();
      terminals.delete(terminalId);
    }
  },

  /**
   * Set terminal output handler
   */
  onTerminalData: (
    terminalId: string,
    callback: (data: string) => void
  ): (() => void) => {
    const ws = terminals.get(terminalId);
    if (!ws) return () => {};

    const handler = (event: MessageEvent) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'output' && msg.data) {
          callback(msg.data);
        }
      } catch {
        // Raw data
        callback(event.data);
      }
    };

    ws.addEventListener('message', handler);
    return () => ws.removeEventListener('message', handler);
  },

  /**
   * Save terminal buffer (no-op for web)
   */
  saveTerminalBuffer: async (): Promise<void> => {
    // State is maintained server-side
  },

  /**
   * Load terminal buffer (no-op for web)
   */
  loadTerminalBuffer: async (): Promise<{ success: boolean; data: null }> => {
    return { success: true, data: null };
  },
};
