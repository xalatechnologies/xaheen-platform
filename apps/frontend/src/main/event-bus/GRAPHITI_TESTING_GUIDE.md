# Graphiti Integration Testing Guide

## Overview

The Graphiti integration creates a **semantic knowledge graph** from all project events. This guide shows how to test it and query for insights.

## Prerequisites

1. **Backend Graphiti is configured**:
   ```bash
   # In apps/backend/.env
   GRAPHITI_ENABLED=true
   ANTHROPIC_API_KEY=sk-ant-your-key  # Or OpenAI, Azure, etc.
   ```

2. **Frontend event bus is initialized**:
   - `initializeEventBus()` called in `main/index.ts`
   - `setupGraphitiSubscribers()` is active

3. **Python backend is running**:
   ```bash
   cd apps/backend
   python run.py --spec 001  # Or any spec
   ```

## How It Works

```
Event Flow:
Frontend Event → EventBus → Graphiti Subscriber → IPC → Backend Graphiti → Knowledge Graph

Example:
BMAD artifact approved
  ↓
EventBus emits 'bmad:artifact:approved'
  ↓
setupGraphitiSubscribers() handler receives event
  ↓
Calls graphiti.addNode() which uses IPC
  ↓
Backend Graphiti creates node in graph
  ↓
Node is queryable for future context
```

## Test Scenarios

### Scenario 1: BMAD Artifact Approval

**What to do:**
1. Create a BMAD artifact (PRD, architecture doc, etc.)
2. Approve the artifact in the UI

**What happens:**
```typescript
// Event emitted by BMAD integration
{
  type: 'bmad:artifact:approved',
  payload: {
    artifactId: 'prd-001',
    artifactType: 'prd',
    title: 'Add User Authentication',
    phase: 'planning',
    contentPreview: '...',
    approvedAt: '2025-12-26T10:30:00Z'
  }
}

// Graphiti subscriber creates node
await graphiti.addNode(projectPath, specId, {
  type: 'bmad_artifact',
  id: 'prd-001',
  properties: {
    artifactType: 'prd',
    title: 'Add User Authentication',
    phase: 'planning',
    createdAt: '2025-12-26T10:30:00Z'
  }
});

// And links it to project
await graphiti.addEdge(projectPath, specId, {
  type: 'part_of',
  sourceId: 'prd-001',
  targetId: 'my-project'
});
```

**Check backend logs:**
```bash
# Should see:
[GraphitiIntegration] Node added: bmad_artifact prd-001
[Graphiti] Created node: bmad_artifact (id: prd-001)
[Graphiti] Created edge: prd-001 → my-project (type: part_of)
```

---

### Scenario 2: Agent Session Execution

**What to do:**
1. Run an agent task: `python run.py --spec 001`
2. Let the agent complete (or fail)

**What happens:**

**When session starts:**
```typescript
// Event from agent-manager.ts
{
  type: 'agent:session:started',
  payload: {
    sessionId: 'session-abc123',
    agentType: 'coder',
    specId: '001',
    startedAt: '2025-12-26T10:35:00Z'
  }
}

// Graphiti creates session node
await graphiti.addNode(projectPath, '001', {
  type: 'agent_session',
  id: 'session-abc123',
  properties: {
    agentType: 'coder',
    specId: '001',
    startedAt: '2025-12-26T10:35:00Z'
  }
});

// Links to spec
await graphiti.addEdge(projectPath, '001', {
  type: 'implements',
  sourceId: 'session-abc123',
  targetId: '001'
});
```

**When session ends (success):**
```typescript
{
  type: 'agent:session:ended',
  payload: {
    sessionId: 'session-abc123',
    agentType: 'coder',
    success: true,
    duration: 45000,  // 45 seconds
    summary: 'Implemented authentication middleware'
  }
}

// Graphiti adds insight
await graphiti.addSessionInsight(projectPath, '001', {
  sessionId: 'session-abc123',
  category: 'pattern',
  insight: 'coder sessions typically complete in 45.0s',
  context: { agentType: 'coder', duration: 45000, success: true }
});
```

