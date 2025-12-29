/**
 * XAHEEN Slack Service
 *
 * Shared service for Slack integration.
 * Supports OAuth (when configured) + Bot Token.
 */

const API_BASE = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || '';

export interface SlackChannel {
  id: string;
  name: string;
  is_private: boolean;
}

export interface SlackUser {
  id: string;
  name: string;
  real_name: string;
}

class SlackService {
  private token: string | null = null;
  private teamName: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.token = localStorage.getItem('slack_token');
      this.teamName = localStorage.getItem('slack_team');
    }
  }

  get isConnected(): boolean {
    return !!this.token;
  }

  get accessToken(): string | null {
    return this.token;
  }

  get team(): string | null {
    return this.teamName;
  }

  /**
   * Check if OAuth is available
   */
  async checkOAuthAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE}/api/v1/slack/status`);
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
      const response = await fetch(`${API_BASE}/api/v1/slack/auth`);
      const data = await response.json();

      if (!data.auth_url) {
        return { success: false, error: 'OAuth not configured' };
      }

      const popup = window.open(data.auth_url, 'slack-oauth', 'width=600,height=700');

      return new Promise((resolve) => {
        const handleMessage = (event: MessageEvent) => {
          if (event.data?.type === 'slack_auth_success') {
            this.token = event.data.token;
            this.teamName = event.data.team;
            localStorage.setItem('slack_token', event.data.token);
            localStorage.setItem('slack_team', event.data.team || '');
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
   * Connect with Bot Token
   * User creates at: https://api.slack.com/apps → OAuth & Permissions
   */
  async connect(botToken: string): Promise<{ success: boolean; error?: string }> {
    try {
      if (!botToken.startsWith('xoxb-')) {
        return { success: false, error: 'Invalid token format. Should start with xoxb-' };
      }

      const response = await fetch('https://slack.com/api/auth.test', {
        headers: { 'Authorization': `Bearer ${botToken}` }
      });

      const data = await response.json();
      
      if (!data.ok) {
        return { success: false, error: data.error || 'Invalid token' };
      }

      this.token = botToken;
      this.teamName = data.team || 'Slack';
      localStorage.setItem('slack_token', botToken);
      localStorage.setItem('slack_team', this.teamName);
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }

  disconnect(): void {
    this.token = null;
    this.teamName = null;
    localStorage.removeItem('slack_token');
    localStorage.removeItem('slack_team');
  }

  /**
   * List channels
   */
  async listChannels(): Promise<SlackChannel[]> {
    if (!this.token) throw new Error('Not connected');

    const response = await fetch('https://slack.com/api/conversations.list', {
      headers: { 'Authorization': `Bearer ${this.token}` }
    });

    const data = await response.json();
    if (!data.ok) throw new Error(data.error);
    
    return data.channels.map((ch: any) => ({
      id: ch.id,
      name: ch.name,
      is_private: ch.is_private
    }));
  }

  /**
   * Send message to channel
   */
  async sendMessage(channel: string, text: string): Promise<boolean> {
    if (!this.token) throw new Error('Not connected');

    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ channel, text })
    });

    const data = await response.json();
    return data.ok;
  }
}

export const slackService = new SlackService();
export { SlackService };
