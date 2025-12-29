# Performance Optimization Plan

This document tracks the comprehensive optimization work for memory, energy efficiency, and Supabase integration utilization.

## Status Overview

| Phase | Description | Status | Priority |
|-------|-------------|--------|----------|
| 1 | Terminal Buffer Ring Pattern | Done | HIGH |
| 2 | Polling/Watcher Consolidation | Done | HIGH |
| 3 | EventBus Memory Cleanup | Done | HIGH |
| 4 | Agent Context Cleanup | Done | MEDIUM |
| 5 | AgentState Spawn ID Cleanup | Done | MEDIUM |
| 6 | Handler Cleanup | Done | LOW |
| 7 | Wire Project Context | Done | HIGH |
| 8 | Wire Vector Search | Done | HIGH |
| 9 | Wire Skills Database | Done | HIGH |
| 10 | Wire Asset Storage | Done | MEDIUM |
| 11 | Enable Auto-Sync | Done | MEDIUM |

---

## Part A: Memory & Energy Optimizations

### Phase 1: Terminal Buffer Ring Pattern
**Status: COMPLETE**

**Problem**: String concatenation on every PTY data event caused GC pressure.
```typescript
// Before: Creates new string on every event
terminal.outputBuffer = (terminal.outputBuffer + data).slice(-100000);
```

**Solution**: Created `RingBuffer` class using array-based chunking.

**Files Changed**:
- `apps/frontend/src/main/terminal/ring-buffer.ts` (NEW)
- `apps/frontend/src/main/terminal/types.ts`
- `apps/frontend/src/main/terminal/pty-manager.ts`
- `apps/frontend/src/main/terminal/terminal-lifecycle.ts`

**Key Features**:
- Array-based buffer (no string concatenation)
- Automatic size limiting (100KB)
- Chunk count limiting (1000 chunks)
- Cached `toString()` for read efficiency

---

### Phase 2: Polling/Watcher Consolidation
**Status: COMPLETE**

**Problem**: Multiple polling mechanisms consuming CPU/energy.

**Solution**:
- TaskLogService: Increased poll interval from 1s to 2s
- FileWatcher: Increased stabilityThreshold (300→500ms) and pollInterval (100→200ms)
- Added `taskLogService.stopAllWatching()` to app quit handler
- Added `fileWatcher.unwatchAll()` to app quit handler

**Files Changed**:
- `apps/frontend/src/main/task-log-service.ts`
- `apps/frontend/src/main/file-watcher.ts`
- `apps/frontend/src/main/index.ts`

---

### Phase 3: EventBus Memory Cleanup
**Status: COMPLETE**

**Problem**: Unbounded `metrics` and `vectorClock` Maps.

**Solution**:
- Added `MAX_METRICS_ENTRIES = 1000` limit
- Added `MAX_VECTOR_CLOCK_SERVICES = 100` limit
- Enhanced `dispose()` to clear metrics and vectorClock
- Added `getEventBus().dispose()` to app quit handler

**Files Changed**:
- `apps/frontend/src/main/event-bus/event-bus.ts`
- `apps/frontend/src/main/index.ts`

---

### Phase 4: Agent Task Context Cleanup
**Status: COMPLETE**

**Problem**: Race condition with 1s timeout; contexts for failed tasks never cleaned up.

**Solution**:
- Improved cleanup logic using swapCount detection
- Added 5s grace period for delayed restarts
- Added periodic stale context cleanup (every hour)
- Added `createdAt` timestamp for age-based cleanup
- Cleanup in `killAll()` method

**Files Changed**:
- `apps/frontend/src/main/agent/agent-manager.ts`

---

### Phase 5: AgentState Spawn ID Cleanup
**Status: COMPLETE**

**Problem**: `killedSpawnIds` Set grows unbounded.

**Solution**:
- Added `MAX_KILLED_SPAWN_IDS = 100` limit
- Auto-removes oldest entries when limit exceeded

**Files Changed**:
- `apps/frontend/src/main/agent/agent-state.ts`

---

### Phase 6: Handler Cleanup
**Status: COMPLETE**

**Problem**: FileWatcher not cleaned up when `startTaskExecution` fails.

**Solution**:
- Added `fileWatcher.unwatch(taskId)` in error paths after `startTaskExecution` returns false

**Files Changed**:
- `apps/frontend/src/main/ipc-handlers/task/execution-handlers.ts`

---

## Part B: Supabase Full Utilization

### Current Supabase Status
- **Total Code**: ~4,500 lines across 9 service files
- **Currently Used**: ~8% (State Sync only)
- **Unused Features**: Vector search, skills DB, asset storage, agent context

### Phase 7: Wire Project Context to Agent Startup
**Status: COMPLETE**

**Goal**: Load project context before agent starts.

**Solution**:
- Frontend: Added `prepareProjectContext()` method to agent-manager.ts
- Frontend: Loads KB docs, tech stack, BMAD artifacts via projectContextProvider
- Frontend: Writes context to `.xaheen/agent_context.md` before spawning agents
- Backend: Added `_get_project_context()` helper to prompts.py
- Backend: All agent prompts now include project context if available

**Files Changed**:
- `apps/frontend/src/main/agent/agent-manager.ts`
  - Import projectContextProvider
  - Add prepareProjectContext() method
  - Wire into startSpecCreation and startTaskExecution
- `apps/backend/prompts_pkg/prompts.py`
  - Add _get_project_context() helper function
  - Update get_planner_prompt() to include project context
  - Update get_coding_prompt() to include project context
  - Update get_followup_planner_prompt() to include project context
  - Update get_qa_reviewer_prompt() to include project context
  - Update get_qa_fixer_prompt() to include project context

