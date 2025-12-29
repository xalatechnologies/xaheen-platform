-- ============================================
-- Migration: Retrospectives and Task Insights
-- Description: Add tables for task retrospectives, 
--              task insights, and enhanced ideation items
-- Version: 005
-- ============================================

-- ============================================
-- Task Retrospectives Table
-- Stores comprehensive post-task retrospectives
-- ============================================

CREATE TABLE IF NOT EXISTS task_retrospectives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,                    -- Spec directory name (e.g., "001-add-auth")
  task_name TEXT NOT NULL,
  
  -- Summary metrics
  duration_minutes INTEGER DEFAULT 0,
  qa_iterations INTEGER DEFAULT 0,
  files_modified INTEGER DEFAULT 0,
  lines_added INTEGER DEFAULT 0,
  lines_removed INTEGER DEFAULT 0,
  subtasks_completed INTEGER DEFAULT 0,
  subtasks_total INTEGER DEFAULT 0,
  
  -- Full retrospective content (markdown)
  content TEXT NOT NULL,
  
  -- Structured sections (JSONB for flexibility)
  sections JSONB DEFAULT '{}',
  
  -- Key extracts for quick access and filtering
  decisions JSONB DEFAULT '[]',             -- Array of key decisions
  issues_encountered JSONB DEFAULT '[]',    -- Array of issues
  improvements JSONB DEFAULT '[]',          -- Array of improvement suggestions
  acceptance_criteria JSONB DEFAULT '[]',   -- AC status array
  codebase_insights JSONB DEFAULT '[]',     -- Industry standard insights
  
  -- Metadata
  model_used TEXT,
  spec_directory TEXT,
  
  -- Timestamps
  generated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for retrospectives
CREATE INDEX IF NOT EXISTS idx_retrospectives_project ON task_retrospectives(project_id);
CREATE INDEX IF NOT EXISTS idx_retrospectives_task ON task_retrospectives(task_id);
CREATE INDEX IF NOT EXISTS idx_retrospectives_generated ON task_retrospectives(generated_at);

-- ============================================
-- Task Insights Table
-- Extracted learnings from retrospectives for agent memory
-- ============================================

