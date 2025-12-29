/**
 * Practical Integration Example
 *
 * This shows how to integrate the event bus with existing IPC handlers
 * WITHOUT breaking any existing functionality.
 */

import { ipcMain, type BrowserWindow } from 'electron';
import { randomUUID } from 'crypto';
import { getEventBus } from './event-bus';
import { getKBIntegration } from './integrations/kb-integration';
import { getGraphitiIntegration } from './integrations/graphiti-integration';
import { getEventReplayService } from './event-replay';
import type { Event } from './types';
import { createSupabaseAdapter } from './adapters/supabase-adapter';
import { createLinearAdapter } from './adapters/linear-adapter';
import { createGitHubAdapter } from './adapters/github-adapter';
import { createSlackAdapter } from './adapters/slack-adapter';
import { createDiscordAdapter } from './adapters/discord-adapter';
import { stateSyncService } from '../supabase/state-sync-service';

/**
 * Step 1: Initialize Event Bus in Main Process
 * Add this to your main/index.ts
 */
export function initializeEventBus(getMainWindow?: () => BrowserWindow | null): void {
  const bus = getEventBus();

  // Setup event logging for dashboard
  bus.onInternal((internalEvent) => {
    // Forward to renderer for monitoring dashboard
    const mainWindow = getMainWindow?.();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('eventbus:event-logged', {
        id: randomUUID(),
        type: internalEvent.type,
        source: 'internal',
        timestamp: internalEvent.timestamp,
        status: 'success'
      });
    }
  });

  // Forward all events (not just internal) for comprehensive monitoring
  bus.on('*', (event) => {
    const mainWindow = getMainWindow?.();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('eventbus:event-logged', {
        id: event.id,
        type: event.type,
        source: event.source,
        timestamp: event.timestamp,
        status: 'success',
        payload: event.payload
      });

      // Also send updated metrics
      const metrics = bus.getAllMetrics();
      mainWindow.webContents.send('eventbus:metrics-updated', {
        events: metrics,
        local: { pending: 0, processing: 0 }, // TODO: Get from JobQueue
        cloud: { pending: 0, processing: 0 }  // TODO: Get from Supabase
      });
    }
  });

  // Setup core subscribers
  setupKBSubscribers();
  setupGraphitiSubscribers();
  setupBMADSubscribers();
  setupAgentSubscribers();

  // Initialize service adapters
  initializeServiceAdapters();

  // Setup event replay handlers for debugging
  setupEventReplayHandlers();
}

/**
 * Initialize external service adapters
 */
async function initializeServiceAdapters(): Promise<void> {
  // Supabase adapter (uses existing stateSyncService client)
  try {
    const supabaseClient = (stateSyncService as unknown as { client?: unknown }).client;
    if (supabaseClient) {
      await createSupabaseAdapter(supabaseClient as unknown as import('@supabase/supabase-js').SupabaseClient);
      console.warn('[EventBus] ✓ Supabase adapter initialized');
    }
  } catch (error) {
    console.warn('[EventBus] Supabase adapter not available:', error);
  }

  // Linear adapter (reads from env)
  try {
    await createLinearAdapter({
      apiKey: process.env.LINEAR_API_KEY,
      teamId: process.env.LINEAR_TEAM_ID,
      enabled: !!process.env.LINEAR_API_KEY
    });
    if (process.env.LINEAR_API_KEY) {
      console.warn('[EventBus] ✓ Linear adapter initialized');
    }
  } catch (error) {
    console.warn('[EventBus] Linear adapter not available:', error);
  }

  // GitHub adapter (reads from env)
  try {
    await createGitHubAdapter({
      token: process.env.GITHUB_TOKEN,
      owner: process.env.GITHUB_OWNER,
      repo: process.env.GITHUB_REPO,
      enabled: !!process.env.GITHUB_TOKEN
    });
    if (process.env.GITHUB_TOKEN) {
      console.warn('[EventBus] ✓ GitHub adapter initialized');
    }
  } catch (error) {
    console.warn('[EventBus] GitHub adapter not available:', error);
  }

  // Slack adapter (reads from env)
  try {
    await createSlackAdapter({
      webhookUrl: process.env.SLACK_WEBHOOK_URL,
      channel: process.env.SLACK_CHANNEL,
      enabled: !!process.env.SLACK_WEBHOOK_URL
    });
    if (process.env.SLACK_WEBHOOK_URL) {
      console.warn('[EventBus] ✓ Slack adapter initialized');
    }
  } catch (error) {
    console.warn('[EventBus] Slack adapter not available:', error);
  }

  // Discord adapter (reads from env)
  try {
    await createDiscordAdapter({
      webhookUrl: process.env.DISCORD_WEBHOOK_URL,
      enabled: !!process.env.DISCORD_WEBHOOK_URL
    });
    if (process.env.DISCORD_WEBHOOK_URL) {
      console.warn('[EventBus] ✓ Discord adapter initialized');
    }
  } catch (error) {
    console.warn('[EventBus] Discord adapter not available:', error);
  }
}

