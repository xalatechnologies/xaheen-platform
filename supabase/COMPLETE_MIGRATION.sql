-- ============================================================
-- XAHEEN COMPLETE DATABASE MIGRATION
-- ============================================================
-- This migration creates the complete cloud-native data model
-- Run this in Supabase SQL Editor
-- ============================================================

-- ==============================================
-- 0. DROP EXISTING TABLES (for clean re-creation)
-- ==============================================
-- Drop in reverse dependency order to avoid FK conflicts

-- Junction tables first
DROP TABLE IF EXISTS public.task_ideations CASCADE;

-- Tables with FK to tasks/ideations
DROP TABLE IF EXISTS public.vulnerabilities CASCADE;
DROP TABLE IF EXISTS public.task_retrospectives CASCADE;

-- Tables with FK to projects
DROP TABLE IF EXISTS public.project_assets CASCADE;
DROP TABLE IF EXISTS public.documents CASCADE;
DROP TABLE IF EXISTS public.project_secrets CASCADE;
DROP TABLE IF EXISTS public.test_suites CASCADE;
DROP TABLE IF EXISTS public.test_executions CASCADE;
DROP TABLE IF EXISTS public.project_resources CASCADE;
DROP TABLE IF EXISTS public.roadmap_items CASCADE;
DROP TABLE IF EXISTS public.ideations CASCADE;
DROP TABLE IF EXISTS public.agent_executions CASCADE;
DROP TABLE IF EXISTS public.bmad_artifacts CASCADE;
DROP TABLE IF EXISTS public.tasks CASCADE;
DROP TABLE IF EXISTS public.specs CASCADE;
DROP TABLE IF EXISTS public.user_integrations CASCADE;

-- Base table last
DROP TABLE IF EXISTS public.projects CASCADE;

-- Note: vault.secrets is a Supabase system table - do NOT drop or create it
-- Use it directly via: INSERT INTO vault.secrets (secret) VALUES ('value');

-- ==============================================
-- Migration: Create projects and user_integrations tables
-- Description: Enable Desktop ↔ Web project sync via Supabase

-- ==============================================
-- 1. PROJECTS TABLE
-- ==============================================

CREATE TABLE IF NOT EXISTS public.projects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Project metadata
  name TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('github', 'local')),
  github_repo TEXT,      -- Format: 'owner/repo'
  github_url TEXT,       -- Full GitHub URL
  github_branch TEXT DEFAULT 'main',
  
  -- Status
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ,
  
  -- Desktop-specific (optional, null for web-only projects)
  local_path TEXT,       -- Absolute path on user's machine
  
  -- Constraints
  CONSTRAINT unique_user_github_repo UNIQUE(user_id, github_repo),
  CONSTRAINT github_projects_need_repo CHECK (
    source != 'github' OR (github_repo IS NOT NULL AND github_url IS NOT NULL)
  )
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON public.projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_github_repo ON public.projects(github_repo);

-- Row Level Security (RLS)
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own projects
CREATE POLICY "Users can view own projects"
  ON public.projects
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can insert their own projects
CREATE POLICY "Users can insert own projects"
  ON public.projects
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own projects
CREATE POLICY "Users can update own projects"
  ON public.projects
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own projects
CREATE POLICY "Users can delete own projects"
  ON public.projects
  FOR DELETE
  USING (auth.uid() = user_id);

-- ==============================================
-- 2. USER INTEGRATIONS TABLE
-- ==============================================

CREATE TABLE IF NOT EXISTS public.user_integrations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Integration provider
  provider TEXT NOT NULL CHECK (provider IN ('github', 'notion', 'slack', 'openai', 'anthropic', 'perplexity')),
  
  -- Tokens (encrypted at application level before storage)
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_type TEXT DEFAULT 'Bearer',
  
  -- Metadata
  username TEXT,
  email TEXT,
  scopes TEXT[],
  expires_at TIMESTAMPTZ,
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT unique_user_provider UNIQUE(user_id, provider)
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_user_integrations_user_id ON public.user_integrations(user_id);
CREATE INDEX IF NOT EXISTS idx_user_integrations_provider ON public.user_integrations(provider);

