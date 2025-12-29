/**
 * XAHEEN Web Adapter - API Client
 * 
 * HTTP client for connecting to FastAPI backend when running in web mode.
 * This replaces mock data with real API calls.
 * 
 * In production, uses relative URLs (same origin).
 * In development, VITE_API_URL can be set to point to localhost:8000.
 */

// Use relative URL in production (empty string = same origin)
// @ts-expect-error - Vite injects env
const API_URL = import.meta.env?.VITE_API_URL ?? '';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

class WebApiClient {
  private token: string | null = null;

  constructor() {
    // Load token from storage
    this.token = localStorage.getItem('xaheen_token');
  }

  /**
   * Login and get JWT token
   */
  async login(username: string, password: string): Promise<boolean> {
    try {
      const formData = new URLSearchParams();
      formData.append('username', username);
      formData.append('password', password);

      const res = await fetch(`${API_URL}/api/v1/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData,
      });

      if (!res.ok) throw new Error('Login failed');

      const data = await res.json();
      this.token = data.access_token;
      if (this.token) {
        localStorage.setItem('xaheen_token', this.token);
      }
      return true;
    } catch (err) {
      console.error('[WebApiClient] Login failed:', err);
      return false;
    }
  }

  /**
   * Check if authenticated
   */
  isAuthenticated(): boolean {
    return !!this.token;
  }

  /**
   * Logout
   */
  logout(): void {
    this.token = null;
    localStorage.removeItem('xaheen_token');
  }

  /**
   * Make authenticated API request
   */
  async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    try {
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...((options.headers as Record<string, string>) || {}),
      };

      const res = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.detail || `HTTP ${res.status}`,
        };
      }

      const data = await res.json();
      return { success: true, data };
    } catch (err) {
      console.error(`[WebApiClient] Request failed: ${endpoint}`, err);
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Request failed',
      };
    }
  }

  /**
   * GET request
   */
  async get<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'GET' });
  }

  /**
   * POST request
   */
  async post<T>(endpoint: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Create WebSocket connection
   */
  createWebSocket(endpoint: string): WebSocket {
    const wsUrl = API_URL ? API_URL.replace('http', 'ws') : `ws://${window.location.host}`;
    return new WebSocket(`${wsUrl}${endpoint}`);
  }
}

// Singleton instance
export const webApiClient = new WebApiClient();
