-- ============================================
-- XAHEEN - Supabase Schema
-- Vector DB for Knowledge Base + Asset Storage
-- ============================================

-- Enable pgvector extension for embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================
-- Projects Table
-- ============================================

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT UNIQUE NOT NULL,  -- ID from XAHEEN app
  name TEXT NOT NULL,
  description TEXT,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_projects_external_id ON projects(external_id);

-- ============================================
-- Knowledge Base Documents
-- ============================================

CREATE TABLE IF NOT EXISTS kb_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  external_id TEXT,  -- ID from local file system
  category TEXT NOT NULL,  -- prd, requirements, data, ui-ux, decisions, tasks, bmad
  title TEXT NOT NULL,
  content TEXT,
  file_path TEXT,  -- Original file path
  file_hash TEXT,  -- Hash for change detection
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  indexed_at TIMESTAMPTZ
);

CREATE INDEX idx_kb_documents_project ON kb_documents(project_id);
CREATE INDEX idx_kb_documents_category ON kb_documents(category);
CREATE INDEX idx_kb_documents_external ON kb_documents(external_id);

-- ============================================
-- Knowledge Base Chunks (with vectors)
-- ============================================

CREATE TABLE IF NOT EXISTS kb_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES kb_documents(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  embedding vector(1536),  -- OpenAI ada-002 dimensions
  position INTEGER NOT NULL,  -- Order within document
  section TEXT,  -- Section header if applicable
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_kb_chunks_document ON kb_chunks(document_id);
CREATE INDEX idx_kb_chunks_project ON kb_chunks(project_id);

-- Create HNSW index for fast similarity search
CREATE INDEX idx_kb_chunks_embedding ON kb_chunks 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- Assets (Images, Sketches, Diagrams)
-- ============================================

CREATE TABLE IF NOT EXISTS kb_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  document_id UUID REFERENCES kb_documents(id) ON DELETE SET NULL,
  type TEXT NOT NULL,  -- image, sketch, wireframe, mockup, diagram, screenshot, export
  name TEXT NOT NULL,
  description TEXT,
  bucket TEXT NOT NULL,
  path TEXT NOT NULL,
  url TEXT,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER,
  width INTEGER,
  height INTEGER,
  category TEXT,  -- ui-ux, architecture, erd, etc.
  tags TEXT[],
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_kb_assets_project ON kb_assets(project_id);
CREATE INDEX idx_kb_assets_document ON kb_assets(document_id);
CREATE INDEX idx_kb_assets_type ON kb_assets(type);
CREATE INDEX idx_kb_assets_category ON kb_assets(category);

-- ============================================
-- BMAD Artifacts
-- ============================================

CREATE TABLE IF NOT EXISTS bmad_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  external_id TEXT,  -- ID from local storage
  type TEXT NOT NULL,  -- prd, architecture, tech_spec, security, testing, devops, ux_spec
  title TEXT NOT NULL,
  content TEXT,
  summary TEXT,
  generated_by TEXT,  -- pm, architect, developer, etc.
  phase TEXT,  -- analysis, planning, solutioning, implementation
  status TEXT DEFAULT 'draft',  -- draft, review, approved, archived
  version INTEGER DEFAULT 1,
  linked_tasks TEXT[],
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  approved_by TEXT
);

CREATE INDEX idx_bmad_artifacts_project ON bmad_artifacts(project_id);
CREATE INDEX idx_bmad_artifacts_type ON bmad_artifacts(type);
CREATE INDEX idx_bmad_artifacts_status ON bmad_artifacts(status);

-- ============================================
-- Semantic Search Function
-- ============================================

