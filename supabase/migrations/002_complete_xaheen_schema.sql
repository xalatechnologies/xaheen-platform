-- Migration: Complete XAHEEN Data Model (Cloud-Native)
-- Description: Move .xaheen folder contents to Supabase for Web support and realtime sync
-- Includes: Projects, BMAD, Specs, Tasks, Agent Execution, Ideations, Roadmaps, Vector Search

-- ==============================================
-- 0. ENABLE EXTENSIONS
-- ==============================================

-- Enable pgvector for semantic search
CREATE EXTENSION IF NOT EXISTS vector;

-- Enable uuid generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================
-- 1. PROJECTS (from previous migration)
-- ==============================================

CREATE TABLE IF NOT EXISTS public.projects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  name TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('github', 'local')),
  github_repo TEXT,
  github_url TEXT,
  github_branch TEXT DEFAULT 'main',
  
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ,
  
  local_path TEXT,
  
  CONSTRAINT unique_user_github_repo UNIQUE(user_id, github_repo)
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON public.projects(status);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own projects" ON public.projects
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ==============================================
-- 2. USER INTEGRATIONS (from previous migration)
-- ==============================================

CREATE TABLE IF NOT EXISTS public.user_integrations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  provider TEXT NOT NULL CHECK (provider IN ('github', 'notion', 'slack', 'openai', 'anthropic', 'perplexity')),
  
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_type TEXT DEFAULT 'Bearer',
  
  username TEXT,
  email TEXT,
  scopes TEXT[],
  expires_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT unique_user_provider UNIQUE(user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_integrations_user_id ON public.user_integrations(user_id);

ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own integrations" ON public.user_integrations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ==============================================
-- 3. SPECS / PRDs
-- ==============================================

CREATE TABLE IF NOT EXISTS public.specs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  title TEXT NOT NULL,
  description TEXT,
  content TEXT NOT NULL, -- Full spec content (markdown)
  
  -- Spec metadata
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'approved', 'rejected', 'implemented')),
  version INTEGER NOT NULL DEFAULT 1,
  spec_type TEXT DEFAULT 'prd', -- 'prd', 'technical', 'design'
  
  -- Complexity estimation
  complexity TEXT CHECK (complexity IN ('simple', 'standard', 'complex')),
  estimated_hours INTEGER,
  
  -- Vector embedding for semantic search
  embedding vector(1536),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW,
  created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_specs_project_id ON public.specs(project_id);
CREATE INDEX IF NOT EXISTS idx_specs_status ON public.specs(status);
CREATE INDEX IF NOT EXISTS idx_specs_embedding ON public.specs USING ivfflat (embedding vector_cosine_ops);

ALTER TABLE public.specs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage specs for own projects" ON public.specs
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = specs.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 4. TASKS
-- ==============================================

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  spec_id UUID REFERENCES public.specs(id) ON DELETE SET NULL,
  
  title TEXT NOT NULL,
  description TEXT,
  
  -- Task status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done', 'blocked', 'cancelled')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  
  -- Agent assignment
  assigned_agent TEXT, -- 'coder', 'reviewer', 'qa', 'architect'
  agent_status TEXT, -- Agent-specific status
  
  -- Dependencies
  depends_on UUID[], -- Array of task IDs
  blocks UUID[], -- Array of task IDs this blocks
  
  -- Timing
  estimated_hours INTEGER,
  actual_hours INTEGER,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  
  -- Metadata
  tags TEXT[],
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON public.tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_spec_id ON public.tasks(spec_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_agent ON public.tasks(assigned_agent);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage tasks for own projects" ON public.tasks
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = tasks.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 5. BMAD ARTIFACTS
-- ==============================================

CREATE TABLE IF NOT EXISTS public.bmad_artifacts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  -- BMAD stage: Build, Measure, Analyze, Decide
  stage TEXT NOT NULL CHECK (stage IN ('build', 'measure', 'analyze', 'decide')),
  
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  artifact_type TEXT NOT NULL, -- 'assumption', 'hypothesis', 'metric', 'insight', 'decision', 'learning'
  
  -- Track
  bmad_track TEXT CHECK (bmad_track IN ('quick', 'bmad', 'enterprise')),
  
  -- Status
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'archived', 'validated', 'invalidated')),
  
  -- Vector embedding
  embedding vector(1536),
  
  -- Metadata
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bmad_project_id ON public.bmad_artifacts(project_id);
CREATE INDEX IF NOT EXISTS idx_bmad_stage ON public.bmad_artifacts(stage);
CREATE INDEX IF NOT EXISTS idx_bmad_type ON public.bmad_artifacts(artifact_type);
CREATE INDEX IF NOT EXISTS idx_bmad_embedding ON public.bmad_artifacts USING ivfflat (embedding vector_cosine_ops);

ALTER TABLE public.bmad_artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage BMAD for own projects" ON public.bmad_artifacts
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = bmad_artifacts.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 6. AGENT EXECUTION LOGS
-- ==============================================

CREATE TABLE IF NOT EXISTS public.agent_executions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  
  agent_type TEXT NOT NULL, -- 'coder', 'reviewer', 'qa', 'architect', 'bmad_guide'
  
  -- Execution details
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'cancelled')),
  
  input TEXT, -- What was sent to the agent
  output TEXT, -- What the agent returned
  
  error_message TEXT,
  
  -- Timing
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  duration_ms INTEGER,
  
  -- Usage tracking
  tokens_used INTEGER,
  cost_usd NUMERIC(10, 4),
  
  -- Metadata
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_exec_project_id ON public.agent_executions(project_id);
CREATE INDEX IF NOT EXISTS idx_agent_exec_task_id ON public.agent_executions(task_id);
CREATE INDEX IF NOT EXISTS idx_agent_exec_status ON public.agent_executions(status);
CREATE INDEX IF NOT EXISTS idx_agent_exec_started_at ON public.agent_executions(started_at);

