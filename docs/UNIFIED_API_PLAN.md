# Unified XAHEEN API - Future Plan

> **Status**: Planning document - not yet implemented **Priority**: Future
> refactor **Auth**: No authentication required (both Desktop and Web)

## Goal

Consolidate `web-api/` and `apps/backend/` into a **single FastAPI backend**
that serves both Desktop and Web modes.

## Current State (Duplicated)

- Desktop: Electron IPC → Node handlers → subprocess to `apps/backend`
- Web: Browser → `web-api/` FastAPI → subprocess to `apps/backend`

## Target State (Unified)

- Both modes: HTTP → Single FastAPI (`apps/api/`) → Direct import from
  `apps/backend`

## Proposed Structure

```
apps/
├── api/                    # Unified FastAPI backend
│   ├── main.py
│   ├── routes/
│   │   ├── projects.py
│   │   ├── tasks.py
│   │   ├── github.py
│   │   └── integrations.py
│   └── services/
├── backend/               # Core agent engine (importable module)
└── frontend/              # Unchanged
```

## Benefits

1. Single source of truth - no code duplication
2. Easier testing - test API once
3. Shared integrations
4. Future-proof for mobile/CLI clients

## Open Questions

- [ ] Desktop: Run FastAPI as child process or embedded?
- [ ] Migration timeline and priority

## Migration Steps (When Ready)

1. Create `apps/api/` structure
2. Move routes from `web-api/`
3. Update Electron to use HTTP instead of IPC
4. Delete `web-api/` directory