-- Row Level Security (RLS)
ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own integrations
CREATE POLICY "Users can view own integrations"
  ON public.user_integrations
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can insert their own integrations
CREATE POLICY "Users can insert own integrations"
  ON public.user_integrations
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own integrations
CREATE POLICY "Users can update own integrations"
  ON public.user_integrations
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own integrations
CREATE POLICY "Users can delete own integrations"
  ON public.user_integrations
  FOR DELETE
  USING (auth.uid() = user_id);

-- ==============================================
-- 3. UPDATED_AT TRIGGERS
-- ==============================================

-- Function to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for projects table
DROP TRIGGER IF EXISTS update_projects_updated_at ON public.projects;
CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger for user_integrations table
DROP TRIGGER IF EXISTS update_user_integrations_updated_at ON public.user_integrations;
CREATE TRIGGER update_user_integrations_updated_at
  BEFORE UPDATE ON public.user_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================
-- 4. SAMPLE DATA (Optional - for testing)
-- ==============================================

-- Uncomment to insert sample data
-- INSERT INTO public.projects (user_id, name, source, github_repo, github_url, github_branch)
-- VALUES 
--   (auth.uid(), 'Sample GitHub Project', 'github', 'user/repo', 'https://github.com/user/repo', 'main');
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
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
-- Migration: Test Results & Supabase Storage Integration
-- Description: Add test execution tracking with Playwright screenshots/videos stored in Supabase Storage

-- ==============================================
-- 1. TEST EXECUTIONS
-- ==============================================

CREATE TABLE IF NOT EXISTS public.test_executions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  
  -- Test metadata
  test_type TEXT NOT NULL CHECK (test_type IN ('unit', 'integration', 'e2e', 'visual', 'performance')),
  test_name TEXT NOT NULL,
  test_suite TEXT,
  
  -- Status
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'passed', 'failed', 'skipped', 'cancelled')),
  
  -- Results
  duration_ms INTEGER,
  error_message TEXT,
  stack_trace TEXT,
  
  -- Playwright-specific
  browser TEXT, -- 'chromium', 'firefox', 'webkit'
  viewport TEXT, -- '1920x1080'
  
  -- Storage references (Supabase Storage paths)
  screenshot_url TEXT, -- Path to screenshot in storage
  video_url TEXT, -- Path to video recording in storage
  trace_url TEXT, -- Path to Playwright trace file
  
  -- Metadata
  metadata JSONB,
  
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_exec_project_id ON public.test_executions(project_id);
CREATE INDEX IF NOT EXISTS idx_test_exec_task_id ON public.test_executions(task_id);
CREATE INDEX IF NOT EXISTS idx_test_exec_status ON public.test_executions(status);
CREATE INDEX IF NOT EXISTS idx_test_exec_type ON public.test_executions(test_type);

ALTER TABLE public.test_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view test executions for own projects" ON public.test_executions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = test_executions.project_id AND user_id = auth.uid())
  );

CREATE POLICY "Users can insert test executions for own projects" ON public.test_executions
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.projects WHERE id = test_executions.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 2. TEST SUITES (for grouping tests)
-- ==============================================