/**
 * Step 2: Setup KB Event Subscribers
 */
function setupKBSubscribers(): void {
  const bus = getEventBus();

  // When document is created → trigger AI summarization
  bus.on('kb:document:created', async (event) => {
    if (event.type !== 'kb:document:created') return;

    const { documentId, content, size } = event.payload;

    // Only summarize if document is large enough
    if (size > 1000) {
      // This would integrate with existing AI summarizer
      // For now, log the intent
      console.log(`[EventBus] Would summarize document: ${documentId} (${size} bytes)`);

      // In production:
      // const summary = await summarizeDocument(content);
      // await bus.emit({
      //   type: 'kb:document:summary_generated',
      //   source: 'ai-summarizer',
      //   projectId: event.projectId,
      //   payload: { documentId, summary }
      // });
    }
  });

  // When summary is generated → update KB
  bus.on('kb:document:summary_generated', async (event) => {
    if (event.type !== 'kb:document:summary_generated') return;

    console.log(`[EventBus] Summary generated for: ${event.payload.documentId}`);

    // Update KB with summary
    // await updateKBDocumentSummary(event.payload.documentId, event.payload.summary);
  });
}

/**
 * Step 3: Setup Graphiti Integration
 */
function setupGraphitiSubscribers(): void {
  const bus = getEventBus();
  const graphiti = getGraphitiIntegration();

  // When document summary is generated → Extract semantic nodes
  bus.on('kb:document:summary_generated', async (event) => {
    if (event.type !== 'kb:document:summary_generated') return;

    const { documentId, summary } = event.payload;

    // Add document as a knowledge node
    await graphiti.addNode(event.projectId, '', {
      type: 'kb_document',
      id: documentId,
      properties: {
        summary: summary.summary,
        keyPoints: summary.keyPoints || [],
        tags: summary.tags || []
      },
      content: summary.summary
    });

    // Link document to project
    await graphiti.addEdge(event.projectId, '', {
      type: 'belongs_to',
      sourceId: documentId,
      targetId: event.projectId
    });

    console.log(`[EventBus] Added KB document to Graphiti: ${documentId}`);
  });

  // When BMAD artifact is created → Add to knowledge graph
  bus.on('bmad:artifact:created', async (event) => {
    if (event.type !== 'bmad:artifact:created') return;

    const { artifactId, artifactType, title, phase } = event.payload;

    // Add artifact as a node
    await graphiti.addNode(event.projectId, event.payload.specId || '', {
      type: 'bmad_artifact',
      id: artifactId,
      properties: {
        artifactType,
        title,
        phase,
        createdAt: new Date().toISOString()
      }
    });

    // Link to project
    await graphiti.addEdge(event.projectId, event.payload.specId || '', {
      type: 'part_of',
      sourceId: artifactId,
      targetId: event.projectId
    });

    console.log(`[EventBus] Added BMAD artifact to Graphiti: ${artifactType} - ${title}`);
  });

  // When artifact status changes → Track patterns
  bus.on('bmad:artifact:status-changed', async (event) => {
    if (event.type !== 'bmad:artifact:status-changed') return;

    const { artifactId, previousStatus, newStatus, artifactType, duration } = event.payload;

    // Add status transition insight
    await graphiti.addSessionInsight(event.projectId, event.payload.specId || '', {
      sessionId: artifactId,
      category: 'pattern',
      insight: `${artifactType} artifacts typically transition from ${previousStatus} to ${newStatus}${duration ? ` in ${duration}ms` : ''}`,
      context: {
        artifactType,
        previousStatus,
        newStatus,
        duration
      }
    });

    console.log(`[EventBus] Tracked BMAD status transition in Graphiti: ${previousStatus} → ${newStatus}`);
  });

  // When agent session starts → Create session node
  bus.on('agent:session:started', async (event) => {
    if (event.type !== 'agent:session:started') return;

    const { sessionId, agentType, specId } = event.payload;

    // Add session node
    await graphiti.addNode(event.projectId, specId, {
      type: 'agent_session',
      id: sessionId,
      properties: {
        agentType,
        specId,
        startedAt: new Date().toISOString()
      }
    });

    // Link session to spec
    if (specId) {
      await graphiti.addEdge(event.projectId, specId, {
        type: 'implements',
        sourceId: sessionId,
        targetId: specId
      });
    }

    console.log(`[EventBus] Created agent session node in Graphiti: ${agentType} (${sessionId})`);
  });

  // When agent session ends → Update node and extract insights
  bus.on('agent:session:ended', async (event) => {
    if (event.type !== 'agent:session:ended') return;

    const { sessionId, agentType, success, duration, summary, error } = event.payload;

    // Add completion insight
    if (success) {
      await graphiti.addSessionInsight(event.projectId, event.payload.specId || '', {
        sessionId,
        category: 'pattern',
        insight: `${agentType} sessions typically complete in ${(duration / 1000).toFixed(1)}s`,
        context: {
          agentType,
          duration,
          success: true
        }
      });
    } else {
      // Track failure pattern
      await graphiti.addSessionInsight(event.projectId, event.payload.specId || '', {
        sessionId,
        category: 'gotcha',
        insight: `${agentType} session failed: ${error}`,
        context: {
          agentType,
          error,
          success: false
        }
      });
    }

    console.log(`[EventBus] Added agent session insights to Graphiti: ${agentType} - ${success ? 'Success' : 'Failed'}`);
  });

  // When subtask completes → Track implementation patterns
  bus.on('agent:subtask:completed', async (event) => {
    if (event.type !== 'agent:subtask:completed') return;

    const { subtaskId, description, result, duration } = event.payload;

    // Add subtask insight
    await graphiti.addSessionInsight(event.projectId, event.payload.sessionId || '', {
      sessionId: event.payload.sessionId || '',
      category: 'best_practice',
      insight: `Subtask "${description}" completed successfully with approach: ${result}`,
      context: {
        subtaskId,
        description,
        duration,
        result
      }
    });

    console.log(`[EventBus] Added subtask completion to Graphiti: ${description}`);
  });

  // When subagent spawns → Track delegation patterns
  bus.on('agent:subagent:spawned', async (event) => {
    if (event.type !== 'agent:subagent:spawned') return;

    const { parentSessionId, childSessionId, parentType, childType, reason } = event.payload;

    // Create subagent node
    await graphiti.addNode(event.projectId, event.payload.specId || '', {
      type: 'agent_session',
      id: childSessionId,
      properties: {
        agentType: childType,
        isSubagent: true,
        parentSessionId,
        reason
      }
    });

    // Link child to parent
    await graphiti.addEdge(event.projectId, event.payload.specId || '', {
      type: 'spawned_by',
      sourceId: childSessionId,
      targetId: parentSessionId,
      properties: {
        reason
      }
    });

    // Track delegation pattern
    await graphiti.addSessionInsight(event.projectId, event.payload.specId || '', {
      sessionId: parentSessionId,
      category: 'pattern',
      insight: `${parentType} agents typically spawn ${childType} subagents for: ${reason}`,
      context: {
        parentType,
        childType,
        reason
      }
    });

    console.log(`[EventBus] Tracked subagent spawn in Graphiti: ${parentType} → ${childType}`);
  });
}

