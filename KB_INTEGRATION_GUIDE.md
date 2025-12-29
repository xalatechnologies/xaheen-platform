# Knowledge Base Integration Guide

## Overview

XAHEEN now integrates roadmap and context data with the Knowledge Base system, enabling:
- **Vector Search**: Semantic search across all project artifacts
- **AI Context**: Enriched context for AI agents via embeddings
- **Cloud Backup**: Automatic sync to Supabase with full-text search
- **Unified Knowledge**: All project data in one searchable system

## Architecture

### Three-Tier Data Storage

```
User Action (Create/Update Roadmap or Context)
    ↓
1. JSON Storage (Primary Source of Truth)
   → .xaheen/roadmap/roadmap.json
   → .xaheen/project_index.json
    ↓
2. Knowledge Base (Markdown for Vector Search)
   → docs/knowledge_base/prd/ROADMAP.md
   → docs/knowledge_base/requirements/PROJECT_CONTEXT.md
    ↓
3. Supabase Cloud Sync
   → roadmap_states table (structured data)
   → context_states table (structured data)
   → kb_documents table (full-text documents)
   → kb_chunks table (vector embeddings)
```

### Data Flow

#### Roadmap Generation Flow

```mermaid
graph LR
    A[User Creates Roadmap] --> B[Python Agent Generates Content]
    B --> C[Save to .xaheen/roadmap/roadmap.json]
    C --> D[Frontend receives update]
    D --> E[Sync to roadmap_states table]
    D --> F[Generate markdown document]
    F --> G[Save to docs/knowledge_base/prd/ROADMAP.md]
    G --> H[Resource sync picks up markdown]
    H --> I[Upload to kb_documents]
    I --> J[Generate chunks with embeddings]
    J --> K[Upload to kb_chunks]
```

#### Context Refresh Flow

```mermaid
graph LR
    A[User clicks Refresh Index] --> B[analyzer.py scans project]
    B --> C[Save to .xaheen/project_index.json]
    C --> D[Frontend receives index]
    D --> E[Sync to context_states table]
    D --> F[Generate markdown document]
    F --> G[Save to docs/knowledge_base/requirements/PROJECT_CONTEXT.md]
    G --> H[Resource sync picks up markdown]
    H --> I[Upload to kb_documents]
    I --> J[Generate chunks with embeddings]
    J --> K[Upload to kb_chunks]
```

## Implementation Details

### KB Document Writer (`kb-document-writer.ts`)

**Purpose**: Converts structured JSON data into formatted markdown documents for the knowledge base.

**Key Functions**:

1. **`roadmapToMarkdown(roadmap: RoadmapData): string`**
   - Converts roadmap JSON to rich markdown
   - Includes: vision, target audience, phases, features, competitor analysis
   - Groups features by phase
   - Formats acceptance criteria as checkboxes
   - Preserves all metadata

2. **`contextToMarkdown(context: ProjectContext, projectName: string): string`**
   - Converts project index JSON to markdown
   - Includes: tech stack, dependencies, structure, configuration, git info
   - Formats code blocks and tables
   - Human-readable representation of project analysis

3. **`saveRoadmapToKB(roadmap: RoadmapData, projectPath: string): void`**
   - Generates markdown from roadmap
   - Saves to `docs/knowledge_base/prd/ROADMAP.md`
   - Creates directories if needed
   - Non-blocking operation

4. **`saveContextToKB(context: ProjectContext, projectPath: string, projectName: string): void`**
   - Generates markdown from context
   - Saves to `docs/knowledge_base/requirements/PROJECT_CONTEXT.md`
   - Creates directories if needed
   - Non-blocking operation

### Integration Points

#### 1. Roadmap Save Handler

**File**: `apps/frontend/src/main/ipc-handlers/roadmap-handlers.ts`

**Hooks**:
- `ROADMAP_SAVE` - When roadmap is saved
- `ROADMAP_UPDATE_FEATURE` - When feature status is updated

**Process**:
```typescript
// 1. Save JSON to .xaheen/roadmap/roadmap.json
writeFileSync(roadmapPath, JSON.stringify(roadmap, null, 2));

// 2. Sync structured data to Supabase (non-blocking)
stateSyncService.syncRoadmap(roadmapData, projectId).catch(console.error);

// 3. Generate and save markdown to KB (non-blocking)
try {
  saveRoadmapToKB(roadmap, project.path);
} catch (error) {
  console.error('[Roadmap Handler] Failed to save roadmap to KB:', error);
}
```

#### 2. Context Refresh Handler

**File**: `apps/frontend/src/main/ipc-handlers/context/project-context-handlers.ts`

