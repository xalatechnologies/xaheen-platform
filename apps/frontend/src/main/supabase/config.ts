/**
 * Supabase Configuration
 * 
 * Auto-loads Supabase settings from environment variables.
 * Used by all Supabase services in the app.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env file from frontend directory
const envPath = path.join(__dirname, '..', '..', '..', '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  projectId: string;
  serviceRoleKey?: string;
}

/**
 * Get Supabase configuration from environment variables
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const projectId = process.env.SUPABASE_PROJECT_ID;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey) {
    console.warn('[SupabaseConfig] Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment');
    return null;
  }

  return {
    url,
    anonKey,
    projectId: projectId || extractProjectId(url),
    serviceRoleKey,
  };
}

/**
 * Extract project ID from Supabase URL
 */
function extractProjectId(url: string): string {
  // URL format: https://<project-id>.supabase.co
  const match = url.match(/https:\/\/([^.]+)\.supabase\.co/);
  return match ? match[1] : '';
}

/**
 * Check if Supabase is configured
 */
export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

/**
 * Default configuration for new projects
 */
export const DEFAULT_SUPABASE_CONFIG = {
  embeddingModel: 'openai' as const,
  embeddingDimensions: 1536,
  tables: {
    projects: 'projects',
    documents: 'kb_documents',
    chunks: 'kb_chunks',
    assets: 'kb_assets',
    skills: 'skills',
    lspData: 'lsp_data',
    bmadArtifacts: 'bmad_artifacts',
  },
  storageBuckets: {
    images: 'project-images',
    sketches: 'project-sketches',
    exports: 'project-exports',
  },
};
