/**
 * XAHEEN Notion Service
 *
 * Shared service for Notion integration.
 * Supports OAuth (when configured) + API Key.
 */

const API_BASE = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || '';

export interface NotionPage {
  id: string;
  title: string;
  url: string;
  icon?: string;
}

export interface NotionDatabase {
  id: string;
  title: string;
  url: string;
}

class NotionService {
  private apiKey: string | null = null;
  private workspaceName: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.apiKey = localStorage.getItem('notion_api_key');
      this.workspaceName = localStorage.getItem('notion_workspace');
    }
  }

  get isConnected(): boolean {
    return !!this.apiKey;
  }

  get key(): string | null {
    return this.apiKey;
  }

  get workspace(): string | null {
    return this.workspaceName;
  }

  /**
   * Check if OAuth is available
   */
  async checkOAuthAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE}/api/v1/notion/status`);
      if (response.ok) {
        const data = await response.json();
        return data.oauth_available === true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Connect with OAuth (if configured)
   */
  async connectWithOAuth(): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${API_BASE}/api/v1/notion/auth`);
      const data = await response.json();

      if (!data.auth_url) {
        return { success: false, error: 'OAuth not configured' };
      }

      const popup = window.open(data.auth_url, 'notion-oauth', 'width=600,height=700');

      return new Promise((resolve) => {
        const handleMessage = (event: MessageEvent) => {
          if (event.data?.type === 'notion_auth_success') {
            this.apiKey = event.data.token;
            this.workspaceName = event.data.workspace;
            localStorage.setItem('notion_api_key', event.data.token);
            localStorage.setItem('notion_workspace', event.data.workspace || '');
            window.removeEventListener('message', handleMessage);
            resolve({ success: true });
          }
        };
        window.addEventListener('message', handleMessage);

        if (!popup) {
          window.removeEventListener('message', handleMessage);
          resolve({ success: false, error: 'Popup blocked' });
        }

        setTimeout(() => {
          window.removeEventListener('message', handleMessage);
          resolve({ success: false, error: 'Timeout' });
        }, 5 * 60 * 1000);
      });
    } catch {
      return { success: false, error: 'Network error' };
    }
  }

  /**
   * Connect with Integration Token
   * User creates at: https://www.notion.so/my-integrations
   */
  async connect(apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch('https://api.notion.com/v1/users/me', {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Notion-Version': '2022-06-28'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          return { success: false, error: 'Invalid integration token' };
        }
        return { success: false, error: 'Failed to verify token' };
      }

      const userData = await response.json();
      
      this.apiKey = apiKey;
      this.workspaceName = userData.name || 'Notion';
      localStorage.setItem('notion_api_key', apiKey);
      localStorage.setItem('notion_workspace', this.workspaceName);
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }

  disconnect(): void {
    this.apiKey = null;
    this.workspaceName = null;
    localStorage.removeItem('notion_api_key');
    localStorage.removeItem('notion_workspace');
  }

  /**
   * Search pages and databases
   */
  async search(query: string): Promise<(NotionPage | NotionDatabase)[]> {
    if (!this.apiKey) throw new Error('Not connected');

    const response = await fetch('https://api.notion.com/v1/search', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query })
    });

    if (!response.ok) throw new Error('Search failed');
    const data = await response.json();
    
    return data.results.map((item: any) => ({
      id: item.id,
      title: item.properties?.title?.title?.[0]?.plain_text || 
             item.title?.[0]?.plain_text || 'Untitled',
      url: item.url,
      icon: item.icon?.emoji
    }));
  }
}

export const notionService = new NotionService();
export { NotionService };