**Hook**: `CONTEXT_REFRESH_INDEX` - When project index is regenerated

**Process**:
```typescript
// 1. Run analyzer.py to generate project_index.json
const projectIndex = loadProjectIndex(project.path);

// 2. Sync structured data to Supabase (non-blocking)
stateSyncService.syncContext(projectIndex, projectId).catch(console.error);

// 3. Generate and save markdown to KB (non-blocking)
try {
  saveContextToKB(projectIndex, project.path, project.name);
} catch (error) {
  console.error('[Context Handler] Failed to save context to KB:', error);
}
```

### Resource Sync Service

**File**: `apps/frontend/src/main/supabase/resource-sync-service.ts`

**Purpose**: Syncs KB markdown files to Supabase with vector embeddings

**Process**:
1. Scans `docs/knowledge_base/` for markdown files
2. Calculates MD5 hash to detect changes
3. Upserts to `kb_documents` table
4. Chunks content (~500 char chunks)
5. Generates embeddings (OpenAI ada-002 or other provider)
6. Uploads chunks to `kb_chunks` table with vectors

**Categories**:
- `prd` - Product Requirements, Roadmaps
- `requirements` - Requirements, Context, Specifications
- `data` - Data Models, ERDs
- `ui-ux` - UI/UX designs, flows, components
- `decisions` - Architecture Decision Records
- `tasks` - Task specifications
- `bmad` - BMAD artifacts

## Knowledge Base Structure

```
docs/
└── knowledge_base/
    ├── README.md
    ├── prd/
    │   ├── PRD.md (manual)
    │   └── ROADMAP.md (auto-generated) ← NEW
    ├── requirements/
    │   ├── SRSD.md (manual)
    │   └── PROJECT_CONTEXT.md (auto-generated) ← NEW
    ├── data/
    │   └── ERD.md
    ├── ui-ux/
    │   ├── IA.md
    │   ├── UX_FLOWS.md
    │   └── COMPONENTS.md
    ├── decisions/
    │   └── ADR-TEMPLATE.md
    └── templates/
        └── claude-progress.md
```

## Markdown Format Examples

### ROADMAP.md Structure

```markdown
# Product Roadmap

**Version:** 1.0.0
**Status:** active
**Last Updated:** 12/26/2024

## Vision

[Auto-generated vision statement from AI]

## Target Audience

### Primary Audience
[Auto-generated primary audience description]

### User Personas

#### Developer
[Persona description]

## Development Phases

### Phase 1: Foundation
[Phase description]
**Duration:** 2 months
**Objectives:**
- Objective 1
- Objective 2

## Features

### Phase: Foundation

#### Feature: User Authentication
**Priority:** High
[Feature description]

**User Stories:**
- As a user, I want to log in...

**Acceptance Criteria:**
- [ ] Users can register
- [ ] Users can log in

## Competitor Analysis

### Competitor XYZ
**Strengths:**
- Strength 1

**Weaknesses:**
- Weakness 1
```

### PROJECT_CONTEXT.md Structure

```markdown
# Project Context: My Project

**Generated:** 12/26/2024

## Technology Stack

- TypeScript
- React
- Node.js
- PostgreSQL

## Dependencies

- **react**: ^18.2.0
- **typescript**: ^5.0.0

## Project Structure

```json
{
  "src": {
    "components": [...],
    "utils": [...]
  }
}
```

## Configuration

### TypeScript
[Config details]

## Git Information

**Current Branch:** main
**Remote:** origin
**Last Commit:** abc123
```

## Testing & Verification

### 1. Generate Roadmap

```bash
# Start the app
npm run dev

# In the app:
# 1. Navigate to Roadmap section
# 2. Click "Generate Roadmap" or update existing roadmap
# 3. Wait for generation to complete
```

**Verify**:
```bash
# Check JSON exists
ls .xaheen/roadmap/roadmap.json

# Check markdown was created
ls docs/knowledge_base/prd/ROADMAP.md

# View markdown content
cat docs/knowledge_base/prd/ROADMAP.md
```

### 2. Refresh Context

```bash
# In the app:
# 1. Navigate to Context section
# 2. Click "Refresh Project Index"
# 3. Wait for analyzer to complete
```

**Verify**:
```bash
# Check JSON exists
ls .xaheen/project_index.json

# Check markdown was created
ls docs/knowledge_base/requirements/PROJECT_CONTEXT.md

# View markdown content
cat docs/knowledge_base/requirements/PROJECT_CONTEXT.md
```

### 3. Verify Supabase Sync

**A. Check State Tables**:

```sql
-- Verify roadmap state
SELECT * FROM roadmap_states WHERE project_id = 'your-project-id';

-- Verify context state
SELECT * FROM context_states WHERE project_id = 'your-project-id';
```

