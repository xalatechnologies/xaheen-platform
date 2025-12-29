/**
 * Supabase Client for XAHEEN Web App
 * 
 * Provides authenticated Supabase client for database operations.
 * Gracefully handles missing credentials (local development without Supabase).
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Environment variables (from Vite)
const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';

// Only create client if credentials are available
let supabaseClient: SupabaseClient | null = null;

if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
} else {
  console.warn('[Supabase] Missing environment variables. Supabase features will be disabled.');
  console.warn('[Supabase] Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable.');
}

// Export the client (may be null if not configured)
export const supabase = supabaseClient;

// Database types
export interface Database {
  public: {
    Tables: {
      projects: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          source: 'github' | 'local';
          github_repo: string | null;
          github_url: string | null;
          github_branch: string | null;
          status: 'active' | 'archived' | 'deleted';
          created_at: string;
          updated_at: string;
          last_synced_at: string | null;
          local_path: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          source: 'github' | 'local';
          github_repo?: string | null;
          github_url?: string | null;
          github_branch?: string | null;
          status?: 'active' | 'archived' | 'deleted';
          created_at?: string;
          updated_at?: string;
          last_synced_at?: string | null;
          local_path?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          source?: 'github' | 'local';
          github_repo?: string | null;
          github_url?: string | null;
          github_branch?: string | null;
          status?: 'active' | 'archived' | 'deleted';
          created_at?: string;
          updated_at?: string;
          last_synced_at?: string | null;
          local_path?: string | null;
        };
      };
      user_integrations: {
        Row: {
          id: string;
          user_id: string;
          provider: 'github' | 'notion' | 'slack' | 'openai' | 'anthropic' | 'perplexity';
          access_token: string;
          refresh_token: string | null;
          token_type: string | null;
          username: string | null;
          email: string | null;
          scopes: string[] | null;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider: 'github' | 'notion' | 'slack' | 'openai' | 'anthropic' | 'perplexity';
          access_token: string;
          refresh_token?: string | null;
          token_type?: string | null;
          username?: string | null;
          email?: string | null;
          scopes?: string[] | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider?: 'github' | 'notion' | 'slack' | 'openai' | 'anthropic' | 'perplexity';
          access_token?: string;
          refresh_token?: string | null;
          token_type?: string | null;
          username?: string | null;
          email?: string | null;
          scopes?: string[] | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
  };
}

// Type helpers
export type SupabaseProject = Database['public']['Tables']['projects']['Row'];
export type SupabaseIntegration = Database['public']['Tables']['user_integrations']['Row'];
export type ProjectInsert = Database['public']['Tables']['projects']['Insert'];
export type ProjectUpdate = Database['public']['Tables']['projects']['Update'];
export type IntegrationInsert = Database['public']['Tables']['user_integrations']['Insert'];
export type IntegrationUpdate = Database['public']['Tables']['user_integrations']['Update'];

/**
 * Check if Supabase is configured and available
 */
export function isSupabaseAvailable(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/**
 * Get current user session
 */
export async function getCurrentUser() {
  if (!isSupabaseAvailable() || !supabase) {
    return null;
  }

  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

/**
 * Sign in with email and password
 */
export async function signInWithEmail(email: string, password: string) {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

/**
 * Sign up with email and password
 */
export async function signUpWithEmail(email: string, password: string) {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

/**
 * Sign out
 */
export async function signOut() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }

  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Sign in with GitHub OAuth
 */
export async function signInWithGitHub() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}