ALTER TABLE public.agent_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view executions for own projects" ON public.agent_executions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = agent_executions.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 7. IDEATIONS
-- ==============================================

CREATE TABLE IF NOT EXISTS public.ideations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  
  -- Ideation type
  category TEXT, -- 'feature', 'improvement', 'bug_fix', 'optimization', 'experiment'
  
  -- Status
  status TEXT DEFAULT 'proposed' CHECK (status IN ('proposed', 'discussing', 'approved', 'rejected', 'implemented')),
  
  -- Voting/feedback
  upvotes INTEGER DEFAULT 0,
  downvotes INTEGER DEFAULT 0,
  
  -- Vector embedding
  embedding vector(1536),
  
  -- Metadata
  tags TEXT[],
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_ideations_project_id ON public.ideations(project_id);
CREATE INDEX IF NOT EXISTS idx_ideations_status ON public.ideations(status);
CREATE INDEX IF NOT EXISTS idx_ideations_embedding ON public.ideations USING ivfflat (embedding vector_cosine_ops);

ALTER TABLE public.ideations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage ideations for own projects" ON public.ideations
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = ideations.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 8. ROADMAPS
-- ==============================================

CREATE TABLE IF NOT EXISTS public.roadmap_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  title TEXT NOT NULL,
  description TEXT,
  
  -- Roadmap metadata
  item_type TEXT DEFAULT 'milestone' CHECK (item_type IN ('milestone', 'feature', 'epic', 'phase')),
  
  -- Status
  status TEXT DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),
  progress_percentage INTEGER DEFAULT 0 CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
  
  -- Timeline
  start_date DATE,
  target_date DATE,
  completed_date DATE,
  
  -- Dependencies
  depends_on UUID[], -- Array of roadmap item IDs
  
  -- Links
  related_spec_ids UUID[],
  related_task_ids UUID[],
  
  -- Metadata
  tags TEXT[],
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_roadmap_project_id ON public.roadmap_items(project_id);
CREATE INDEX IF NOT EXISTS idx_roadmap_status ON public.roadmap_items(status);
CREATE INDEX IF NOT EXISTS idx_roadmap_dates ON public.roadmap_items(start_date, target_date);

ALTER TABLE public.roadmap_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage roadmap for own projects" ON public.roadmap_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = roadmap_items.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 9. PROJECT RESOURCES (Generic catch-all)
-- ==============================================

CREATE TABLE IF NOT EXISTS public.project_resources (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  resource_type TEXT NOT NULL, -- 'document', 'image', 'config', 'log', 'artifact'
  
  title TEXT NOT NULL,
  content TEXT,
  file_url TEXT, -- For binary files stored in Supabase Storage
  
  -- Vector embedding
  embedding vector(1536),
  
  -- Metadata
  tags TEXT[],
  metadata JSONB,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resources_project_id ON public.project_resources(project_id);
CREATE INDEX IF NOT EXISTS idx_resources_type ON public.project_resources(resource_type);
CREATE INDEX IF NOT EXISTS idx_resources_embedding ON public.project_resources USING ivfflat (embedding vector_cosine_ops);

ALTER TABLE public.project_resources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage resources for own projects" ON public.project_resources
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = project_resources.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 10. UPDATED_AT TRIGGERS
-- ==============================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all relevant tables
DROP TRIGGER IF EXISTS update_projects_updated_at ON public.projects;
CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_integrations_updated_at ON public.user_integrations;
CREATE TRIGGER update_user_integrations_updated_at
  BEFORE UPDATE ON public.user_integrations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_specs_updated_at ON public.specs;
CREATE TRIGGER update_specs_updated_at
  BEFORE UPDATE ON public.specs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_tasks_updated_at ON public.tasks;
CREATE TRIGGER update_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_bmad_updated_at ON public.bmad_artifacts;
CREATE TRIGGER update_bmad_updated_at
  BEFORE UPDATE ON public.bmad_artifacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_ideations_updated_at ON public.ideations;
CREATE TRIGGER update_ideations_updated_at
  BEFORE UPDATE ON public.ideations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_roadmap_updated_at ON public.roadmap_items;
CREATE TRIGGER update_roadmap_updated_at
  BEFORE UPDATE ON public.roadmap_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_resources_updated_at ON public.project_resources;
CREATE TRIGGER update_resources_updated_at
  BEFORE UPDATE ON public.project_resources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================
-- 11. SEMANTIC SEARCH FUNCTION
-- ==============================================

-- Function to search across all project data using vector similarity
CREATE OR REPLACE FUNCTION public.search_project_content(
  p_project_id UUID,
  p_query_embedding vector(1536),
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  source_type TEXT,
  source_id UUID,
  title TEXT,
  content TEXT,
  similarity FLOAT
) AS $$
BEGIN
  RETURN QUERY
  (
    SELECT 'spec'::TEXT, id, title, content, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.specs
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  (
    SELECT 'bmad'::TEXT, id, title, content, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.bmad_artifacts
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  (
    SELECT 'ideation'::TEXT, id, title, description, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.ideations
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  UNION ALL
  (
    SELECT 'resource'::TEXT, id, title, content, 1 - (embedding <=> p_query_embedding) AS similarity
    FROM public.project_resources
    WHERE project_id = p_project_id AND embedding IS NOT NULL
    ORDER BY embedding <=> p_query_embedding
    LIMIT p_limit
  )
  ORDER BY similarity DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;
