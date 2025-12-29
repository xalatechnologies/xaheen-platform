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