**Check backend logs:**
```bash
[GraphitiIntegration] Created agent session node: coder (session-abc123)
[Graphiti] Node created: agent_session (session-abc123)
[Graphiti] Edge created: session-abc123 → 001 (implements)
[GraphitiIntegration] Added agent session insights: coder - Success
[Graphiti] Insight added: pattern - "coder sessions typically complete in 45.0s"
```

---

### Scenario 3: Agent Subtask Completion

**What to do:**
1. Run agent with multiple subtasks
2. Watch as subtasks complete

**What happens:**
```typescript
{
  type: 'agent:subtask:completed',
  payload: {
    subtaskId: 'subtask-001',
    sessionId: 'session-abc123',
    description: 'Implement login endpoint',
    result: 'Created /api/auth/login with JWT token generation',
    duration: 8500
  }
}

// Graphiti captures best practice
await graphiti.addSessionInsight(projectPath, '001', {
  sessionId: 'session-abc123',
  category: 'best_practice',
  insight: 'Subtask "Implement login endpoint" completed successfully with approach: Created /api/auth/login with JWT token generation',
  context: {
    subtaskId: 'subtask-001',
    description: 'Implement login endpoint',
    duration: 8500,
    result: 'Created /api/auth/login with JWT token generation'
  }
});
```

**Check backend logs:**
```bash
[GraphitiIntegration] Added subtask completion: Implement login endpoint
[Graphiti] Insight added: best_practice - "Subtask completed with JWT approach"
```

---

### Scenario 4: Subagent Spawning

**What to do:**
1. Run a complex spec that requires parallel work
2. Agent will spawn subagents

**What happens:**
```typescript
{
  type: 'agent:subagent:spawned',
  payload: {
    parentSessionId: 'session-abc123',
    childSessionId: 'session-xyz789',
    parentType: 'coder',
    childType: 'qa',
    reason: 'Parallel QA validation while implementing next feature'
  }
}

// Graphiti creates subagent node
await graphiti.addNode(projectPath, '001', {
  type: 'agent_session',
  id: 'session-xyz789',
  properties: {
    agentType: 'qa',
    isSubagent: true,
    parentSessionId: 'session-abc123',
    reason: 'Parallel QA validation'
  }
});

// Links child to parent
await graphiti.addEdge(projectPath, '001', {
  type: 'spawned_by',
  sourceId: 'session-xyz789',
  targetId: 'session-abc123',
  properties: { reason: 'Parallel QA validation' }
});

// Tracks delegation pattern
await graphiti.addSessionInsight(projectPath, '001', {
  sessionId: 'session-abc123',
  category: 'pattern',
  insight: 'coder agents typically spawn qa subagents for: Parallel QA validation',
  context: { parentType: 'coder', childType: 'qa', reason: 'Parallel QA validation' }
});
```

**Check backend logs:**
```bash
[GraphitiIntegration] Tracked subagent spawn: coder → qa
[Graphiti] Node created: agent_session (session-xyz789, subagent=true)
[Graphiti] Edge created: session-xyz789 → session-abc123 (spawned_by)
[Graphiti] Insight added: pattern - "coder spawns qa for parallel validation"
```

---

## Querying Graphiti Insights

Once you have events flowing, you can query the knowledge graph. Here are example queries:

### Query 1: What Patterns Have Emerged?

**Backend Python code:**
```python
from integrations.graphiti.memory import get_graphiti_memory

memory = get_graphiti_memory(spec_dir, project_dir)

# Query for patterns
patterns = memory.search("What patterns emerge from agent sessions?")
print(patterns)

# Example output:
# - "coder sessions typically complete in 45.0s"
# - "coder agents typically spawn qa subagents for parallel validation"
# - "PRD artifacts typically transition from draft to review in 12 hours"
```

### Query 2: What Causes Failures?

```python
# Query for gotchas (failure patterns)
insights = memory.search("What causes agent failures?")

# Example output:
# - "coder session failed: API rate limit exceeded"
# - "qa session failed: Test fixtures not found in worktree"
# - "planner session failed: Spec file format invalid"
```

