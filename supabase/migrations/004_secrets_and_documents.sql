-- Migration: Secrets Management & Document Storage
-- Description: Supabase Vault for secrets encryption, Storage for all documents with vector indexing

-- ==============================================
-- 1. SECRETS MANAGEMENT (with Supabase Vault)
-- ==============================================

-- Note: Supabase Vault encrypts secrets at rest using pgcrypto + pgsodium
-- Vault secrets are NOT directly queryable, only via vault.decrypted_secrets view

-- Create secrets table (uses Vault encryption by default)
CREATE TABLE IF NOT EXISTS vault.secrets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  secret TEXT NOT NULL, -- Encrypted automatically by Vault
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Project-specific secrets (API keys, tokens, credentials)
CREATE TABLE IF NOT EXISTS public.project_secrets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  key TEXT NOT NULL, -- e.g., 'DATABASE_URL', 'STRIPE_SECRET_KEY'
  vault_secret_id UUID REFERENCES vault.secrets(id) ON DELETE CASCADE,
  
  -- Metadata (NOT the actual secret value)
  description TEXT,
  secret_type TEXT CHECK (secret_type IN ('api_key', 'database_url', 'oauth_token', 'ssh_key', 'certificate', 'other')),
  
  -- Rotation tracking
  last_rotated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT unique_project_key UNIQUE(project_id, key)
);

CREATE INDEX IF NOT EXISTS idx_project_secrets_project_id ON public.project_secrets(project_id);

ALTER TABLE public.project_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage secrets for own projects" ON public.project_secrets
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = project_secrets.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 2. DOCUMENT STORAGE (PRDs, SRSDs, etc.)
-- ==============================================

-- Extend specs table to support file storage
ALTER TABLE public.specs ADD COLUMN IF NOT EXISTS file_url TEXT;
ALTER TABLE public.specs ADD COLUMN IF NOT EXISTS file_size_bytes INTEGER;
ALTER TABLE public.specs ADD COLUMN IF NOT EXISTS file_type TEXT; -- 'markdown', 'pdf', 'docx', 'txt'