CREATE OR REPLACE FUNCTION search_kb_chunks(
  query_embedding vector(1536),
  match_project_id UUID,
  match_categories TEXT[] DEFAULT NULL,
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  content TEXT,
  section TEXT,
  category TEXT,
  document_title TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.document_id,
    c.content,
    c.section,
    d.category,
    d.title as document_title,
    1 - (c.embedding <=> query_embedding) as similarity
  FROM kb_chunks c
  JOIN kb_documents d ON c.document_id = d.id
  WHERE c.project_id = match_project_id
    AND (match_categories IS NULL OR d.category = ANY(match_categories))
    AND 1 - (c.embedding <=> query_embedding) > match_threshold
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- ============================================
-- Updated At Trigger
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_kb_documents_updated_at
  BEFORE UPDATE ON kb_documents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_kb_assets_updated_at
  BEFORE UPDATE ON kb_assets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_bmad_artifacts_updated_at
  BEFORE UPDATE ON bmad_artifacts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================
-- Row Level Security (RLS)
-- ============================================

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE bmad_artifacts ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only access their own projects
-- (Assumes authenticated user ID matches project owner)
-- Adjust based on your auth setup

CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  USING (true);  -- Adjust for auth

CREATE POLICY "Users can insert own projects"
  ON projects FOR INSERT
  WITH CHECK (true);  -- Adjust for auth

CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  USING (true);  -- Adjust for auth

-- Similar policies for other tables (linked via project_id)
CREATE POLICY "Users can access project documents"
  ON kb_documents FOR ALL
  USING (true);

CREATE POLICY "Users can access project chunks"
  ON kb_chunks FOR ALL
  USING (true);

CREATE POLICY "Users can access project assets"
  ON kb_assets FOR ALL
  USING (true);

CREATE POLICY "Users can access project artifacts"
  ON bmad_artifacts FOR ALL
  USING (true);

-- ============================================
-- Skills Storage (Anthropic, Tools, Capabilities)
-- ============================================

CREATE TABLE IF NOT EXISTS skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  type TEXT NOT NULL,  -- anthropic, tool, mcp, custom
  name TEXT NOT NULL,
  description TEXT,
  content TEXT NOT NULL,
  embedding vector(1536),
  category TEXT,  -- coding, research, analysis, generation, etc.
  domain TEXT[],  -- frontend, backend, database, devops, testing, etc.
  languages TEXT[],  -- typescript, python, sql, etc.
  frameworks TEXT[],  -- react, nextjs, nestjs, django, etc.
  source TEXT,  -- where this skill came from
  version TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_skills_project ON skills(project_id);
CREATE INDEX idx_skills_type ON skills(type);
CREATE INDEX idx_skills_category ON skills(category);

-- HNSW index for skills vector search
CREATE INDEX idx_skills_embedding ON skills 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- LSP Data Storage (Language Server Protocol)
-- ============================================

CREATE TABLE IF NOT EXISTS lsp_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  type TEXT NOT NULL,  -- symbol, definition, reference, diagnostic, completion
  language TEXT NOT NULL,  -- typescript, python, etc.
  file_path TEXT,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536),
  location JSONB,  -- line, column, range
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_lsp_project ON lsp_data(project_id);
CREATE INDEX idx_lsp_type ON lsp_data(type);
CREATE INDEX idx_lsp_language ON lsp_data(language);
CREATE INDEX idx_lsp_file ON lsp_data(file_path);

-- HNSW index for LSP vector search
CREATE INDEX idx_lsp_embedding ON lsp_data 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- Unified Search Function (KB + Skills + LSP)
-- ============================================

