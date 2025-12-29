# Project Flow Architecture

> Complete documentation of how projects are added, scanned, and synced to
> Supabase.

## Overview

Supabase is the **single source of truth** for all project data. Both Desktop
and Web applications sync to the same database, enabling cross-device access and
realtime updates.

```
┌─────────────────────────────────────────────────────────────────────┐
│                          SUPABASE                                    │
│  projects │ tasks │ specs │ documents │ ideations │ roadmap_items   │
└─────────────────────────────────────────────────────────────────────┘
          ▲                                          ▲
          │ Realtime Sync                            │
    ┌─────┴────────────────┐              ┌─────────┴────────────┐
    │      DESKTOP         │              │         WEB          │
    │  (Local Folder)      │              │  (GitHub Repo)       │
    └──────────────────────┘              └──────────────────────┘
```

---

## Desktop Flow: Add Local Folder

### 1. User Adds Folder

User selects a local folder via the file picker.

### 2. Project Created

```typescript
// IPC: PROJECT_ADD
1. Create project record locally (project-store.ts)
2. Create project in Supabase (projectService.createProject())
3. Initialize .xaheen folder (optional, for offline cache)
```

### 3. Automatic Scan

When a project is initialized, the system scans for existing content:

| Scanned Files               | Destination Table   |
| --------------------------- | ------------------- |
| README.md, CONTRIBUTING.md  | `documents`         |
| docs/*.md                   | `documents`         |
| PRD.md, SRSD.md             | `specs`             |
| package.json, tsconfig.json | `projects.metadata` |
| .git/                       | `projects.git_info` |

### 4. Knowledge Base Populated

```typescript
// Automatic content ingestion
documentService.upsertDocument(); // For each markdown file
specService.createSpec(); // For PRDs/SRSDs
// Embeddings generated for semantic search
```

### 5. Continuous Sync

All subsequent operations dual-write to local and Supabase:

- Task CRUD → `taskService`
- Roadmap changes → `roadmapService`
- Ideation → `ideationSyncService`
- BMAD artifacts → `bmadService`

---

## Web Flow: Connect GitHub Repository

### 1. GitHub OAuth

```typescript
// OAuth flow
1. User clicks "Connect GitHub"
2. Redirect to GitHub authorization
3. Access token stored in Supabase Vault
```

### 2. Repository Selection

```typescript
// Fetch and display user's repositories
const repos = await fetchUserRepos(accessToken);
// User selects repository
```

### 3. Project Created

```typescript
// Project created directly in Supabase
const project = await supabase.from("projects").insert({
    user_id: userId,
    name: repo.name,
    source: "github",
    github_repo: `${owner}/${repo}`,
    github_url: repo.html_url,
    status: "active",
});
```

### 4. Content Scan (Backend)

Backend fetches repository content via GitHub API:

```python
# Backend scans repository
1. Fetch README.md, docs/*.md
2. Store in documents table
3. Extract PRDs/specs → specs table
4. Generate embeddings for search
```

### 5. Project Ready

Both Desktop and Web see the same project data via Supabase Realtime.

---

## Services Architecture

| Service               | Table            | Purpose                |
| --------------------- | ---------------- | ---------------------- |
| `projectService`      | `projects`       | Project CRUD           |
| `taskService`         | `tasks`          | Task management        |
| `specService`         | `specs`          | Specs with embeddings  |
| `documentService`     | `documents`      | KB documents           |
| `roadmapService`      | `roadmap_items`  | Phases/features        |
| `ideationSyncService` | `ideations`      | Ideas & retrospectives |
| `bmadService`         | `bmad_artifacts` | PRD/Architecture docs  |
| `insightsService`     | `task_learnings` | Agent learnings        |

---

## Realtime Sync

Both Desktop and Web subscribe to Supabase Realtime:

```typescript
supabase
    .channel("project-changes")
    .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "tasks",
        filter: `project_id=eq.${projectId}`,
    }, (payload) => {
        // Update local state
    })
    .subscribe();
```

---

## Environment Variables

### Desktop (.env)

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

### Web (.env)

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

### Backend (.env)

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=eyJ...
```

---

## Related Documentation

- [SUPABASE_UNIFIED_ARCHITECTURE.md](./SUPABASE_UNIFIED_ARCHITECTURE.md)
- [Database Schema](../supabase/COMPLETE_MIGRATION.sql)
