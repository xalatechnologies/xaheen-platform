/**
 * XAHEEN OpenAI Service
 *
 * Shared service for OpenAI integration.
 * API Key only (OpenAI doesn't offer OAuth).
 */

const API_BASE = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || '';

export interface OpenAIModel {
  id: string;
  object: string;
  owned_by: string;
}

class OpenAIService {
  private apiKey: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.apiKey = localStorage.getItem('openai_api_key');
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
   * User creates key at: https://platform.openai.com/api-keys
   */
  async connect(apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Verify key by listing models
      const response = await fetch('https://api.openai.com/v1/models', {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          return { success: false, error: 'Invalid API key' };
        }
        return { success: false, error: 'Failed to verify key' };
      }

      this.apiKey = apiKey;
      localStorage.setItem('openai_api_key', apiKey);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Network error' };
    }
  }

  disconnect(): void {
    this.apiKey = null;
    localStorage.removeItem('openai_api_key');
  }

  /**
   * List available models
   */
  async listModels(): Promise<OpenAIModel[]> {
    if (!this.apiKey) throw new Error('Not connected');

    const response = await fetch('https://api.openai.com/v1/models', {
      headers: { 'Authorization': `Bearer ${this.apiKey}` }
    });

    if (!response.ok) throw new Error('Failed to fetch models');
    const data = await response.json();
    return data.data;
  }

  /**
   * Chat completion
   */
  async chat(
    messages: { role: string; content: string }[],
    model = 'gpt-4'
  ): Promise<string> {
    if (!this.apiKey) throw new Error('Not connected');

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ model, messages })
    });

    if (!response.ok) throw new Error('Chat request failed');
    const data = await response.json();
    return data.choices[0]?.message?.content || '';
  }
}

export const openaiService = new OpenAIService();
export { OpenAIService };
