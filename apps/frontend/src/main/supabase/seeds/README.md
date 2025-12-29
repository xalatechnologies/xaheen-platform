# Supabase Seeds

SQL seed files for populating the Supabase database with initial data.

## Prerequisites

1. Run the schema first: `schema.sql`
2. Ensure your Supabase project has pgvector extension enabled

## Seed Files

| File | Description | Records |
|------|-------------|---------|
| `001_skills.sql` | Official Anthropic skills | 18 skills |
| `002_domain_skills.sql` | Domain-specific skills | 13 skills |

## How to Run

### Option 1: Supabase Dashboard

1. Go to your Supabase project
2. Navigate to **SQL Editor**
3. Paste the contents of each seed file
4. Click **Run**

### Option 2: Supabase CLI

```bash
# Connect to your project
supabase link --project-ref your-project-ref

# Run seeds
supabase db push < seeds/001_skills.sql
supabase db push < seeds/002_domain_skills.sql
```

### Option 3: psql

```bash
# Get connection string from Supabase Dashboard > Settings > Database
psql "postgresql://postgres:[password]@[host]:5432/postgres" -f seeds/001_skills.sql
psql "postgresql://postgres:[password]@[host]:5432/postgres" -f seeds/002_domain_skills.sql
```

## Skills Categories

### Anthropic Skills (001_skills.sql)

**Creative & Design**
- `algorithmic-art` - Generative art with p5.js
- `canvas-design` - Visual design in PNG/PDF
- `slack-gif-creator` - Optimized GIFs for Slack

**Enterprise & Communication**
- `brand-guidelines` - Apply brand colors/typography
- `internal-comms` - Status reports, newsletters
- `theme-factory` - Professional themes

**Development & Technical**
- `code-review` - Comprehensive code reviews
- `api-design` - RESTful API best practices
- `database-schema` - Normalized schema design
- `testing-strategies` - Unit, integration, E2E
- `git-workflow` - Branching and commits
- `performance-optimization` - Frontend/backend perf
- `security-best-practices` - OWASP top 10

**Document Skills**
- `technical-writing` - Documentation
- `prd-creation` - Product Requirements
- `architecture-docs` - ADRs and diagrams

**Data Analysis**
- `data-visualization` - Charts and visualizations
- `data-analysis` - Extract insights

**Meta Skills**
- `skill-creator` - Create new skills
- `prompt-engineering` - Effective prompts

### Domain Skills (002_domain_skills.sql)

**Frontend**
- `react-component-development`
- `nextjs-development`
- `ui-ux-implementation`

**Backend**
- `nestjs-development`
- `supabase-integration`

**Testing**
- `unit-testing`
- `e2e-testing`

**DevOps**
- `cicd-pipeline`
- `docker-containers`

**Tools**
- `file-operations`
- `terminal-commands`
- `web-search`

## Adding Custom Skills

To add your own skills, follow this format:

```sql
INSERT INTO skills (
  type,           -- 'anthropic', 'tool', 'mcp', 'custom'
  name,           -- unique identifier
  description,    -- what the skill does
  content,        -- detailed instructions
  category,       -- skill category
  domain,         -- ARRAY of domains: frontend, backend, database, etc.
  languages,      -- ARRAY of languages: typescript, python, etc.
  frameworks,     -- ARRAY of frameworks: react, nestjs, etc.
  source,         -- where skill came from
  version,        -- skill version
  metadata        -- JSONB for additional data
)
VALUES (
  'custom',
  'my-custom-skill',
  'Description of my skill',
  '# My Skill\n\n## Instructions\n...',
  'custom',
  ARRAY['frontend', 'backend'],
  ARRAY['typescript'],
  ARRAY['react'],
  'my-company',
  '1.0',
  '{"custom": true}'::jsonb
);
```

## Updating Skills

Skills use `ON CONFLICT` to update if they already exist:

```sql
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();
```

Re-running the seed files will update existing skills without duplicating them.