/**
 * Step 4: Setup BMAD Event Subscribers
 */
function setupBMADSubscribers(): void {
  const bus = getEventBus();

  // When artifact is approved → Linear/GitHub adapters create issues
  bus.on('bmad:artifact:approved', async (event) => {
    if (event.type !== 'bmad:artifact:approved') return;

    const { artifactId, artifactType, title, contentPreview, phase } = event.payload;

    console.log(
      `[EventBus] BMAD artifact approved: ${artifactType} - ${title} (${artifactId})`
    );

    // The Linear and GitHub adapters will automatically handle this event
    // They'll create issues with the contentPreview and metadata

    // Example of what adapters will do:
    // - LinearAdapter: Create issue with title, contentPreview, labels=[bmad, artifactType]
    // - GitHubAdapter: Create issue with detailed description from contentPreview
    // - SupabaseAdapter: Backup the approval event to cloud
  });

  // When artifact is created → Add to Graphiti knowledge graph
  bus.on('bmad:artifact:created', async (event) => {
    if (event.type !== 'bmad:artifact:created') return;

    const { artifactId, artifactType, title, phase } = event.payload;

    console.log(`[EventBus] BMAD artifact created: ${artifactType} - ${title}`);

    // In production, add to Graphiti:
    // const graphiti = getGraphitiMemory(specDir, projectDir);
    // await graphiti.addNode({
    //   type: 'bmad_artifact',
    //   id: artifactId,
    //   properties: { artifactType, title, phase },
    //   relations: [{ type: 'part_of', targetId: projectId }]
    // });
  });

  // When artifact status changes → Track in memory
  bus.on('bmad:artifact:status-changed', async (event) => {
    if (event.type !== 'bmad:artifact:status-changed') return;

    const { artifactId, previousStatus, newStatus, artifactType } = event.payload;

    console.log(
      `[EventBus] BMAD status changed: ${artifactType} ${previousStatus} → ${newStatus}`
    );

    // Track status transitions in Graphiti for pattern learning:
    // "PRD artifacts typically go draft → review → approved in 2 days"
    // "Architecture docs often require multiple review cycles"
  });

  // When artifact is generated → Track AI usage metrics
  bus.on('bmad:artifact:generated', async (event) => {
    if (event.type !== 'bmad:artifact:generated') return;

    const { artifactType, contentLength, usedAI } = event.payload;

    console.log(
      `[EventBus] BMAD artifact generated via AI: ${artifactType} (${contentLength} chars)`
    );

    // Track AI generation metrics
    // Useful for understanding which artifact types require the most AI assistance
  });
}

