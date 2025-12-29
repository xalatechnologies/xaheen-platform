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
