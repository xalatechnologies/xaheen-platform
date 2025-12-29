-- ============================================
-- Roadmap and Context State Sync Tables
-- ============================================

-- Roadmap States (mirrors local roadmap.json)
CREATE TABLE IF NOT EXISTS roadmap_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT UNIQUE NOT NULL,  -- Roadmap ID from local app
  project_id TEXT NOT NULL,  -- Links to project external_id
  version TEXT NOT NULL,
  vision TEXT NOT NULL,
  target_audience JSONB DEFAULT '{}',
  phases JSONB DEFAULT '[]',
  features JSONB DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft',
  competitor_analysis JSONB,
  user_id TEXT,  -- For multi-user support
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_roadmap_states_external ON roadmap_states(external_id);
CREATE INDEX idx_roadmap_states_project ON roadmap_states(project_id);
CREATE INDEX idx_roadmap_states_user ON roadmap_states(user_id);

-- Context States (mirrors local project_index.json)
CREATE TABLE IF NOT EXISTS context_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT UNIQUE NOT NULL,  -- Context ID (usually context-{project_id})
  project_id TEXT NOT NULL,  -- Links to project external_id
  tech_stack TEXT[] DEFAULT '{}',
  file_structure JSONB DEFAULT '{}',
  dependencies JSONB DEFAULT '{}',
  configuration JSONB DEFAULT '{}',
  git_info JSONB,
  user_id TEXT,  -- For multi-user support
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_context_states_external ON context_states(external_id);
CREATE INDEX idx_context_states_project ON context_states(project_id);
CREATE INDEX idx_context_states_user ON context_states(user_id);

-- Enable RLS
ALTER TABLE roadmap_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE context_states ENABLE ROW LEVEL SECURITY;

-- Policies (adjust based on auth setup)
CREATE POLICY "Users can manage own roadmap states"
  ON roadmap_states FOR ALL
  USING (true);

CREATE POLICY "Users can manage own context states"
  ON context_states FOR ALL
  USING (true);

-- Triggers for updated_at
CREATE TRIGGER tr_roadmap_states_updated_at
  BEFORE UPDATE ON roadmap_states
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_context_states_updated_at
  BEFORE UPDATE ON context_states
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
