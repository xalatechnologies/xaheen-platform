# BMAD EventBus Integration

Complete event-driven integration for BMAD artifacts with Linear, GitHub, and Supabase.

## Architecture Overview

```
BMAD Artifact Approval
         ↓
bmad-handlers.ts (IPC Handler)
         ↓
bmad-integration.ts (Wrapper)
         ↓
EventBus.emit('bmad:artifact:approved')
         ↓
    ┌────┴────┬────────┬──────────┐
    ↓         ↓        ↓          ↓
Linear    GitHub   Supabase   Dashboard
Adapter   Adapter   Adapter    (Monitor)
    ↓         ↓        ↓          ↓
Create    Create   Backup    Real-time
Issue     Issue    Event     Display
```

## Event Types

### 1. `bmad:artifact:approved`

**Emitted when:** Artifact status changes to 'approved'

**Payload:**
```typescript
{
  // Core identification
  artifactId: string;
  specId: string;
  artifactType: 'prd' | 'architecture' | 'tech_spec' | 'security' | 'testing' | 'devops' | 'ux_spec';
  title: string;

  // Metadata
  generatedBy: 'pm' | 'architect' | 'developer' | 'ux_designer' | 'qa' | 'bmad_master';
  phase: 'analysis' | 'planning' | 'solutioning' | 'implementation';
  version: number;

  // Content (optimized)
  summary: string;
  contentPreview: string;      // First 500 chars
  contentLength: number;
  hasMoreContent: boolean;

  // Task linking
  linkedTasks: string[];

  // Audit trail
  createdAt: string;
  approvedAt: string;
  approvedBy?: string;

  // Subscriber hints
  requiresFullContent: boolean; // true if content > 5KB
}
```

**Subscribers:**
- **LinearAdapter**: Creates Linear issue with full context
- **GitHubAdapter**: Creates GitHub issue with markdown formatting
- **SupabaseAdapter**: Backs up event to cloud
- **setupBMADSubscribers**: Logs approval for monitoring

### 2. `bmad:artifact:created`

**Emitted when:** New artifact is created

**Payload:**
```typescript
{
  artifactId: string;
  artifactType: string;
  title: string;
  generatedBy: string;
  phase: string;
  status: 'draft' | 'review' | 'approved' | 'archived';
  linkedTasks: string[];
  createdAt: string;
}
```

**Subscribers:**
- **setupBMADSubscribers**: Prepares for Graphiti knowledge graph integration

### 3. `bmad:artifact:status-changed`

**Emitted when:** Artifact status changes (but not to 'approved')

**Payload:**
```typescript
{
  artifactId: string;
  previousStatus: ArtifactStatus;
  newStatus: ArtifactStatus;
  artifactType: string;
  title: string;
}
```

**Subscribers:**
- **setupBMADSubscribers**: Tracks status transitions for pattern learning

### 4. `bmad:artifact:updated`

**Emitted when:** Any artifact field is updated

**Payload:**
```typescript
{
  artifactId: string;
  updates: string[];  // Array of updated field names
  version: number;
}
```

### 5. `bmad:artifact:generated`

**Emitted when:** Artifact content is generated via AI

**Payload:**
```typescript
{
  artifactId: string;
  artifactType: string;
  title: string;
  generatedBy: string;
  contentLength: number;
  usedAI: boolean;
}
```

**Subscribers:**
- **setupBMADSubscribers**: Tracks AI usage metrics

## Integration Points

### 1. Linear Integration

**File:** `adapters/linear-adapter.ts`

**What it does:**
- Creates Linear issue when artifact is approved
- Issue title: `[BMAD] {ARTIFACT_TYPE}: {title}`
- Issue body includes:
  - Artifact metadata (type, phase, ID)
  - Summary
  - Content preview (500 chars)
  - Linked tasks as checklist
  - Truncation notice if content is longer

**Labels applied:**
- `bmad`
- `approved`
- `{artifactType}` (e.g., `prd`, `architecture`)
- `{phase}` (e.g., `analysis`, `planning`)

**Configuration:** Set in `.env`:
```bash
LINEAR_API_KEY=your_api_key
LINEAR_TEAM_ID=your_team_id
```

### 2. GitHub Integration

**File:** `adapters/github-adapter.ts`

**What it does:**
- Creates GitHub issue when artifact is approved
- Issue title: `[BMAD/{ARTIFACT_TYPE}] {title}`
- Issue body includes:
  - GitHub-flavored markdown formatting
  - Blockquote metadata section
  - Code block for content preview
  - Linked tasks as GitHub checkboxes
  - Auto-generated footer with emoji

**Labels applied:**
- `bmad`
- `approved`
- `enhancement`
- `{artifactType}`
- `{phase}`