CREATE TABLE IF NOT EXISTS public.test_suites (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  
  name TEXT NOT NULL,
  description TEXT,
  
  -- Config
  test_type TEXT NOT NULL CHECK (test_type IN ('unit', 'integration', 'e2e', 'visual', 'performance')),
  config JSONB, -- Test runner config (Playwright, Jest, etc.)
  
  -- Stats (updated via trigger or manually)
  total_tests INTEGER DEFAULT 0,
  passed_tests INTEGER DEFAULT 0,
  failed_tests INTEGER DEFAULT 0,
  last_run_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_suites_project_id ON public.test_suites(project_id);

ALTER TABLE public.test_suites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage test suites for own projects" ON public.test_suites
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = test_suites.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 3. STORAGE BUCKETS SETUP
-- ==============================================

-- Create storage buckets (run in Supabase dashboard or via API)
-- Buckets needed:
--   • test-screenshots
--   • test-videos
--   • test-traces
--   • project-artifacts (general files)

-- Storage policies (example for test-screenshots bucket)
-- CREATE POLICY "Users can upload test screenshots" ON storage.objects
--   FOR INSERT WITH CHECK (
--     bucket_id = 'test-screenshots' AND
--     auth.uid()::text = (storage.foldername(name))[1]
--   );
--
-- CREATE POLICY "Users can view own test screenshots" ON storage.objects
--   FOR SELECT USING (
--     bucket_id = 'test-screenshots' AND
--     auth.uid()::text = (storage.foldername(name))[1]
--   );

-- ==============================================
-- 4. REALTIME SUBSCRIPTIONS CONFIG
-- ==============================================

-- Enable realtime for key tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.projects;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.specs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.test_executions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_executions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bmad_artifacts;

-- ==============================================
-- 5. HELPER FUNCTIONS
-- ==============================================

-- Function to update test suite stats
CREATE OR REPLACE FUNCTION public.update_test_suite_stats(p_suite_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE public.test_suites
  SET
    total_tests = (
      SELECT COUNT(*) FROM public.test_executions
      WHERE test_suite = (SELECT name FROM public.test_suites WHERE id = p_suite_id)
        AND project_id = (SELECT project_id FROM public.test_suites WHERE id = p_suite_id)
    ),
    passed_tests = (
      SELECT COUNT(*) FROM public.test_executions
      WHERE test_suite = (SELECT name FROM public.test_suites WHERE id = p_suite_id)
        AND project_id = (SELECT project_id FROM public.test_suites WHERE id = p_suite_id)
        AND status = 'passed'
    ),
    failed_tests = (
      SELECT COUNT(*) FROM public.test_executions
      WHERE test_suite = (SELECT name FROM public.test_suites WHERE id = p_suite_id)
        AND project_id = (SELECT project_id FROM public.test_suites WHERE id = p_suite_id)
        AND status = 'failed'
    ),
    last_run_at = (
      SELECT MAX(completed_at) FROM public.test_executions
      WHERE test_suite = (SELECT name FROM public.test_suites WHERE id = p_suite_id)
        AND project_id = (SELECT project_id FROM public.test_suites WHERE id = p_suite_id)
    ),
    updated_at = NOW()
  WHERE id = p_suite_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update test suite stats on test execution
CREATE OR REPLACE FUNCTION public.trigger_update_test_suite_stats()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.test_suite IS NOT NULL AND NEW.status IN ('passed', 'failed', 'skipped') THEN
    PERFORM public.update_test_suite_stats(
      (SELECT id FROM public.test_suites WHERE name = NEW.test_suite AND project_id = NEW.project_id LIMIT 1)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_suite_stats_on_test ON public.test_executions;
CREATE TRIGGER update_suite_stats_on_test
  AFTER INSERT OR UPDATE ON public.test_executions
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_update_test_suite_stats();

-- ==============================================
-- 6. UPDATED_AT TRIGGERS
-- ==============================================

DROP TRIGGER IF EXISTS update_test_suites_updated_at ON public.test_suites;
CREATE TRIGGER update_test_suites_updated_at
  BEFORE UPDATE ON public.test_suites
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================
-- NOTES FOR SUPABASE STORAGE SETUP
-- ==============================================

/*
1. Create storage buckets in Supabase Dashboard:
   - test-screenshots (public: false, size limit: 10MB)
   - test-videos (public: false, size limit: 100MB)
   - test-traces (public: false, size limit: 50MB)
   - project-artifacts (public: false, size limit: 100MB)

2. Storage folder structure:
   {user_id}/{project_id}/tests/{test_id}/screenshot.png
   {user_id}/{project_id}/tests/{test_id}/video.webm
   {user_id}/{project_id}/tests/{test_id}/trace.zip

3. Upload from backend/MCP:
   const { data, error } = await supabase.storage
     .from('test-screenshots')
     .upload(`${userId}/${projectId}/tests/${testId}/screenshot.png`, file);

4. Get public URL (with signed URL for private buckets):
   const { data } = await supabase.storage
     .from('test-screenshots')
     .createSignedUrl(`${userId}/${projectId}/tests/${testId}/screenshot.png`, 3600);

5. Enable realtime in Supabase Dashboard:
   Database → Replication → Enable for tables
*/
-- Migration: Secrets Management & Document Storage
-- Description: Supabase Vault for secrets encryption, Storage for all documents with vector indexing

-- ==============================================
-- 1. SECRETS MANAGEMENT (with Supabase Vault)
-- ==============================================

-- Note: Supabase Vault encrypts secrets at rest using pgcrypto + pgsodium
-- Vault secrets are NOT directly queryable, only via vault.decrypted_secrets view
-- The vault.secrets table is managed by Supabase - DO NOT create it manually
-- Use: INSERT INTO vault.secrets (secret, description) VALUES ('my-secret', 'API key');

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
-- Migration: Task Learnings & Retrospectives
-- Description: Extend tasks to capture lessons learned, constraints, improvements for organizational learning

-- ==============================================
-- 1. EXTEND TASKS TABLE
-- ==============================================

-- Add learning/retrospective fields to tasks
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS acceptance_criteria TEXT[];
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS lessons_learned TEXT;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS constraints TEXT;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS improvements TEXT;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS next_steps TEXT;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS suggestions TEXT;

-- Add indexes for searchability
CREATE INDEX IF NOT EXISTS idx_tasks_summary_fulltext ON public.tasks USING GIN (to_tsvector('english', summary));
CREATE INDEX IF NOT EXISTS idx_tasks_lessons_fulltext ON public.tasks USING GIN (to_tsvector('english', lessons_learned));

-- ==============================================
-- 2. TASK RETROSPECTIVES (Optional separate table)
-- ==============================================

-- Retrospectives can be added over time as tasks evolve
CREATE TABLE IF NOT EXISTS public.task_retrospectives (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  
  -- What was learned
  summary TEXT NOT NULL,
  lessons_learned TEXT NOT NULL,
  
  -- Challenges faced
  constraints TEXT,
  blockers TEXT,
  
  -- What went well / poorly
  what_worked TEXT,
  what_didnt_work TEXT,
  
  -- Future recommendations
  improvements TEXT,
  next_steps TEXT,
  suggestions TEXT,
  
  -- Context
  retrospective_type TEXT CHECK (retrospective_type IN ('interim', 'completion', 'failure', 'pivot')),
  
  -- Vector embedding for semantic search
  embedding vector(1536),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_task_retro_task_id ON public.task_retrospectives(task_id);
CREATE INDEX IF NOT EXISTS idx_task_retro_embedding ON public.task_retrospectives USING ivfflat (embedding vector_cosine_ops);

ALTER TABLE public.task_retrospectives ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage retrospectives for own project tasks" ON public.task_retrospectives
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.tasks t 
      JOIN public.projects p ON t.project_id = p.id 
      WHERE t.id = task_retrospectives.task_id AND p.user_id = auth.uid()
    )
  );

-- ==============================================
-- 3. TASK LEARNINGS SEARCH
-- ==============================================

-- Function to find similar tasks based on learnings
CREATE OR REPLACE FUNCTION public.find_similar_tasks(
  p_project_id UUID,
  p_query_embedding vector(1536),
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  task_id UUID,
  task_title TEXT,
  lessons_learned TEXT,
  similarity FLOAT
) AS $$
BEGIN
  RETURN QUERY
  -- Search task retrospectives
  SELECT 
    tr.task_id,
    t.title,
    tr.lessons_learned,
    1 - (tr.embedding <=> p_query_embedding) AS similarity
  FROM public.task_retrospectives tr
  JOIN public.tasks t ON tr.task_id = t.id
  WHERE t.project_id = p_project_id AND tr.embedding IS NOT NULL
  ORDER BY tr.embedding <=> p_query_embedding
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- ==============================================
-- 4. TASK TEMPLATE FUNCTION
-- ==============================================

-- Function to get task template based on similar completed tasks
CREATE OR REPLACE FUNCTION public.get_task_template(
  p_project_id UUID,
  p_task_description TEXT
)
RETURNS JSONB AS $$
DECLARE
  result JSONB;
BEGIN
  -- This would be called with an embedding of p_task_description
  -- For now, return structure with guidance
  
  result := jsonb_build_object(
    'title', p_task_description,
    'acceptance_criteria', ARRAY[
      'All code follows project standards',
      'Tests pass',
      'Documentation updated'
    ],
    'template_note', 'Based on similar tasks, consider adding specific acceptance criteria, constraints, and expected learnings'
  );
  
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- ==============================================
-- 5. EXAMPLE TASK COMPLETION WORKFLOW
-- ==============================================

/*
WORKFLOW: Task Completion with Learning Capture

1. Agent starts task:
   UPDATE tasks SET status = 'in_progress', started_at = NOW()
   WHERE id = 'task-id';

2. Agent completes task:
   UPDATE tasks 
   SET 
     status = 'done',
     completed_at = NOW(),
     summary = 'Implemented authentication API with JWT tokens',
     lessons_learned = 'Token refresh logic was complex; used sliding window approach',
     constraints = 'Had to work around CORS issues in dev environment',
     improvements = 'Could refactor token validation into middleware',
     next_steps = 'Add rate limiting to prevent brute force attacks',
     suggestions = 'Consider using OAuth2 for future social login features'
   WHERE id = 'task-id';

3. Create retrospective (optional):
   INSERT INTO task_retrospectives (
     task_id, 
     summary, 
     lessons_learned,
     what_worked,
     what_didnt_work,
     improvements,
     retrospective_type
   ) VALUES (
     'task-id',
     'Authentication implementation completed',
     'JWT tokens require careful expiry management',
     'Sliding window refresh strategy worked well',
     'Initial CORS config was blocking requests',
     'Add comprehensive token validation tests',
     'completion'
   );

4. Future agent queries similar tasks:
   SELECT * FROM find_similar_tasks(
     'project-id',
     embedding('How to implement authentication?'),
     5
   );
   
   -> Returns lessons from this task!
*/

-- ==============================================
-- COMMENTS
-- ==============================================

COMMENT ON COLUMN public.tasks.summary IS 'Brief summary of what was accomplished';
COMMENT ON COLUMN public.tasks.lessons_learned IS 'Key learnings from completing this task';
COMMENT ON COLUMN public.tasks.constraints IS 'Limitations or constraints encountered';
COMMENT ON COLUMN public.tasks.improvements IS 'How this could be done better next time';
COMMENT ON COLUMN public.tasks.next_steps IS 'Recommended follow-up actions';
COMMENT ON COLUMN public.tasks.suggestions IS 'Additional suggestions for related work';
COMMENT ON COLUMN public.tasks.acceptance_criteria IS 'Criteria for task completion';

COMMENT ON TABLE public.task_retrospectives IS 'Detailed retrospectives for tasks, enabling organizational learning';
-- Migration: Task-Ideation Integration & Vulnerability Tracking
-- Description: Link tasks to ideations and track constraints/vulnerabilities discovered during execution

-- ==============================================
-- 1. VULNERABILITIES TABLE
-- ==============================================

CREATE TABLE IF NOT EXISTS public.vulnerabilities (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  
  -- Vulnerability details
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  category TEXT, -- 'security', 'performance', 'scalability', 'ux', 'technical_debt'
  
  -- Status
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'wont_fix', 'accepted_risk')),
  
  -- Fix tracking
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  
  -- Context
  affected_components TEXT[],
  
  -- Vector embedding for semantic search
  embedding vector(1536),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  discovered_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_vulns_project_id ON public.vulnerabilities(project_id);
CREATE INDEX IF NOT EXISTS idx_vulns_task_id ON public.vulnerabilities(task_id);
CREATE INDEX IF NOT EXISTS idx_vulns_severity ON public.vulnerabilities(severity);
CREATE INDEX IF NOT EXISTS idx_vulns_status ON public.vulnerabilities(status);
CREATE INDEX IF NOT EXISTS idx_vulns_embedding ON public.vulnerabilities USING ivfflat (embedding vector_cosine_ops);

ALTER TABLE public.vulnerabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage vulnerabilities for own projects" ON public.vulnerabilities
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.projects WHERE id = vulnerabilities.project_id AND user_id = auth.uid())
  );

