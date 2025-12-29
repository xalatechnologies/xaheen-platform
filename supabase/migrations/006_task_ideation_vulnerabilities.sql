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