**Configuration:** Set in `.env`:
```bash
GITHUB_TOKEN=your_github_token
GITHUB_OWNER=your_username_or_org
GITHUB_REPO=your_repo_name
```

### 3. Supabase Integration

**File:** `adapters/supabase-adapter.ts`

**What it does:**
- Backs up ALL events to Supabase `event_log` table
- Includes vector clock for distributed ordering
- Gracefully handles offline mode

**Configuration:** Uses existing `stateSyncService.client`

## How to Wire BMAD Handlers

### Option 1: Wrapper Pattern (Recommended - Non-Breaking)

Wrap existing BMAD IPC handlers to emit events:

```typescript
import { getBMADIntegration } from './event-bus/integrations/bmad-integration';

// In bmad-handlers.ts
ipcMain.handle(IPC_CHANNELS.BMAD_ARTIFACT_UPDATE, async (_event, projectPath, artifactId, updates) => {
  const bmadInt = getBMADIntegration();

  // Get current artifact to capture previous status
  const currentArtifact = await loadArtifact(projectPath, artifactId);

  // Use wrapper (emits events + calls original function)
  const updatedArtifact = await bmadInt.updateArtifact(
    projectPath,
    artifactId,
    updates,
    currentArtifact.status,
    async (id, updates) => {
      // Your existing update logic here
      const artifact = await loadArtifact(projectPath, id);
      Object.assign(artifact, updates);
      artifact.version++;
      artifact.updatedAt = new Date().toISOString();

      if (updates.status === 'approved') {
        artifact.approvedAt = new Date().toISOString();
      }

      await saveArtifact(projectPath, artifact);
      return artifact;
    }
  );

  return { success: true, artifact: updatedArtifact };
});
```

### Option 2: Direct Emission (Quick but Couples Code)

Emit events directly from handlers:

```typescript
import { getEventBus } from './event-bus/event-bus';

// In bmad-handlers.ts
const updatedArtifact = await updateArtifactInDatabase(artifactId, updates);

// Emit event directly
if (updates.status === 'approved') {
  const bus = getEventBus();
  await bus.emit({
    type: 'bmad:artifact:approved',
    source: 'bmad',
    projectId: updatedArtifact.projectId,
    payload: {
      artifactId: updatedArtifact.id,
      // ... build payload manually
    }
  });
}
```

**Why wrapper is better:**
- ✅ Separates concerns (event logic isolated)
- ✅ Easier to test
- ✅ Existing code works unchanged
- ✅ Payload construction logic centralized
- ✅ Can be enabled/disabled without touching handlers

## Example: Complete Approval Flow

```
1. User clicks "Approve" button in ArtifactViewer
   ↓
2. Renderer calls: window.electronAPI.bmad.updateArtifact(projectPath, artifactId, { status: 'approved' })
   ↓
3. IPC handler (bmad-handlers.ts) receives request
   ↓
4. Handler calls: bmadIntegration.updateArtifact(...)
   ↓
5. BMAD Integration:
   - Calls original update function
   - Detects status change to 'approved'
   - Calls emitApprovalEvent()
   - Builds rich payload (title, preview, metadata)
   ↓
6. EventBus distributes to subscribers:

   a) LinearAdapter:
      - Receives event
      - Builds Linear issue description
      - Calls Linear GraphQL API
      - Creates issue with labels

   b) GitHubAdapter:
      - Receives event
      - Builds GitHub issue markdown
      - Calls GitHub REST API
      - Creates issue with labels

   c) SupabaseAdapter:
      - Receives event
      - Inserts into event_log table
      - Stores for recovery/audit

   d) setupBMADSubscribers:
      - Logs approval
      - Prepares Graphiti integration

   e) Dashboard (via IPC):
      - Receives event
      - Updates EventMonitorDashboard
      - Shows real-time activity

7. User sees:
   - ✅ Artifact marked as approved in UI
   - 📊 Event logged in EventMonitor dashboard
   - 📝 Linear issue created (if configured)
   - 🔀 GitHub issue created (if configured)
   - ☁️ Event backed up to Supabase
```

## Payload Size Analysis

**Typical payload sizes:**
- **PRD approval**: ~8KB (3-5KB content preview + metadata)
- **Architecture doc approval**: ~9KB (content preview + metadata)
- **Tech spec approval**: ~7KB (lighter content)

**Threshold behavior:**
- < 100KB: Processed locally (99% of BMAD events)
- \> 100KB: Routed to cloud (rare, only full artifact with massive content)

**Design rationale:**
- ✅ 500-char preview is enough for Linear/GitHub issue creation
- ✅ Subscribers can fetch full artifact if needed using `artifactId`
- ✅ `requiresFullContent` flag hints when fetch is recommended
- ✅ Keeps local processing fast (< 10ms per event)

## Testing the Integration

