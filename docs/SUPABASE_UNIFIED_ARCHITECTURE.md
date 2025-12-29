# Supabase Unified Database Architecture Plan

> **Goal**: Enable Desktop and Web apps to share the same project state using
> Supabase as the single source of truth.

## Current Problem

| Mode        | Project Storage                  | Issue                       |
| ----------- | -------------------------------- | --------------------------- |
| **Desktop** | Local filesystem (`~/projects/`) | Not accessible from Web     |
| **Web**     | Browser localStorage             | Not accessible from Desktop |

**Result**: Opening Desktop vs Web shows completely different projects.

---

## Target Architecture

```
┌─────────────┐                    ┌─────────────┐
│   Desktop   │                    │     Web     │
│     App     │                    │     App     │
└──────┬──────┘                    └──────┬──────┘
       │                                  │
       │  HTTP (REST/Realtime)            │
       └────────────┬─────────────────────┘
                    │
                    ▼
            ┌───────────────┐
            │   Supabase    │
            │  (PostgreSQL) │
            │               │
            │  - projects   │
            │  - tasks      │
            │  - specs      │
            │  - documents  │
            │  - secrets    │
            │  - executions │
            └───────────────┘
```

---

## Implementation Phases

### Phase 1: Supabase Setup ✅ COMPLETED

- [x] Create Supabase project
- [x] Run migration scripts for all 17 tables (`COMPLETE_MIGRATION.sql`)
- [x] Set up RLS policies
- [x] Enable pgvector for semantic search
- [x] Configure realtime for key tables

### Phase 2: Desktop Sync ✅ COMPLETED

- [x] Add Supabase client to Desktop app (`project-service.ts`)
- [x] On app start: Load projects from Supabase
- [x] Merge with local projects (match by path)
- [x] Enable realtime subscriptions for live updates
- [x] Push local projects to Supabase on first sync

### Phase 3: Task Sync ✅ COMPLETED

- [x] Create `task-service.ts` for Supabase CRUD
- [x] TASK_LIST uses Supabase-first with local fallback
- [x] TASK_CREATE dual-writes to Supabase
- [x] TASK_DELETE dual-deletes from Supabase

### Phase 4: Backend Database Adapter ✅ COMPLETED

- [x] Create `apps/backend/integrations/supabase_db.py`
- [x] `AgentExecutionLogger` for agent runs
- [x] `TaskRepository` for task CRUD
- [x] `SpecRepository` for spec CRUD

### Phase 5: Knowledge Base ✅ COMPLETED

- [x] `spec-service.ts` with embedding support
- [x] `document-service.ts` for KB documents
- [x] Storage bucket operations for assets

### Phase 6: .xaheen Deprecation ✅ COMPLETED

> **⚠️ DEPRECATED**: The `.xaheen` folder is now a **fallback only**. Supabase
> is the primary source of truth for all project data.

- [x] `project-store.ts` getTasks marked deprecated
- [x] IPC handlers use Supabase-first approach
- [x] Local filesystem used only for offline mode

---

## Database Schema (Completed)

| Table                 | Purpose                              |
| --------------------- | ------------------------------------ |
| `projects`            | Core project metadata                |
| `user_integrations`   | GitHub/Notion/Slack tokens           |
| `specs`               | PRD specifications with embeddings   |
| `tasks`               | Task tracking with learnings         |
| `bmad_artifacts`      | Build/Measure/Analyze/Decide content |
| `agent_executions`    | Agent run history                    |
| `ideations`           | Feature ideas                        |
| `roadmap_items`       | Roadmap milestones                   |
| `project_resources`   | Generic project files                |
| `test_executions`     | Test results                         |
| `test_suites`         | Test suite configs                   |
| `project_secrets`     | Encrypted secrets (Vault)            |
| `documents`           | PRDs, SRSDs, architecture docs       |
| `project_assets`      | Templates, prompts, configs          |
| `task_retrospectives` | Lessons learned                      |
| `vulnerabilities`     | Security issues                      |
| `task_ideations`      | Task-to-ideation links               |

---

## Sync Strategy

### Desktop App Flow

```typescript
// On app start
async function loadProjects() {
    const { data: supabaseProjects } = await supabase
        .from("projects")
        .select("*")
        .eq("user_id", userId);

    // Merge with local filesystem projects
    const localProjects = await scanLocalDirectory();
    const merged = mergeProjects(supabaseProjects, localProjects);

    // Sync any new local projects to Supabase
    await syncToSupabase(merged);

    return merged;
}
```

### Web App Flow

```typescript
// On app start (after login)
async function loadProjects() {
    const { data } = await supabase
        .from("projects")
        .select("*")
        .eq("user_id", userId);

    return data; // Pure Supabase, no local merge
}
```

### Realtime Sync

```typescript
// Both Desktop and Web
supabase
    .channel("projects")
    .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "projects",
    }, (payload) => {
        updateProjectStore(payload.new);
    })
    .subscribe();
```

---

## Environment Configuration

### Backend `.env`

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
OPENAI_API_KEY=your-openai-key
```

### Frontend `.env`

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
```

---

## Benefits

✅ **Same projects everywhere** - Desktop ↔ Web synced\
✅ **Secure tokens** - Stored in Supabase Vault, not localStorage\
✅ **Offline-first Desktop** - Cache Supabase data locally\
✅ **Realtime updates** - Changes reflect immediately\
✅ **MCP-ready** - Supabase can be queried from any MCP server\
✅ **Semantic search** - pgvector enables AI-powered context retrieval