/**
 * Step 5: Setup Agent Event Subscribers
 */
function setupAgentSubscribers(): void {
  const bus = getEventBus();

  // When agent session starts → Track in Graphiti for analytics
  bus.on('agent:session:started', async (event) => {
    if (event.type !== 'agent:session:started') return;

    const { sessionId, agentType, specId } = event.payload;

    console.log(`[EventBus] Agent session started: ${agentType} (${sessionId})`);

    // Track in Graphiti for performance analytics:
    // "Planner agents typically take 5-10 minutes for medium specs"
    // "Coder agents spawn 2-3 subagents on average for parallel work"
  });

  // When subtask completes → Update Linear/GitHub with progress
  bus.on('agent:subtask:completed', async (event) => {
    if (event.type !== 'agent:subtask:completed') return;

    const { subtaskId, description, result, duration } = event.payload;

    console.log(
      `[EventBus] Agent subtask completed: ${description} (${duration}ms)`
    );

    // Linear/GitHub adapters can comment on related issues:
    // "✅ Subtask completed: Implement authentication middleware (5.2s)"
    // This provides real-time progress visibility in project management tools
  });

  // When subtask fails → Alert and track for retry/escalation
  bus.on('agent:subtask:failed', async (event) => {
    if (event.type !== 'agent:subtask:failed') return;

    const { subtaskId, description, error } = event.payload;

    console.error(`[EventBus] Agent subtask failed: ${description} - ${error}`);

    // Could trigger:
    // - Linear issue creation for failed subtasks
    // - Slack notification to team
    // - Automatic retry queue
    // - Pattern learning: "This type of task often fails due to X"
  });

  // When subagent spawns → Track parallel work patterns
  bus.on('agent:subagent:spawned', async (event) => {
    if (event.type !== 'agent:subagent:spawned') return;

    const { parentType, childType } = event.payload;

    console.log(`[EventBus] Subagent spawned: ${parentType} → ${childType}`);

    // Analytics: Understanding when agents delegate work
    // "Coder agents spawn QA subagents 80% of the time"
    // "Complex features average 3.5 subagent levels deep"
  });

  // When progress updates → Real-time dashboard updates
  bus.on('agent:progress:updated', async (event) => {
    if (event.type !== 'agent:progress:updated') return;

    const { completed, total, percentage, currentTask } = event.payload;

    console.log(
      `[EventBus] Agent progress: ${completed}/${total} (${percentage}%) - ${currentTask}`
    );

    // Update Linear/GitHub issue descriptions with progress bars
    // Update dashboard with real-time completion percentage
  });

  // When agent session ends → Record metrics and outcomes
  bus.on('agent:session:ended', async (event) => {
    if (event.type !== 'agent:session:ended') return;

    const { agentType, success, duration, summary, error } = event.payload;

    console.log(
      `[EventBus] Agent session ended: ${agentType} - ${success ? 'success' : 'failed'} (${duration}ms)`
    );

    // Record in Graphiti:
    // - Success rate per agent type
    // - Average execution time
    // - Common failure patterns
    // - Spec complexity vs. execution time correlation
  });
}