CREATE OR REPLACE FUNCTION search_all_resources(
  query_embedding vector(1536),
  match_project_id UUID,
  resource_types TEXT[] DEFAULT ARRAY['kb', 'skills', 'lsp'],
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 20
)
RETURNS TABLE (
  id UUID,
  resource_type TEXT,
  content TEXT,
  name TEXT,
  category TEXT,
  similarity FLOAT,
  metadata JSONB
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  
  -- KB Chunks
  SELECT
    c.id,
    'kb'::TEXT as resource_type,
    c.content,
    d.title as name,
    d.category,
    1 - (c.embedding <=> query_embedding) as similarity,
    c.metadata
  FROM kb_chunks c
  JOIN kb_documents d ON c.document_id = d.id
  WHERE c.project_id = match_project_id
    AND 'kb' = ANY(resource_types)
    AND c.embedding IS NOT NULL
    AND 1 - (c.embedding <=> query_embedding) > match_threshold
  
  UNION ALL
  
  -- Skills
  SELECT
    s.id,
    'skills'::TEXT as resource_type,
    s.content,
    s.name,
    s.category,
    1 - (s.embedding <=> query_embedding) as similarity,
    s.metadata
  FROM skills s
  WHERE s.project_id = match_project_id
    AND 'skills' = ANY(resource_types)
    AND s.embedding IS NOT NULL
    AND 1 - (s.embedding <=> query_embedding) > match_threshold
  
  UNION ALL
  
  -- LSP Data
  SELECT
    l.id,
    'lsp'::TEXT as resource_type,
    l.content,
    l.name,
    l.type as category,
    1 - (l.embedding <=> query_embedding) as similarity,
    l.metadata
  FROM lsp_data l
  WHERE l.project_id = match_project_id
    AND 'lsp' = ANY(resource_types)
    AND l.embedding IS NOT NULL
    AND 1 - (l.embedding <=> query_embedding) > match_threshold
  
  ORDER BY similarity DESC
  LIMIT match_count;
END;
$$;

-- ============================================
-- Ideation Items (AI-generated + Agent-discovered)
-- ============================================

CREATE TABLE IF NOT EXISTS ideation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  external_id TEXT,  -- ID from local storage
  type TEXT NOT NULL,  -- code_improvements, security_hardening, performance_optimizations, etc.
  source TEXT NOT NULL DEFAULT 'ai_generated',  -- ai_generated, agent_discovery, task_retrospective, manual
  title TEXT NOT NULL,
  description TEXT,
  rationale TEXT,
  category TEXT,  -- security, performance, ux, code_quality, dependencies, etc.
  severity TEXT,  -- critical, high, medium, low
  status TEXT DEFAULT 'draft',  -- draft, selected, in_progress, fixed, dismissed, archived
  affected_files TEXT[],
  recommendation TEXT,
  estimated_effort TEXT,  -- trivial, small, medium, large, complex

  -- Agent tracking
  discovered_in_task TEXT,  -- Task ID where this was discovered
  discovered_by_agent TEXT,  -- coder, qa_reviewer, qa_fixer
  fixed_by JSONB,  -- { task_id, task_name, agent_type, commit, fixed_at, notes }

  -- Embeddings for semantic search
  embedding vector(1536),

  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ideation_project ON ideation_items(project_id);
CREATE INDEX idx_ideation_type ON ideation_items(type);
CREATE INDEX idx_ideation_source ON ideation_items(source);
CREATE INDEX idx_ideation_status ON ideation_items(status);
CREATE INDEX idx_ideation_severity ON ideation_items(severity);

-- HNSW index for ideation vector search
CREATE INDEX idx_ideation_embedding ON ideation_items
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Ideation search function
CREATE OR REPLACE FUNCTION search_ideation_items(
  query_embedding vector(1536),
  match_project_id UUID,
  match_types TEXT[] DEFAULT NULL,
  match_sources TEXT[] DEFAULT NULL,
  match_statuses TEXT[] DEFAULT NULL,
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 20
)
RETURNS TABLE (
  id UUID,
  external_id TEXT,
  type TEXT,
  source TEXT,
  title TEXT,
  description TEXT,
  status TEXT,
  severity TEXT,
  fixed_by JSONB,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    i.id,
    i.external_id,
    i.type,
    i.source,
    i.title,
    i.description,
    i.status,
    i.severity,
    i.fixed_by,
    1 - (i.embedding <=> query_embedding) as similarity
  FROM ideation_items i
  WHERE i.project_id = match_project_id
    AND (match_types IS NULL OR i.type = ANY(match_types))
    AND (match_sources IS NULL OR i.source = ANY(match_sources))
    AND (match_statuses IS NULL OR i.status = ANY(match_statuses))
    AND i.embedding IS NOT NULL
    AND 1 - (i.embedding <=> query_embedding) > match_threshold
  ORDER BY i.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

CREATE TRIGGER tr_ideation_updated_at
  BEFORE UPDATE ON ideation_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE POLICY "Users can access project ideation"
  ON ideation_items FOR ALL
  USING (true);

ALTER TABLE ideation_items ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Task Retrospectives (Post-build analysis)
-- ============================================

CREATE TABLE IF NOT EXISTS task_retrospectives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  task_name TEXT,

  -- Summary
  duration TEXT,
  qa_iterations INTEGER,
  files_modified INTEGER,

  -- Sections (stored as JSONB for flexibility)
  what_was_done JSONB,  -- Array of accomplishments
  design_decisions JSONB,  -- Array of { decision, rationale }
  infrastructure_decisions JSONB,
  critical_decisions JSONB,
  standards_followed JSONB,
  rules_broken JSONB,  -- Array of { rule, reason }
  constraints_encountered JSONB,
  issues_encountered JSONB,
  what_could_be_better JSONB,
  acceptance_criteria JSONB,  -- Array of { criterion, status, evidence }
  vulnerabilities_fixed JSONB,
  future_suggestions JSONB,
  next_steps JSONB,
  codebase_insights JSONB,

  -- Embedding for semantic search across retrospectives
  embedding vector(1536),

  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_retrospective_project ON task_retrospectives(project_id);
CREATE INDEX idx_retrospective_task ON task_retrospectives(task_id);

-- HNSW index for retrospective search
CREATE INDEX idx_retrospective_embedding ON task_retrospectives
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE TRIGGER tr_retrospective_updated_at
  BEFORE UPDATE ON task_retrospectives
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE POLICY "Users can access project retrospectives"
  ON task_retrospectives FOR ALL
  USING (true);

ALTER TABLE task_retrospectives ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Storage Buckets (run via Supabase Dashboard or API)
-- ============================================

-- Note: Storage buckets are created via Supabase Dashboard or API
-- These are the recommended bucket configurations:

-- Bucket: project-images
-- - Public: false (use signed URLs)
-- - File size limit: 10MB
-- - Allowed MIME types: image/jpeg, image/png, image/gif, image/webp, image/svg+xml

-- Bucket: project-sketches
-- - Public: false
-- - File size limit: 20MB
-- - Allowed MIME types: image/*, application/pdf

-- Bucket: project-exports
-- - Public: false
-- - File size limit: 50MB
-- - Allowed MIME types: application/pdf, application/json, text/markdown