-- ==============================================
-- 2. TASK-IDEATION LINKS
-- ==============================================

-- Many-to-many relationship between tasks and ideations
CREATE TABLE IF NOT EXISTS public.task_ideations (
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  ideation_id UUID NOT NULL REFERENCES public.ideations(id) ON DELETE CASCADE,
  
  -- Link metadata
  relationship_type TEXT CHECK (relationship_type IN ('implements', 'inspired_by', 'blocks', 'related')),
  notes TEXT,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  PRIMARY KEY (task_id, ideation_id)
);

CREATE INDEX IF NOT EXISTS idx_task_ideations_task ON public.task_ideations(task_id);
CREATE INDEX IF NOT EXISTS idx_task_ideations_ideation ON public.task_ideations(ideation_id);

ALTER TABLE public.task_ideations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage task-ideation links for own projects" ON public.task_ideations
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.tasks t 
      JOIN public.projects p ON t.project_id = p.id 
      WHERE t.id = task_ideations.task_id AND p.user_id = auth.uid()
    )
  );

-- ==============================================
-- 3. EXTEND TASKS WITH CONSTRAINTS
-- ==============================================

-- Add more detailed constraint tracking
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS constraints_technical TEXT[];
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS constraints_business TEXT[];
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS constraints_resource TEXT[];