/**
 * Note: Supabase sync is now handled by SupabaseAdapter (see initializeServiceAdapters)
 * The adapter automatically syncs all events to Supabase for cloud backup
 */

/**
 * Step 5: Enhance Existing IPC Handlers (NON-BREAKING)
 *
 * Example: Enhance the KB document save handler
 */
export function enhanceKBHandlers(): void {
  const kbInt = getKBIntegration();

  // Example: Wrap existing kb:save-document handler
  ipcMain.handle('kb:save-document:enhanced', async (_, { projectPath, category, name, content }) => {
    try {
      // Create document ID
      const documentId = `${category}-${name}-${Date.now()}`;

      // Use KB integration (which emits events + calls original function)
      await kbInt.createDocument(
        {
          id: documentId,
          category,
          name,
          content,
          size: new Blob([content]).size,
          projectId: projectPath
        },
        async (doc) => {
          // Call your existing KB save function here
          // For example:
          // await saveKBDocument(projectPath, doc.category, doc.name, doc.content);

          // Placeholder for demo:
          console.log(`[KB] Saving document: ${doc.name} in category: ${doc.category}`);
        }
      );

      return { success: true, documentId };
    } catch (error) {
      console.error('[KB] Save failed:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  // Add metrics handler for dashboard
  ipcMain.handle('eventbus:get-metrics', async () => {
    const bus = getEventBus();
    const metrics = bus.getAllMetrics();

    return {
      success: true,
      data: {
        events: metrics,
        local: { pending: 0, processing: 0 }, // TODO: Get from JobQueue
        cloud: { pending: 0, processing: 0 }  // TODO: Get from Supabase
      }
    };
  });
}

/**
 * Setup Event Replay IPC Handlers for debugging UI
 */
export function setupEventReplayHandlers(): void {
  const replay = getEventReplayService();

  // Get filtered events
  ipcMain.handle('eventbus:replay:filter', async (_, filter) => {
    try {
      const events = replay.filterEvents(filter);
      return { success: true, events };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Search events
  ipcMain.handle('eventbus:replay:search', async (_, query: string) => {
    try {
      const events = replay.search(query);
      return { success: true, events };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Replay events
  ipcMain.handle('eventbus:replay:replay', async (_, options) => {
    try {
      await replay.replay(options);
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Create snapshot
  ipcMain.handle('eventbus:replay:snapshot', async () => {
    try {
      const snapshot = replay.createSnapshot();
      return { success: true, snapshot };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Restore snapshot
  ipcMain.handle('eventbus:replay:restore', async (_, snapshot) => {
    try {
      replay.restoreSnapshot(snapshot);
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Export events
  ipcMain.handle('eventbus:replay:export', async (_, filter) => {
    try {
      const json = replay.exportEvents(filter);
      return { success: true, json };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Get statistics
  ipcMain.handle('eventbus:replay:stats', async () => {
    try {
      const stats = replay.getStatistics();
      return { success: true, stats };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // Clear history
  ipcMain.handle('eventbus:replay:clear', async () => {
    try {
      replay.clearHistory();
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  console.log('[EventBus] Event replay handlers registered');
}

/**
 * Step 6: MIGRATION STRATEGY (Gradual Adoption)
 *
 * You can migrate handlers one at a time:
 *
 * Week 1: Keep existing handlers, add event bus alongside
 * Week 2: Migrate KB handlers to emit events
 * Week 3: Add Graphiti subscribers
 * Week 4: Add external service integrations
 *
 * OLD HANDLER (still works):
 * ```typescript
 * ipcMain.handle('kb:save-document', async (_, { ... }) => {
 *   await saveKBDocument(...);
 *   return { success: true };
 * });
 * ```
 *
 * NEW HANDLER (with events):
 * ```typescript
 * ipcMain.handle('kb:save-document', async (_, { ... }) => {
 *   await kbInt.createDocument({ ... }, saveKBDocument);
 *   return { success: true };
 * });
 * ```
 *
 * Both work! Gradual migration. No breaking changes.
 */

/**
 * USAGE IN MAIN/INDEX.TS:
 *
 * ```typescript
 * import { initializeEventBus, enhanceKBHandlers } from './event-bus/integration-example';
 *
 * app.on('ready', () => {
 *   // Initialize event bus
 *   initializeEventBus();
 *
 *   // Enhance existing handlers
 *   enhanceKBHandlers();
 *
 *   // Your existing code...
 *   createWindow();
 * });
 * ```
 */
