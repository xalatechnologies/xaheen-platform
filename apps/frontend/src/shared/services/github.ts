/**
 * XAHEEN GitHub Service
 *
 * Shared service for GitHub integration.
 * Works for both Desktop (Electron) and Web modes.
 * 
 * All API calls are proxied through the backend to avoid CSP issues.
 */

// Get API base URL from environment or use relative URL
const API_BASE = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || '';

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  clone_url: string;
  private: boolean;
  default_branch: string;
}

export interface GitHubUser {
  login: string;
  avatar_url: string;
  name: string | null;
}

export interface ImportResult {
  success: boolean;
  project_path: string;
  repo_name: string;
  message: string;
}

export interface CreateRepoResult {
  success: boolean;
  repo_full_name: string;
  html_url: string;
  clone_url: string;
  project_path: string | null;
  message: string;
}

class GitHubService {
  private token: string | null = null;
  private user: GitHubUser | null = null;
  private authMethod: 'oauth' | 'token' | null = null;

  constructor() {
    // Load token from localStorage if available
    if (typeof window !== 'undefined') {
      this.token = localStorage.getItem('github_token');
      this.authMethod = localStorage.getItem('github_auth_method') as 'oauth' | 'token' | null;
      const userJson = localStorage.getItem('github_user');
      if (userJson) {
        try {
          this.user = JSON.parse(userJson);
        } catch {
          // Invalid JSON, ignore
        }
      }
    }
  }

  /**
   * Check if connected to GitHub
   */
  get isConnected(): boolean {
    return !!this.token;
  }

  /**
   * Get current GitHub user
   */
  get currentUser(): GitHubUser | null {
    return this.user;
  }

  /**
   * Get stored token
   */
  get accessToken(): string | null {
    return this.token;
  }

  /**
   * Check if OAuth is available (server has it configured)
   */
  async checkOAuthAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE}/api/v1/github/status`);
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
   * Start OAuth flow (if OAuth App is configured)
   * Opens popup for GitHub authorization
   */
  async authenticateWithOAuth(): Promise<{ success: boolean; error?: string }> {
    try {
      // Get auth URL from backend
      const response = await fetch(`${API_BASE}/api/v1/github/auth?redirect_uri=/`);
      const data = await response.json();

      if (data.error || !data.auth_url) {
        return { success: false, error: data.error || 'OAuth not configured' };
      }

      // Open popup for OAuth
      const popup = window.open(
        data.auth_url,
        'github-oauth',
        'width=600,height=700,scrollbars=yes'
      );

      // Listen for message from popup
      return new Promise((resolve) => {
        const handleMessage = (event: MessageEvent) => {
          if (event.data?.type === 'github_auth_success') {
            this.token = event.data.token;
            this.user = { login: event.data.username, avatar_url: '', name: null };
            this.authMethod = 'oauth';

            // Store in localStorage
            localStorage.setItem('github_token', event.data.token);
            localStorage.setItem('github_user', JSON.stringify(this.user));
            localStorage.setItem('github_auth_method', 'oauth');

            window.removeEventListener('message', handleMessage);
            resolve({ success: true });
          }
        };

        window.addEventListener('message', handleMessage);

        // Check if popup was blocked
        if (!popup) {
          window.removeEventListener('message', handleMessage);
          resolve({ success: false, error: 'Popup blocked. Please allow popups.' });
        }

        // Timeout after 5 minutes
        setTimeout(() => {
          window.removeEventListener('message', handleMessage);
          resolve({ success: false, error: 'Authentication timed out' });
        }, 5 * 60 * 1000);
      });
    } catch (error) {
      console.error('[GitHub] OAuth error:', error);
      return { success: false, error: 'Network error' };
    }
  }

  /**
   * Connect with Personal Access Token
   * Verifies token through backend proxy to avoid CSP issues
   */
  async connectWithToken(token: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Verify token through backend proxy (avoids CSP issues)
      const response = await fetch(`${API_BASE}/api/v1/github/verify`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          return { success: false, error: 'Invalid token. Please check and try again.' };
        }
        const error = await response.json().catch(() => ({}));
        return { success: false, error: error.detail || 'Failed to verify token' };
      }

      const data = await response.json();
      
      this.token = token;
      this.user = {
        login: data.user.login,
        avatar_url: data.user.avatar_url,
        name: data.user.name
      };
      this.authMethod = 'token';

      // Store in localStorage
      localStorage.setItem('github_token', token);
      localStorage.setItem('github_user', JSON.stringify(this.user));
      localStorage.setItem('github_auth_method', 'token');

      return { success: true };
    } catch (error) {
      console.error('[GitHub] Connection error:', error);
      return { success: false, error: 'Network error. Please try again.' };
    }
  }

  /**
   * Disconnect from GitHub
   */
  disconnect(): void {
    this.token = null;
    this.user = null;
    this.authMethod = null;
    localStorage.removeItem('github_token');
    localStorage.removeItem('github_user');
    localStorage.removeItem('github_auth_method');
  }

  /**
   * List user's repositories through backend proxy
   */
  async listRepos(): Promise<GitHubRepo[]> {
    if (!this.token) {
      throw new Error('Not connected to GitHub');
    }

    // Use backend proxy to avoid CSP issues
    const response = await fetch(`${API_BASE}/api/v1/github/repos`, {
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        this.disconnect();
        throw new Error('Token expired. Please reconnect.');
      }
      throw new Error('Failed to fetch repositories');
    }

    const repos = await response.json();

    return repos.map((repo: any) => ({
      id: repo.id,
      name: repo.name,
      full_name: repo.full_name,
      description: repo.description,
      html_url: repo.html_url,
      clone_url: repo.clone_url,
      private: repo.private,
      default_branch: repo.default_branch || 'main'
    }));
  }

  /**
   * Import (clone) an existing repository via backend
   */
  async importRepo(repoFullName: string, branch?: string): Promise<ImportResult> {
    if (!this.token) {
      throw new Error('Not connected to GitHub');
    }

    const response = await fetch(`${API_BASE}/api/v1/github/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({
        repo_full_name: repoFullName,
        branch
      })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || 'Failed to import repository');
    }

    return response.json();
  }

  /**
   * Create a new repository on GitHub via backend proxy
   */
  async createRepo(
    name: string,
    options: {
      description?: string;
      private?: boolean;
    } = {}
  ): Promise<CreateRepoResult> {
    if (!this.token) {
      throw new Error('Not connected to GitHub');
    }

    // Create repo through backend proxy (avoids CSP issues)
    const response = await fetch(`${API_BASE}/api/v1/github/repos/create`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name,
        description: options.description || 'Created by XAHEEN',
        private: options.private ?? false,
        auto_init: true
      })
    });

    if (!response.ok) {
      if (response.status === 422) {
        throw new Error('Repository name already exists');
      }
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || 'Failed to create repository');
    }

    return response.json();
  }
}

// Export singleton instance
export const githubService = new GitHubService();

// Export class for testing
export { GitHubService };