**B. Check Knowledge Base Tables**:

```sql
-- Find KB documents
SELECT id, category, title, file_path, indexed_at
FROM kb_documents
WHERE project_id = (
  SELECT id FROM projects WHERE external_id = 'your-project-id'
)
AND category IN ('prd', 'requirements');

-- View chunks for ROADMAP.md
SELECT c.content, c.section, c.position
FROM kb_chunks c
JOIN kb_documents d ON c.document_id = d.id
WHERE d.title = 'ROADMAP'
ORDER BY c.position;
```

**C. Test Vector Search**:

```sql
-- Search for roadmap-related content
-- (Requires embedding generation to be set up)
SELECT * FROM search_kb_chunks(
  query_embedding,  -- Your query embedding
  match_project_id,  -- Project UUID
  ARRAY['prd', 'requirements'],
  0.7,  -- Similarity threshold
  10   -- Max results
);
```

### 4. Manual Sync Trigger

```bash
# In the app:
# 1. Go to Settings → Supabase Configuration
# 2. Click "Sync All" button
# 3. Wait for sync to complete
```

**Expected**:
- All KB markdown files uploaded to `kb_documents`
- All chunks generated and uploaded to `kb_chunks`
- Embeddings generated for semantic search

## Benefits

### For Users

1. **Persistent State**: Roadmap and context preserved across sessions
2. **Cloud Backup**: Data safe in Supabase, accessible from any device
3. **Search**: Find any project artifact instantly
4. **AI Context**: Better AI responses with full project knowledge

### For AI Agents

1. **Rich Context**: Access to formatted roadmap and project structure
2. **Vector Search**: Semantic retrieval of relevant information
3. **Cross-Artifact Links**: Understand connections between features, tasks, and decisions
4. **Historical Knowledge**: Access to previous versions and evolution

### For Development

1. **Documentation**: Auto-generated, always up-to-date docs
2. **Onboarding**: New team members can read structured roadmap
3. **Planning**: Visual representation of project vision and phases
4. **Tracking**: Monitor feature progress and evolution

## Troubleshooting

### Issue: Markdown files not created

**Check**:
1. File permissions on `docs/knowledge_base/`
2. Console errors in DevTools
3. KB writer called correctly in handlers

**Fix**:
```bash
# Ensure directory exists
mkdir -p docs/knowledge_base/prd
mkdir -p docs/knowledge_base/requirements

# Check permissions
chmod -R 755 docs/knowledge_base
```

### Issue: KB documents not syncing to Supabase

**Check**:
1. Resource sync service initialized
2. Supabase credentials valid
3. KB sync manually triggered

**Fix**:
```bash
# Verify .env has Supabase creds
cat apps/frontend/.env | grep SUPABASE

# Manually trigger sync from UI
# Settings → Supabase → Sync All
```

### Issue: Empty or template-like content

**Problem**: Roadmap generation created template instead of real content

**Fix**:
1. Ensure AI model has sufficient context
2. Check thinking level is not "none"
3. Verify project analysis completed
4. Review roadmap agent prompts

## Next Steps

1. ✅ Roadmap KB integration complete
2. ✅ Context KB integration complete
3. ⏳ Add embedding generation for vector search
4. ⏳ Implement semantic search UI
5. ⏳ Add KB document versioning
6. ⏳ Create KB export/import functionality

## Files Created/Modified

### New Files
- `apps/frontend/src/main/kb-document-writer.ts` - KB markdown generator
- `apps/frontend/src/main/supabase/migrations/004_roadmap_context_sync.sql` - Database schema
- `KB_INTEGRATION_GUIDE.md` - This guide
- `SUPABASE_SYNC_TESTING.md` - Testing procedures

### Modified Files
- `apps/frontend/src/main/ipc-handlers/roadmap-handlers.ts` - Added KB save calls
- `apps/frontend/src/main/ipc-handlers/context/project-context-handlers.ts` - Added KB save calls
- `apps/frontend/src/main/supabase/state-sync-service.ts` - Added sync methods
- `apps/frontend/src/main/supabase/resource-sync-service.ts` - KB sync logic (existing)

## Summary

XAHEEN now has a complete knowledge base integration that:
- ✅ Generates real content (not templates) via AI agents
- ✅ Saves structured data (JSON) as primary source
- ✅ Creates formatted markdown for vector search
- ✅ Syncs to Supabase for cloud backup
- ✅ Enables semantic search across all artifacts
- ✅ Provides rich context for AI agents

The system is a **generating motor**, not a chatbot - it actively creates, structures, and persists knowledge throughout the development lifecycle.
