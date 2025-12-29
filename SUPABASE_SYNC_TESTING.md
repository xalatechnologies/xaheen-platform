# Supabase State Sync Testing Guide

## Overview

This guide will help you test the Supabase state sync implementation for roadmap and context data, along with existing project and task syncs.

## Prerequisites

1. **Supabase Project** - You need a Supabase project with the required tables
2. **Environment Variables** - Configure your `.env` file with Supabase credentials

## Step 1: Database Setup

### Run Migrations

You need to run the migrations to create the required tables in your Supabase database:

1. Go to your Supabase Dashboard → SQL Editor
2. Run the migrations in order:

**Migration 003 - State Sync Tables (if not already run):**
```bash
cat apps/frontend/src/main/supabase/migrations/003_state_sync.sql
```

**Migration 004 - Roadmap & Context Sync Tables (NEW):**
```bash
cat apps/frontend/src/main/supabase/migrations/004_roadmap_context_sync.sql
```

Copy and paste each migration into the Supabase SQL Editor and execute.

### Verify Tables Created

After running migrations, verify all tables exist:

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN (
  'project_states',
  'task_states',
  'roadmap_states',
  'context_states'
);
```

You should see all 4 tables listed.

## Step 2: Configure Environment

Ensure `apps/frontend/.env` has your Supabase credentials:

```env
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## Step 3: Manual Testing

### Test 1: Project Sync ✅ (Already Implemented)

1. Start the Electron app: `npm run dev`
2. Create a new project or select an existing one
3. Check Supabase Dashboard → Table Editor → `project_states`
4. Verify the project appears in the table with correct data

**Expected Result:** New row with `external_id`, `name`, `path`, etc.

### Test 2: Roadmap Sync 🆕 (Just Implemented)

1. Navigate to the Roadmap section in the app
2. Create or update a roadmap:
   - Add a new feature
   - Update vision statement
   - Change phase information
3. Save the roadmap
4. Check Supabase Dashboard → Table Editor → `roadmap_states`
5. Verify the roadmap data appears/updates

**Expected Result:**
- New row with `external_id` (roadmap ID), `project_id`, `vision`, `features`, `phases`
- `updated_at` timestamp reflects latest save
- JSON data in `features` and `phases` columns matches your roadmap

**Check Console Logs:**
```javascript
// Should see:
[StateSyncService] Synced roadmap for project: {project-id}
```

### Test 3: Context Sync 🆕 (Just Implemented)

1. Navigate to Context/Project Index section
2. Click "Refresh Project Index" button
3. Wait for the analyzer to complete
4. Check Supabase Dashboard → Table Editor → `context_states`
5. Verify the context data appears/updates

**Expected Result:**
- New row with `external_id` (context-{project-id}), `project_id`
- `tech_stack` array contains detected technologies
- `file_structure`, `dependencies`, `configuration` contain JSON data
- `updated_at` timestamp reflects the refresh time

**Check Console Logs:**
```javascript
// Should see:
[project-context] Analyzer stdout: ...
[StateSyncService] Synced context for project: {project-id}
```

### Test 4: Task Sync ⚠️ (Needs Manual Trigger)

Tasks are only synced via the manual "Sync All" operation, not automatically:

1. Go to Settings → Supabase Configuration
2. Click "Sync All" or trigger a manual sync
3. Check Supabase Dashboard → Table Editor → `task_states`
4. Verify tasks appear

**Note:** Task auto-sync from IPC handlers is not currently implemented. This is by design for the current architecture.

## Step 4: Automated Verification

Create a simple SQL query to verify all syncs:

```sql
-- Verify all state syncs for a specific project
SELECT
  'project' as type,
  external_id,
  updated_at
FROM project_states
WHERE external_id = 'your-project-id'

UNION ALL

SELECT
  'task' as type,
  external_id,
  updated_at
FROM task_states
WHERE project_id = 'your-project-id'

UNION ALL

SELECT
  'roadmap' as type,
  external_id,
  updated_at
FROM roadmap_states
WHERE project_id = 'your-project-id'

UNION ALL

SELECT
  'context' as type,
  external_id,
  updated_at
FROM context_states
WHERE project_id = 'your-project-id'

ORDER BY type, updated_at DESC;
```