CREATE TABLE IF NOT EXISTS task_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  retrospective_id UUID REFERENCES task_retrospectives(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  
  -- Insight categorization
  type TEXT NOT NULL,                       -- decision, pattern, issue, improvement, security, performance
  category TEXT NOT NULL,                   -- architecture, security, performance, ux, standards, infrastructure
  severity TEXT DEFAULT 'info',             -- critical, high, medium, low, info
  
  -- Insight content
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  rationale TEXT,                           -- Why this decision/pattern was used
  affected_files TEXT[],                    -- Files involved
  code_references JSONB DEFAULT '[]',       -- Line references, snippets
  
  -- For agent memory (vector embeddings)
  embedding vector(1536),                   -- For semantic search
  tags TEXT[],
  
  -- Tracking
  status TEXT DEFAULT 'active',             -- active, resolved, deprecated
  resolved_in_task TEXT,                    -- Task ID that resolved this
  resolved_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for insights
CREATE INDEX IF NOT EXISTS idx_insights_project ON task_insights(project_id);
CREATE INDEX IF NOT EXISTS idx_insights_retrospective ON task_insights(retrospective_id);
CREATE INDEX IF NOT EXISTS idx_insights_type ON task_insights(type);
CREATE INDEX IF NOT EXISTS idx_insights_category ON task_insights(category);
CREATE INDEX IF NOT EXISTS idx_insights_status ON task_insights(status);

-- Vector index for semantic search
CREATE INDEX IF NOT EXISTS idx_insights_embedding ON task_insights 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- Ideation Items Table (Enhanced)
-- Real-time monitoring and agent integration
-- ============================================

CREATE TABLE IF NOT EXISTS ideation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  
  -- Source tracking
  source_type TEXT NOT NULL,                -- manual, task_discovery, context7, security_scan, dependency_watch
  source_task_id TEXT,                      -- Task that discovered this (if task_discovery)
  source_data JSONB DEFAULT '{}',           -- Source-specific metadata
  
  -- Ideation content
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,                   -- security, performance, ux, dependencies, architecture, standards
  severity TEXT DEFAULT 'medium',           -- critical, high, medium, low
  
  -- Affected areas
  affected_files TEXT[],
  affected_components TEXT[],
  
  -- Recommendations
  recommendation TEXT,
  estimated_effort TEXT,                    -- trivial, small, medium, large, epic
  priority_score FLOAT DEFAULT 0.5,         -- 0-1 score for ranking
  
  -- Status tracking
  status TEXT DEFAULT 'draft',              -- draft, selected, in_progress, fixed, dismissed
  fixed_by JSONB,                           -- {task_id, commit, notes, fixed_at, agent_type}
  
  -- For agent memory (vector embeddings)
  embedding vector(1536),
  tags TEXT[],
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for ideation
CREATE INDEX IF NOT EXISTS idx_ideation_project ON ideation_items(project_id);
CREATE INDEX IF NOT EXISTS idx_ideation_category ON ideation_items(category);
CREATE INDEX IF NOT EXISTS idx_ideation_status ON ideation_items(status);
CREATE INDEX IF NOT EXISTS idx_ideation_source ON ideation_items(source_type);
CREATE INDEX IF NOT EXISTS idx_ideation_severity ON ideation_items(severity);

-- Vector index for semantic search
CREATE INDEX IF NOT EXISTS idx_ideation_embedding ON ideation_items 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- Semantic Search Functions
-- ============================================

-- Search task insights by semantic similarity
CREATE OR REPLACE FUNCTION search_task_insights(
  query_embedding vector(1536),
  match_project_id UUID,
  match_types TEXT[] DEFAULT NULL,
  match_categories TEXT[] DEFAULT NULL,
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  task_id TEXT,
  type TEXT,
  category TEXT,
  title TEXT,
  description TEXT,
  rationale TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ti.id,
    ti.task_id,
    ti.type,
    ti.category,
    ti.title,
    ti.description,
    ti.rationale,
    1 - (ti.embedding <=> query_embedding) as similarity
  FROM task_insights ti
  WHERE ti.project_id = match_project_id
    AND ti.status = 'active'
    AND (match_types IS NULL OR ti.type = ANY(match_types))
    AND (match_categories IS NULL OR ti.category = ANY(match_categories))
    AND ti.embedding IS NOT NULL
    AND 1 - (ti.embedding <=> query_embedding) > match_threshold
  ORDER BY ti.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Search ideation items by semantic similarity
CREATE OR REPLACE FUNCTION search_ideation_items(
  query_embedding vector(1536),
  match_project_id UUID,
  match_categories TEXT[] DEFAULT NULL,
  include_fixed BOOLEAN DEFAULT FALSE,
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  source_type TEXT,
  title TEXT,
  description TEXT,
  category TEXT,
  severity TEXT,
  status TEXT,
  recommendation TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ii.id,
    ii.source_type,
    ii.title,
    ii.description,
    ii.category,
    ii.severity,
    ii.status,
    ii.recommendation,
    1 - (ii.embedding <=> query_embedding) as similarity
  FROM ideation_items ii
  WHERE ii.project_id = match_project_id
    AND (include_fixed OR ii.status NOT IN ('fixed', 'dismissed'))
    AND (match_categories IS NULL OR ii.category = ANY(match_categories))
    AND ii.embedding IS NOT NULL
    AND 1 - (ii.embedding <=> query_embedding) > match_threshold
  ORDER BY ii.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Get relevant insights for a task context
CREATE OR REPLACE FUNCTION get_relevant_insights_for_task(
  match_project_id UUID,
  task_files TEXT[],
  task_categories TEXT[] DEFAULT NULL,
  max_count INT DEFAULT 20
)
RETURNS TABLE (
  id UUID,
  task_id TEXT,
  type TEXT,
  category TEXT,
  title TEXT,
  description TEXT,
  rationale TEXT,
  affected_files TEXT[]
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ti.id,
    ti.task_id,
    ti.type,
    ti.category,
    ti.title,
    ti.description,
    ti.rationale,
    ti.affected_files
  FROM task_insights ti
  WHERE ti.project_id = match_project_id
    AND ti.status = 'active'
    AND (
      -- Match by affected files
      (task_files IS NOT NULL AND ti.affected_files && task_files)
      OR
      -- Match by category
      (task_categories IS NOT NULL AND ti.category = ANY(task_categories))
    )
  ORDER BY ti.created_at DESC
  LIMIT max_count;
END;
$$;

-- ============================================
-- Triggers for updated_at
-- ============================================

CREATE TRIGGER tr_retrospectives_updated_at
  BEFORE UPDATE ON task_retrospectives
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_ideation_updated_at
  BEFORE UPDATE ON ideation_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================
-- Row Level Security (RLS)
-- ============================================

ALTER TABLE task_retrospectives ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE ideation_items ENABLE ROW LEVEL SECURITY;

-- Public access for now (same as other tables)
CREATE POLICY "Allow public access to retrospectives"
  ON task_retrospectives FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public access to insights"
  ON task_insights FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public access to ideation"
  ON ideation_items FOR ALL
  USING (true)
  WITH CHECK (true);

-- ============================================
-- Comments
-- ============================================

COMMENT ON TABLE task_retrospectives IS 'Stores comprehensive task retrospectives generated after QA approval';
COMMENT ON TABLE task_insights IS 'Extracted learnings from retrospectives for agent memory and semantic search';
COMMENT ON TABLE ideation_items IS 'Real-time improvement tracking with agent integration for continuous monitoring';

COMMENT ON FUNCTION search_task_insights IS 'Semantic search for task insights using vector embeddings';
COMMENT ON FUNCTION search_ideation_items IS 'Semantic search for ideation items using vector embeddings';
COMMENT ON FUNCTION get_relevant_insights_for_task IS 'Get insights relevant to a task by file paths or categories';
