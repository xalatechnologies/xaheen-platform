/**
 * XAHEEN Claude/Anthropic Service
 *
 * Shared service for Anthropic Claude integration.
 * API Key only (Anthropic doesn't offer OAuth).
 */

const API_BASE = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || '';

export interface ClaudeModel {
  id: string;
  name: string;
}

// Available Claude models
export const CLAUDE_MODELS: ClaudeModel[] = [
  { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4' },
  { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet' },
  { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus' },
  { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku' },
];

class ClaudeService {
  private apiKey: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.apiKey = localStorage.getItem('anthropic_api_key');
    }
  }

  get isConnected(): boolean {
    return !!this.apiKey;
  }

  get key(): string | null {
    return this.apiKey;
  }

  /**
   * Connect with API Key
   * User creates key at: https://console.anthropic.com/settings/keys
   */
  async connect(apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Verify key with a minimal request
      // Note: Anthropic doesn't have a /models endpoint, so we'll just validate format
      if (!apiKey.startsWith('sk-ant-')) {
        return { success: false, error: 'Invalid key format. Should start with sk-ant-' };
      }

      // Try a minimal message to verify
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'hi' }]
        })
      });

      if (!response.ok) {
        if (response.status === 401) {
          return { success: false, error: 'Invalid API key' };
        }
        // Rate limit or other error - key might still be valid
        const err = await response.json().catch(() => ({}));
        if (err.error?.type === 'authentication_error') {
          return { success: false, error: 'Invalid API key' };
        }
      }

      this.apiKey = apiKey;
      localStorage.setItem('anthropic_api_key', apiKey);
      return { success: true };
    } catch (error) {
      // Network error but key format is valid, assume it's okay
      if (apiKey.startsWith('sk-ant-')) {
        this.apiKey = apiKey;
        localStorage.setItem('anthropic_api_key', apiKey);
        return { success: true };
      }
      return { success: false, error: 'Network error' };
    }
  }

  disconnect(): void {
    this.apiKey = null;
    localStorage.removeItem('anthropic_api_key');
  }

  /**
   * List available models
   */
  listModels(): ClaudeModel[] {
    return CLAUDE_MODELS;
  }

  /**
   * Chat completion
   */
  async chat(
    messages: { role: string; content: string }[],
    model = 'claude-sonnet-4-20250514',
    maxTokens = 4096
  ): Promise<string> {
    if (!this.apiKey) throw new Error('Not connected');

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        messages
      })
    });

    if (!response.ok) throw new Error('Chat request failed');
    const data = await response.json();
    return data.content[0]?.text || '';
  }
}

export const claudeService = new ClaudeService();
export { ClaudeService };
