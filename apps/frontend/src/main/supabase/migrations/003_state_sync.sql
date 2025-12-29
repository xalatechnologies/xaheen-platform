-- ============================================
-- State Sync Tables for Project/Task Backup
-- ============================================

-- Project States (mirrors local projects.json)
CREATE TABLE IF NOT EXISTS project_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT UNIQUE NOT NULL,  -- ID from local app
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  auto_build_path TEXT,
  settings JSONB DEFAULT '{}',
  user_id TEXT,  -- For multi-user support
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_project_states_external ON project_states(external_id);
CREATE INDEX idx_project_states_user ON project_states(user_id);

-- Task States (mirrors local task data)
CREATE TABLE IF NOT EXISTS task_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT UNIQUE NOT NULL,  -- ID from local app
  project_id TEXT NOT NULL,  -- Links to project external_id
  spec_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'backlog',
  review_reason TEXT,
  metadata JSONB DEFAULT '{}',
  execution_progress JSONB DEFAULT '{}',
  user_id TEXT,  -- For multi-user support
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_task_states_external ON task_states(external_id);
CREATE INDEX idx_task_states_project ON task_states(project_id);
CREATE INDEX idx_task_states_status ON task_states(status);
CREATE INDEX idx_task_states_user ON task_states(user_id);

-- Enable RLS
ALTER TABLE project_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_states ENABLE ROW LEVEL SECURITY;

-- Policies (adjust based on auth setup)
CREATE POLICY "Users can manage own project states"
  ON project_states FOR ALL
  USING (true);

CREATE POLICY "Users can manage own task states"
  ON task_states FOR ALL
  USING (true);

-- Triggers for updated_at
CREATE TRIGGER tr_project_states_updated_at
  BEFORE UPDATE ON project_states
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_task_states_updated_at
  BEFORE UPDATE ON task_states
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