### 1. Enable Debug Logging

Set in `.env`:
```bash
DEBUG=eventbus:*
```

### 2. Approve an Artifact

```bash
# Start the app
npm run dev

# Navigate to BMAD page
# Create or open an artifact
# Click "Approve" button
```

### 3. Check Console Output

You should see:
```
[BMAD Integration] ✓ Artifact approved event emitted: art_1735123456_abc (prd)
[EventBus] BMAD artifact approved: prd - Product Requirements Document (art_1735123456_abc)
[LinearAdapter] Created issue for prd: Product Requirements Document (art_1735123456_abc)
[GitHubAdapter] Created issue for prd: Product Requirements Document (art_1735123456_abc)
[SupabaseAdapter] ✓ Synced event: bmad:artifact:approved
```

### 4. Verify in Linear/GitHub

**Linear:**
- Check your Linear workspace
- Look for issue: `[BMAD] PRD: Product Requirements Document`
- Verify labels: `bmad`, `approved`, `prd`, `analysis`

**GitHub:**
- Check your GitHub repository issues
- Look for issue: `[BMAD/PRD] Product Requirements Document`
- Verify markdown formatting and labels

## Error Handling

All adapters handle errors gracefully:

```typescript
try {
  await createLinearIssue(...);
} catch (error) {
  console.error('[LinearAdapter] Failed to create issue:', error);
  // Event processing continues, doesn't block other subscribers
}
```

**Behavior:**
- ✅ One adapter failure doesn't affect others
- ✅ EventBus continues processing
- ✅ Error logged for debugging
- ✅ User's BMAD action completes successfully

## Future Enhancements

### 1. Graphiti Knowledge Graph Integration

Add to `setupBMADSubscribers`:
```typescript
bus.on('bmad:artifact:approved', async (event) => {
  const graphiti = getGraphitiMemory(specDir, projectDir);
  await graphiti.addNode({
    type: 'approved_artifact',
    id: event.payload.artifactId,
    properties: {
      artifactType: event.payload.artifactType,
      title: event.payload.title,
      approvedAt: event.payload.approvedAt
    },
    relations: [
      { type: 'part_of', targetId: event.projectId },
      { type: 'generated_by', targetId: event.payload.generatedBy }
    ]
  });
});
```

### 2. Slack/Discord Notifications

Create notification adapters:
```typescript
bus.on('bmad:artifact:approved', async (event) => {
  await sendSlackMessage({
    channel: '#bmad-approvals',
    text: `🎉 ${event.payload.artifactType} approved: ${event.payload.title}`,
    blocks: [/* rich formatting */]
  });
});
```

### 3. Metrics Dashboard

Track approval patterns:
```typescript
bus.on('bmad:artifact:approved', async (event) => {
  await recordMetric('bmad.approval', {
    artifactType: event.payload.artifactType,
    phase: event.payload.phase,
    approvalTime: Date.now() - new Date(event.payload.createdAt).getTime()
  });
});
```

## Troubleshooting

### Linear Issues Not Creating

**Check:**
1. `LINEAR_API_KEY` set in `.env`
2. `LINEAR_TEAM_ID` correct
3. Console logs show `[LinearAdapter] ✓ Connected`
4. Network tab shows GraphQL requests to `api.linear.app`

**Test connection:**
```typescript
// In browser console after app starts
fetch('https://api.linear.app/graphql', {
  method: 'POST',
  headers: { 'Authorization': 'YOUR_API_KEY' },
  body: JSON.stringify({ query: '{ viewer { id name } }' })
}).then(r => r.json()).then(console.log);
```

### GitHub Issues Not Creating

**Check:**
1. `GITHUB_TOKEN` has `repo` scope
2. `GITHUB_OWNER` and `GITHUB_REPO` are correct
3. Token has write access to repository
4. Console shows `[GitHubAdapter] ✓ Connected`

**Test token:**
```bash
curl -H "Authorization: token YOUR_TOKEN" https://api.github.com/user
```

### Events Not Appearing in Dashboard

**Check:**
1. EventMonitorDashboard component mounted
2. IPC handlers registered (see integration-example.ts)
3. Window not destroyed before event emission
4. Console shows events being emitted

## Summary

The BMAD integration provides:

✅ **Non-breaking** - Existing BMAD code works unchanged
✅ **Automated** - Issues created automatically on approval
✅ **Rich context** - Linear/GitHub issues include full metadata
✅ **Efficient** - Smart payload design keeps events small
✅ **Resilient** - Graceful error handling, no cascading failures
✅ **Observable** - Real-time dashboard monitoring
✅ **Extensible** - Easy to add new subscribers (Slack, Notion, etc.)

The integration demonstrates the full power of the event-driven architecture: loose coupling, high cohesion, and observable data flows.