**Key Features**:
- Context is cached for 5 minutes (reduces disk reads)
- Non-blocking: agents still start if context fails to load
- Graceful degradation: works without KB docs

---

### Phase 8: Wire Vector Search to Agent Context
**Status: COMPLETE**

**Goal**: Enable semantic search for task-relevant context.

**Solution**:
- Enhanced `addTaskContext()` in project-context-provider.ts to be async
- Added Supabase context fetching via `agentContextService.buildContextForTask()`
- Merges skills, LSP data, and KB documents from Supabase when configured
- Falls back gracefully to local skills when Supabase is unavailable
- Updated `formatAsSystemPrompt()` to include Supabase context with relevance scores

**Files Changed**:
- `apps/frontend/src/main/supabase/project-context-provider.ts`
  - Added import for `isSupabaseConfigured`, `getSupabaseConfig`, `AgentContext`
  - Added `supabaseContext?: AgentContext` field to `ProjectContext` interface
  - Made `addTaskContext()` async with Supabase integration
  - Updated `formatAsSystemPrompt()` to format Supabase skills, LSP, and KB
  - Updated `getContextSummary()` to show Supabase status

**Key Features**:
- Skills ranked by relevance score (0.7+ threshold)
- LSP data shows code symbols with types and file paths
- KB documents from Supabase with category info
- Non-blocking: errors are caught and logged, local fallback used

---

### Phase 9: Wire Skills Database to Task Creation
**Status: COMPLETE**

**Goal**: Show relevant skills during task creation.

**Solution**:
- Added `AGENT_GET_LOCAL_SKILLS` IPC channel for skill lookup
- Created IPC handler that detects domain and returns matching skills
- Added `getLocalSkills` to preload Supabase API
- Created `SkillSuggestions` component with debounced detection
- Wired component into TaskCreationWizard

**Files Changed**:
- `apps/frontend/src/shared/constants/ipc.ts`
  - Added `AGENT_GET_LOCAL_SKILLS` channel
- `apps/frontend/src/main/ipc-handlers/supabase-handlers.ts`
  - Added handler using `agentContextService.detectTaskDomain` and `getSkillsByDomain`
- `apps/frontend/src/preload/api/modules/supabase-api.ts`
  - Added `SkillSuggestion` and `LocalSkillsResult` interfaces
  - Added `getLocalSkills` method
- `apps/frontend/src/renderer/components/SkillSuggestions.tsx` (NEW)
  - Debounced skill detection (500ms)
  - Collapsible UI showing detected domain and skills
- `apps/frontend/src/renderer/components/TaskCreationWizard.tsx`
  - Added SkillSuggestions component before Advanced Options

**Key Features**:
- Domain detection from title/description
- 500ms debounce to avoid excessive IPC calls
- Shows up to 6 skills with "+N more" indicator
- No Supabase required - uses local anthropic-skills.ts

---

### Phase 10: Wire Asset Storage to UI
**Status: COMPLETE**

**Goal**: Enable file attachments in tasks.

**Solution**:
- Created `TaskAssets.tsx` component with drag-and-drop upload
- Wired into TaskDetailPanel in the Overview tab after TaskMetadata
- Uses existing Supabase handlers for upload/download/delete
- Graceful degradation: hides if Supabase not configured

**Files Changed**:
- `apps/frontend/src/renderer/components/task-detail/TaskAssets.tsx` (NEW)
  - Displays uploaded assets with thumbnails
  - Drag-and-drop and click-to-upload support
  - Delete confirmation dialog
  - Auto-detects asset type from MIME type and filename hints
- `apps/frontend/src/renderer/components/task-detail/TaskDetailPanel.tsx`
  - Import TaskAssets component
  - Add to Overview tab after TaskMetadata

**Key Features**:
- Supports image, sketch, wireframe, mockup, diagram, screenshot, export types
- Shows file size and type labels
- Thumbnail preview for images
- Download links open in new tab
- Disabled during task execution

---

### Phase 11: Enable Auto-Sync on Project Load
**Status: COMPLETE**

**Goal**: Trigger background sync when project is selected.

**Solution**:
- Added `syncAll` to preload Supabase API (exposes existing IPC handler)
- Added `triggerBackgroundSync()` to project store
- Triggered from `setActiveProject()` when project becomes active
- 5-minute cooldown prevents redundant syncs

**Files Changed**:
- `apps/frontend/src/preload/api/modules/supabase-api.ts`
  - Added SyncResult interface
  - Added syncAll function to SupabaseAPI interface and implementation
- `apps/frontend/src/renderer/stores/project-store.ts`
  - Added lastSyncTime Map for cooldown tracking
  - Added triggerBackgroundSync() function
  - Wired into setActiveProject()

**Key Features**:
- Non-blocking: sync happens in background
- Graceful degradation: silently ignores errors
- Cooldown: 5-minute minimum between syncs per project
- Only logs when something actually synced

---

## Testing Checklist

### Memory Profiling
- [ ] Long-running session memory stays stable
- [ ] Terminal output doesn't cause memory spikes
- [ ] EventBus metrics stay bounded
- [ ] Agent contexts are cleaned up properly

### Energy/Performance
- [ ] Reduced polling frequency verified
- [ ] Async file reads don't block main thread
- [ ] Background throttling works correctly

### Supabase Integration
- [ ] Project context loads on agent start
- [ ] Vector search returns relevant results
- [ ] Skills appear during task creation
- [ ] Asset upload/download works
- [ ] Auto-sync triggers on project load

---

## Notes

- All Supabase features use graceful degradation (non-blocking, errors caught)
- `backgroundThrottling: false` is intentional for terminal performance
- State sync (`state-sync-service.ts`) already works - no changes needed
- Dead code discovery: `updateOutputBuffer()` in terminal-session-store.ts is never called

---

*Last updated: 2025-12-27*