-- Generic documents table for all .xaheen assets
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  -- Document metadata
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL, -- 'spec', 'prd', 'srsd', 'architecture', 'api_doc', 'guide', 'meeting_notes', 'other'
  
  -- Storage
  file_url TEXT NOT NULL, -- Supabase Storage path
  file_name TEXT NOT NULL,
  file_size_bytes INTEGER,
  file_type TEXT, -- 'md', 'pdf', 'docx', 'txt', 'json', 'yaml'
  mime_type TEXT,
  
  -- Content (for searchability)
  extracted_text TEXT, -- Extracted from PDF/DOCX for indexing
  
  -- Vector embedding
  embedding vector(1536),
  
  -- Version control
  version INTEGER DEFAULT 1,
  parent_id UUID REFERENCES public.documents(id), -- For versioning
  
  -- Tags
  tags TEXT[],
  
  -- Metadata
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_documents_project_id ON public.documents(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_category ON public.documents(category);
CREATE INDEX IF NOT EXISTS idx_documents_embedding ON public.documents USING ivfflat (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_documents_tags ON public.documents USING GIN (tags);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage documents for own projects" ON public.documents
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = documents.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 3. VECTORIZED ASSETS (entire .xaheen folder)
-- ==============================================

-- Generic assets table for EVERYTHING in .xaheen
CREATE TABLE IF NOT EXISTS public.project_assets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  -- Asset metadata
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL, -- 'template', 'prompt', 'config', 'schema', 'script', 'data', 'image', 'other'
  path TEXT NOT NULL, -- Original .xaheen path (e.g., '.xaheen/prompts/code_review.txt')
  
  -- Storage
  file_url TEXT, -- Supabase Storage URL (if binary/large)
  content TEXT, -- Inline content (if small/text)
  
  -- Vector embedding (even for code/config/prompts!)
  embedding vector(1536),
  
  -- Usage tracking
  usage_count INTEGER DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  
  -- Metadata
  tags TEXT[],
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assets_project_id ON public.project_assets(project_id);
CREATE INDEX IF NOT EXISTS idx_assets_type ON public.project_assets(asset_type);
CREATE INDEX IF NOT EXISTS idx_assets_embedding ON public.project_assets USING ivfflat (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_assets_path ON public.project_assets(path);

ALTER TABLE public.project_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage assets for own projects" ON public.project_assets
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = project_assets.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 4. COMPREHENSIVE SEMANTIC SEARCH
-- ==============================================

-- Updated search function to include documents and assets
CREATE OR REPLACE FUNCTION public.search_all_project_content(
  p_project_id UUID,
  p_query_embedding vector(1536),
  p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
  source_type TEXT,
  source_id UUID,
  title TEXT,
  content TEXT,
  file_url TEXT,
  similarity FLOAT
) AS $$
BEGIN
  RETURN QUERY
  -- Specs
  (
    SELECT 'spec'::TEXT, id, title, content, file_url, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.specs
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  -- BMAD artifacts
  (
    SELECT 'bmad'::TEXT, id, title, content, NULL::TEXT, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.bmad_artifacts
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  -- Ideations
  (
    SELECT 'ideation'::TEXT, id, title, description, NULL::TEXT, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.ideations
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  -- Documents
  (
    SELECT 'document'::TEXT, id, title, extracted_text, file_url, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.documents
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  -- Assets (prompts, templates, configs)
  (
    SELECT 'asset'::TEXT, id, name, content, file_url, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.project_assets
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  -- Resources
  (
    SELECT 'resource'::TEXT, id, title, content, file_url, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.project_resources
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  ORDER BY similarity DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- ==============================================
-- 5. STORAGE BUCKET CONFIGURATION
-- ==============================================

/*
Create these buckets in Supabase Dashboard:

1. project-documents
   - For: PRDs, SRSDs, architecture docs
   - Public: false
   - Size limit: 50MB per file
   - Allowed types: .md, .pdf, .docx, .txt

2. project-assets
   - For: Templates, prompts, configs, schemas
   - Public: false
   - Size limit: 10MB per file
   - Allowed types: .txt, .json, .yaml, .md

3. test-screenshots
   - For: Playwright screenshots
   - Public: false
   - Size limit: 10MB

4. test-videos
   - For: Playwright recordings
   - Public: false
   - Size limit: 100MB

5. test-traces
   - For: Playwright trace files
   - Public: false
   - Size limit: 50MB

Folder structure:
{user_id}/{project_id}/documents/{category}/{filename}
{user_id}/{project_id}/assets/{type}/{filename}
{user_id}/{project_id}/tests/{test_id}/{artifact}
*/

-- ==============================================
-- 6. TRIGGERS
-- ==============================================

DROP TRIGGER IF EXISTS update_project_secrets_updated_at ON public.project_secrets;
CREATE TRIGGER update_project_secrets_updated_at
  BEFORE UPDATE ON public.project_secrets
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_documents_updated_at ON public.documents;
CREATE TRIGGER update_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_assets_updated_at ON public.project_assets;
CREATE TRIGGER update_assets_updated_at
  BEFORE UPDATE ON public.project_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================
-- NOTES
-- ==============================================

/*
SECRETS MANAGEMENT:
1. Never store secrets in plain text
2. Use Supabase Vault for encryption at rest
3. Access secrets via: SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id = ?
4. Rotate secrets regularly using last_rotated_at tracking

DOCUMENT MIGRATION:
1. Scan .xaheen folder
2. For each file:
   - Upload to Supabase Storage
   - Extract text content
   - Generate embedding (OpenAI)
   - Insert into documents/assets table
3. Delete .xaheen folder (optional, or keep as backup)

VECTOR EMBEDDINGS:
1. Generate embeddings for ALL content (specs, docs, prompts, configs)
2. Use OpenAI text-embedding-ada-002 (1536 dimensions)
3. Update embeddings when content changes
4. Query with semantic_search for AI context retrieval
*/
