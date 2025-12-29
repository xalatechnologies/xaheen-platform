/**
 * XAHEEN Perplexity Service
 *
 * Shared service for Perplexity AI integration.
 * API Key only (Perplexity doesn't offer OAuth).
 */

export interface PerplexityModel {
  id: string;
  name: string;
}

// Available Perplexity models
export const PERPLEXITY_MODELS: PerplexityModel[] = [
  { id: 'sonar', name: 'Sonar (Fast)' },
  { id: 'sonar-pro', name: 'Sonar Pro (Advanced)' },
  { id: 'sonar-reasoning', name: 'Sonar Reasoning' },
];

class PerplexityService {
  private apiKey: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.apiKey = localStorage.getItem('perplexity_api_key');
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
   * User creates key at: https://www.perplexity.ai/settings/api
   */
  async connect(apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Verify key with a test request
      const response = await fetch('https://api.perplexity.ai/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'sonar',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 1
        })
      });

      if (!response.ok) {
        if (response.status === 401) {
          return { success: false, error: 'Invalid API key' };
        }
        return { success: false, error: 'Failed to verify key' };
      }

      this.apiKey = apiKey;
      localStorage.setItem('perplexity_api_key', apiKey);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Network error' };
    }
  }

  disconnect(): void {
    this.apiKey = null;
    localStorage.removeItem('perplexity_api_key');
  }

  /**
   * List available models
   */
  listModels(): PerplexityModel[] {
    return PERPLEXITY_MODELS;
  }

  /**
   * Search/Research query with citations
   */
  async search(
    query: string,
    model = 'sonar'
  ): Promise<{ content: string; citations: string[] }> {
    if (!this.apiKey) throw new Error('Not connected');

    const response = await fetch('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: query }]
      })
    });

    if (!response.ok) throw new Error('Search request failed');
    const data = await response.json();
    
    return {
      content: data.choices[0]?.message?.content || '',
      citations: data.citations || []
    };
  }
}

export const perplexityService = new PerplexityService();
export { PerplexityService };