## Step 5: Error Handling Tests

Test error scenarios to verify graceful degradation:

### Test 5.1: Network Offline

1. Disconnect from internet
2. Update roadmap or refresh context
3. Verify:
   - ✅ Local operation succeeds
   - ✅ Console shows sync error (logged, not thrown)
   - ✅ App remains functional

**Expected Console Output:**
```
[Context Handler] Failed to sync context to Supabase: Network error
```

### Test 5.2: Invalid Credentials

1. Temporarily set invalid Supabase credentials in `.env`
2. Restart app
3. Update roadmap or refresh context
4. Verify:
   - ✅ Local operation succeeds
   - ✅ Console shows authentication error
   - ✅ App remains functional

## Success Criteria

✅ All 4 state tables exist in Supabase
✅ Projects sync automatically on create/update
✅ Roadmap syncs automatically on save
✅ Context syncs automatically on refresh
✅ Sync failures don't break local operations
✅ Console logs show successful sync messages
✅ Supabase tables contain correct data structure

## Troubleshooting

### Problem: Tables don't exist

**Solution:** Run migrations 003 and 004 in Supabase SQL Editor

### Problem: No data appearing in Supabase

**Check:**
1. Environment variables are correct
2. Supabase project is not paused
3. Console logs for sync errors
4. Network connectivity

### Problem: Console shows "Failed to sync"

**Check:**
1. Supabase credentials validity
2. Table permissions (RLS policies)
3. Network firewall/proxy settings

### Problem: Data syncs but is incomplete

**Check:**
1. TypeScript interfaces match SQL schema
2. Data transformation in sync methods
3. JSON serialization of complex objects

## Implementation Details

### Roadmap Sync Flow

```
User saves roadmap
  → roadmap-handlers.ts writes to local file
  → stateSyncService.syncRoadmap() called (non-blocking)
  → Supabase upsert to roadmap_states table
  → Success logged to console
```

### Context Sync Flow

```
User clicks "Refresh Index"
  → project-context-handlers.ts runs analyzer.py
  → analyzer generates project_index.json
  → Reads new index from file
  → stateSyncService.syncContext() called (non-blocking)
  → Supabase upsert to context_states table
  → Success logged to console
```

### Non-Blocking Pattern

Both syncs use this pattern for graceful degradation:

```typescript
stateSyncService.syncRoadmap(data, projectId).catch((error) => {
  console.error('[Handler] Failed to sync to Supabase:', error);
});
```

This ensures:
- Local operations always succeed
- Sync errors are logged, not thrown
- App remains functional offline

## Next Steps

After verifying all syncs work:

1. ✅ Test restore operations (load data from Supabase on app startup)
2. ✅ Test cross-device sync (update on device A, verify on device B)
3. ✅ Test conflict resolution (simultaneous updates from multiple devices)
4. ✅ Implement auto-sync for tasks (if desired)
5. ✅ Add sync status indicators in UI
6. ✅ Implement manual sync trigger button

## Files Modified

### New Files
- `apps/frontend/src/main/supabase/migrations/004_roadmap_context_sync.sql`

### Modified Files
- `apps/frontend/src/main/supabase/state-sync-service.ts` - Added syncRoadmap(), syncContext(), restore methods
- `apps/frontend/src/main/ipc-handlers/roadmap-handlers.ts` - Added roadmap sync call
- `apps/frontend/src/main/ipc-handlers/context/project-context-handlers.ts` - Added context sync call

### Bug Fixes (Merged Conflict Checking)
- `apps/frontend/src/main/ipc-handlers/task/worktree-handlers.ts` - Fixed timeout behavior
- `apps/frontend/src/renderer/components/task-detail/hooks/useTaskDetail.ts` - Fixed preview validation