### Query 3: Best Practices for a Task

```python
# Query for best practices
practices = memory.search("How should I implement authentication?")

# Example output:
# - "Subtask 'Implement login endpoint' used JWT token generation"
# - "Subtask 'Add auth middleware' used express-jwt library"
# - "PRD artifact for auth typically includes OAuth2 section"
```

### Query 4: Project Timeline

```python
# Get all BMAD artifacts created for this project
artifacts = memory.query_nodes(type='bmad_artifact', project_id='my-project')

# Example output:
# [
#   { id: 'prd-001', title: 'Add Authentication', phase: 'planning', createdAt: '...' },
#   { id: 'arch-002', title: 'Database Schema', phase: 'planning', createdAt: '...' },
#   { id: 'tech-003', title: 'API Endpoints', phase: 'planning', createdAt: '...' }
# ]
```

### Query 5: Agent Performance Analytics

```python
# Get all coder sessions and calculate average duration
sessions = memory.query_nodes(type='agent_session', properties={'agentType': 'coder'})

durations = [s.insights.get('duration', 0) for s in sessions]
avg_duration = sum(durations) / len(durations)

print(f"Average coder session: {avg_duration/1000:.1f}s")
print(f"Total sessions: {len(sessions)}")
print(f"Success rate: {sum(1 for s in sessions if s.insights.get('success', False)) / len(sessions) * 100:.1f}%")
```

---

## Debugging Graphiti Integration

### Check if Graphiti is Receiving Events

**1. Enable debug logging in backend:**
```bash
# In apps/backend/.env
DEBUG=graphiti:*
```

**2. Run an agent session and watch logs:**
```bash
cd apps/backend
python run.py --spec 001 2>&1 | grep -i graphiti
```

**Expected output:**
```
[Graphiti] Memory initialized for spec: 001
[Graphiti] Node created: agent_session (session-abc123)
[Graphiti] Edge created: session-abc123 → 001 (implements)
[Graphiti] Insight added: pattern - "coder sessions typically complete in 45.0s"
```

### Check Frontend IPC Communication

**1. Open DevTools in Electron app**

**2. Run this in console:**
```javascript
// Test Graphiti IPC handlers
const result = await window.electronAPI.eventBus.graphitiAddNode({
  projectPath: '/path/to/project',
  specId: '001',
  node: {
    type: 'test_node',
    id: 'test-123',
    properties: { test: true }
  }
});

console.log('Graphiti IPC result:', result);
```

**Expected output:**
```javascript
{
  success: true
}
```

### Verify Event Flow

**1. Create a test event:**
```typescript
// In EventDebugPanel or any React component
const testGraphitiIntegration = async () => {
  const bus = window.electronAPI.eventBus;
  
  // Emit a BMAD artifact approval event
  // This should trigger Graphiti subscriber
  console.log('Emitting test event...');
  
  // Check debug panel to see if event was logged
  // Check backend logs to see if Graphiti node was created
};
```

**2. Watch the event flow in EventDebugPanel:**
- Open EventDebugPanel
- Filter for `bmad:artifact:approved` events
- Approve an artifact
- See the event appear in real-time
- Check backend logs for Graphiti node creation

---

## Frontend Testing (Without Backend)

Since the Graphiti integration uses IPC to communicate with the Python backend, you can test the frontend portion independently:

### 1. Mock IPC Handlers

Create `apps/frontend/src/main/event-bus/__tests__/graphiti.test.ts`:

```typescript
import { getGraphitiIntegration } from '../integrations/graphiti-integration';

describe('Graphiti Integration', () => {
  it('should create nodes via IPC', async () => {
    const graphiti = getGraphitiIntegration();
    
    // This will log to console (no actual backend)
    await graphiti.addNode('/project', '001', {
      type: 'test_node',
      id: 'test-123',
      properties: { test: true }
    });
    
    // Check console logs for IPC invocation
    // [GraphitiIntegration] Would invoke: graphiti:add-node
  });
  
  it('should create edges via IPC', async () => {
    const graphiti = getGraphitiIntegration();
    
    await graphiti.addEdge('/project', '001', {
      type: 'test_edge',
      sourceId: 'node-1',
      targetId: 'node-2'
    });
    
    // Check console logs
  });
  
  it('should add session insights', async () => {
    const graphiti = getGraphitiIntegration();
    
    await graphiti.addSessionInsight('/project', '001', {
      sessionId: 'session-123',
      category: 'pattern',
      insight: 'Test pattern'
    });
    
    // Check console logs
  });
});
```

### 2. Test Event Subscribers

```typescript
import { getEventBus } from '../event-bus';

describe('Graphiti Subscribers', () => {
  it('should handle BMAD artifact approval', async () => {
    const bus = getEventBus();
    
    // Emit test event
    await bus.emit({
      type: 'bmad:artifact:approved',
      source: 'test',
      projectId: 'test-project',
      payload: {
        artifactId: 'test-001',
        specId: '001',
        artifactType: 'prd',
        title: 'Test Artifact',
        phase: 'planning',
        contentPreview: 'Test content',
        approvedAt: new Date().toISOString()
      }
    });
    
    // Check console logs for:
    // [EventBus] Added BMAD artifact to Graphiti: prd - Test Artifact
    // [GraphitiIntegration] Would invoke: graphiti:add-node
  });
});
```

---

## Production Usage

Once you've verified the integration works:

### 1. Monitor Graphiti Growth

Create a simple dashboard query:

```python
# In apps/backend, create a monitoring script
from integrations.graphiti.memory import get_graphiti_memory

memory = get_graphiti_memory(spec_dir, project_dir)

# Get node count by type
stats = memory.get_statistics()
print("Graphiti Knowledge Graph Stats:")
print(f"  Total Nodes: {stats['node_count']}")
print(f"  Total Edges: {stats['edge_count']}")
print(f"  Insights: {stats['insight_count']}")

# Get insights by category
patterns = memory.query_insights(category='pattern')
gotchas = memory.query_insights(category='gotcha')
practices = memory.query_insights(category='best_practice')

print(f"\nInsight Breakdown:")
print(f"  Patterns: {len(patterns)}")
print(f"  Gotchas: {len(gotchas)}")
print(f"  Best Practices: {len(practices)}")
```

### 2. Export Knowledge for Analysis

```python
# Export the entire graph
graph_json = memory.export_graph()
with open('knowledge-graph.json', 'w') as f:
    f.write(graph_json)
```

### 3. Query Before Starting New Work

```python
# Before starting a new authentication feature
context = memory.get_context_for_session("Implementing user authentication")

# This will retrieve:
# - Past authentication-related artifacts
# - Previous auth implementation patterns
# - Known gotchas (e.g., "Remember to hash passwords with bcrypt")
# - Best practices (e.g., "Use JWT for stateless auth")
```

---

## Troubleshooting

### Issue: "Graphiti nodes not being created"

**Check:**
1. Backend `.env` has `GRAPHITI_ENABLED=true`
2. Backend Graphiti is initialized (check startup logs)
3. Frontend IPC handlers are registered (check console: `[EventBus] Event replay handlers registered`)
4. Events are being emitted (check EventDebugPanel)

### Issue: "IPC handler not found"

**Fix:**
1. Ensure `setupGraphitiIPC()` is called in `main/index.ts`
2. Restart Electron app
3. Check preload script includes Graphiti IPC methods

### Issue: "Insights not useful"

**Solution:**
- Graphiti learns from data - run more sessions!
- Minimum ~10 sessions needed for meaningful patterns
- Query with specific context: "How do coder agents typically handle auth?"

---

## Next Steps

1. **Run 5-10 agent sessions** to build initial knowledge graph
2. **Query for patterns** using backend Python scripts
3. **Monitor insight growth** in Graphiti database
4. **Use insights in agent prompts** for better context

The more events flow through the system, the smarter Graphiti becomes! 🧠