-- Add vulnerability tracking
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS vulnerabilities_found INTEGER DEFAULT 0;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS vulnerabilities_resolved INTEGER DEFAULT 0;

-- Add ideation link summary
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS implements_ideation_id UUID REFERENCES public.ideations(id);

COMMENT ON COLUMN public.tasks.constraints_technical IS 'Technical constraints discovered (e.g., API rate limits, browser compatibility)';
COMMENT ON COLUMN public.tasks.constraints_business IS 'Business constraints (e.g., budget, timeline, legal requirements)';
COMMENT ON COLUMN public.tasks.constraints_resource IS 'Resource constraints (e.g., limited compute, storage quotas)';
COMMENT ON COLUMN public.tasks.implements_ideation_id IS 'Primary ideation this task implements';

-- ==============================================
-- 4. HELPER FUNCTIONS
-- ==============================================

-- Update vulnerability counts on task
CREATE OR REPLACE FUNCTION public.update_task_vulnerability_counts(p_task_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE public.tasks
  SET
    vulnerabilities_found = (
      SELECT COUNT(*) FROM public.vulnerabilities WHERE task_id = p_task_id
    ),
    vulnerabilities_resolved = (
      SELECT COUNT(*) FROM public.vulnerabilities WHERE task_id = p_task_id AND status = 'resolved'
    )
  WHERE id = p_task_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update counts when vulnerabilities change
CREATE OR REPLACE FUNCTION public.trigger_update_vuln_counts()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    IF NEW.task_id IS NOT NULL THEN
      PERFORM public.update_task_vulnerability_counts(NEW.task_id);
    END IF;
  END IF;
  
  IF TG_OP = 'DELETE' THEN
    IF OLD.task_id IS NOT NULL THEN
      PERFORM public.update_task_vulnerability_counts(OLD.task_id);
    END IF;
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_vuln_counts ON public.vulnerabilities;
CREATE TRIGGER update_vuln_counts
  AFTER INSERT OR UPDATE OR DELETE ON public.vulnerabilities
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_update_vuln_counts();

-- ==============================================
-- 5. QUERY FUNCTIONS
-- ==============================================

-- Get task with full context (ideations, vulnerabilities, constraints)
CREATE OR REPLACE FUNCTION public.get_task_full_context(p_task_id UUID)
RETURNS JSONB AS $$
DECLARE
  result JSONB;
  task_record RECORD;
  ideations_arr JSONB;
  vulns_arr JSONB;
BEGIN
  -- Get task
  SELECT * INTO task_record FROM public.tasks WHERE id = p_task_id;
  
  -- Get linked ideations
  SELECT jsonb_agg(i.*) INTO ideations_arr
  FROM public.task_ideations ti
  JOIN public.ideations i ON ti.ideation_id = i.id
  WHERE ti.task_id = p_task_id;
  
  -- Get vulnerabilities
  SELECT jsonb_agg(v.*) INTO vulns_arr
  FROM public.vulnerabilities v
  WHERE v.task_id = p_task_id;
  
  -- Build result
  result := jsonb_build_object(
    'task', row_to_json(task_record),
    'linked_ideations', COALESCE(ideations_arr, '[]'::jsonb),
    'vulnerabilities', COALESCE(vulns_arr, '[]'::jsonb)
  );
  
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- ==============================================
-- 6. TRIGGERS
-- ==============================================

DROP TRIGGER IF EXISTS update_vulnerabilities_updated_at ON public.vulnerabilities;
CREATE TRIGGER update_vulnerabilities_updated_at
  BEFORE UPDATE ON public.vulnerabilities
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================
-- EXAMPLE WORKFLOW
-- ==============================================

/*
1. Ideation phase:
   INSERT INTO ideations (project_id, title, description, category)
   VALUES ('proj-id', 'Add rate limiting', '...', 'improvement');

2. Create task from ideation:
   INSERT INTO tasks (project_id, title, implements_ideation_id)
   VALUES ('proj-id', 'Implement rate limiting', 'ideation-id');
   
   INSERT INTO task_ideations (task_id, ideation_id, relationship_type)
   VALUES ('task-id', 'ideation-id', 'implements');

3. Agent discovers constraint during work:
   UPDATE tasks 
   SET constraints_technical = array_append(constraints_technical, 'Redis required for distributed rate limiting')
   WHERE id = 'task-id';

4. Agent discovers vulnerability:
   INSERT INTO vulnerabilities (project_id, task_id, title, description, severity, category)
   VALUES (
     'proj-id',
     'task-id',
     'Rate limit bypass via header manipulation',
     'Client can set X-Forwarded-For header to bypass rate limiting',
     'high',
     'security'
   );
   
   -> Automatically updates task.vulnerabilities_found count

5. Agent completes task with learnings:
   UPDATE tasks 
   SET 
     status = 'done',
     summary = 'Implemented distributed rate limiting with Redis',
     lessons_learned = 'Discovered header manipulation vulnerability, added header validation',
     constraints = 'Requires Redis cluster for high availability',
     improvements = 'Add automated vulnerability scanning in CI/CD'
   WHERE id = 'task-id';
*/
