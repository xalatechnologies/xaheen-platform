/**
 * Complete Workflow Example: Document Creation → AI Summary → Graphiti Integration
 *
 * This demonstrates the full event-driven architecture in action:
 * 1. User creates document → Event emitted
 * 2. EventBus routes to subscribers
 * 3. AI summarizer processes (cloud if large, local if small)
 * 4. Summary stored in KB
 * 5. Graphiti extracts semantic nodes
 * 6. Supabase backs up everything
 */

import { getEventBus } from '../event-bus';
import { createHybridQueue } from '../hybrid-queue';
import { getKBIntegration } from '../integrations/kb-integration';
import type { Event } from '../types';

/**
 * Setup: Initialize all subscribers
 */
export function setupDocumentWorkflow(projectId: string): void {
  const bus = getEventBus();
  const hybridQueue = createHybridQueue({
    webhookUrl: `http://localhost:${process.env.PORT || 3000}/webhook/job-complete`
  });

  // ============================================================================
  // STEP 1: Listen for document creation events
  // ============================================================================

  bus.on<Event>('kb:document:created', async (event) => {
    if (event.type !== 'kb:document:created') return;

    const { documentId, content, size } = event.payload;

    // Enqueue AI summarization job
    // HybridQueue decides: local (small doc) or cloud (large doc)
    const { jobId, location } = await hybridQueue.enqueue(
      'ai:summarize:document',
      {
        documentId,
        content,
        requiresAI: true
      },
      {
        priority: size > 100_000 ? 'high' : 'medium',
        projectId: event.projectId
      }
    );

    // Emit job queued event
    await bus.emit({
      type: 'kb:document:processing_started' as Event['type'],
      source: 'ai-processor',
      projectId: event.projectId,
      payload: {
        documentId,
        jobId,
        location
      }
    } as Omit<Event, 'id' | 'timestamp' | 'vectorClock'>);
  });

  // ============================================================================
  // STEP 2: When AI summary is generated, store it and update KB
  // ============================================================================

  bus.on<Event>('kb:document:summary_generated', async (event) => {
    if (event.type !== 'kb:document:summary_generated') return;

    const { documentId, summary } = event.payload;

    // Update KB with summary (existing KB functionality)
    // This would call the actual KB update function

    // Emit event for Graphiti to consume
    await bus.emit({
      type: 'graphiti:extract_from_summary' as Event['type'],
      source: 'kb',
      projectId: event.projectId,
      payload: {
        documentId,
        summary
      }
    } as Omit<Event, 'id' | 'timestamp' | 'vectorClock'>);

    // Emit event for Supabase backup
    await bus.emit({
      type: 'supabase:sync_document' as Event['type'],
      source: 'kb',
      projectId: event.projectId,
      payload: {
        documentId,
        summary
      }
    } as Omit<Event, 'id' | 'timestamp' | 'vectorClock'>);
  });

  // ============================================================================
  // STEP 3: Graphiti extracts semantic nodes from summary
  // ============================================================================

  bus.on('graphiti:*', async (event) => {
    // This would integrate with actual Graphiti system
    // For now, show the pattern:

    /*
    const graphiti = getGraphitiMemory(specDir, projectDir);

    await graphiti.addNode({
      type: 'document_summary',
      content: summary.summary,
      relations: [
        { target: documentId, type: 'summarizes' }
      ]
    });

    // Extract key concepts
    for (const concept of summary.relatedConcepts || []) {
      await graphiti.addNode({
        type: 'concept',
        content: concept,
        relations: [
          { target: documentId, type: 'mentioned_in' }
        ]
      });
    }
    */
  });

  // ============================================================================
  // STEP 4: Supabase sync subscriber
  // ============================================================================

  bus.on('supabase:*', async (event) => {
    // Sync to Supabase for cloud backup
    /*
    await supabase.from('kb_documents').upsert({
      id: event.payload.documentId,
      project_id: event.projectId,
      content: event.payload.content,
      summary: event.payload.summary,
      updated_at: event.timestamp
    });
    */
  });

  // ============================================================================
  // STEP 5: Cross-feature integration - Update Context
  // ============================================================================

  bus.on('kb:document:created', async (event) => {
    if (event.type !== 'kb:document:created') return;

    // Trigger context regeneration if document affects codebase understanding
    const isArchitecturalDoc = ['decisions', 'architecture', 'design'].includes(
      event.payload.category
    );

    if (isArchitecturalDoc) {
      await bus.emit({
        type: 'context:regenerate_requested' as Event['type'],
        source: 'kb',
        projectId: event.projectId,
        causedBy: event.id,
        payload: {
          reason: 'architectural_document_added',
          documentId: event.payload.documentId
        }
      } as Omit<Event, 'id' | 'timestamp' | 'vectorClock'>);
    }
  });
}

/**
 * Example: Create a document and watch the workflow
 */
export async function exampleCreateDocument(): Promise<void> {
  const kbInt = getKBIntegration();
  const bus = getEventBus();

  // Monitor all events (for demo purposes)
  bus.on('*', (event) => {
    // Event flow visualization
  });

  // Create a document
  await kbInt.createDocument(
    {
      id: 'doc-123',
      category: 'architecture',
      name: 'Authentication System Design',
      content: 'We will use JWT tokens with refresh token rotation...',
      size: 5000,
      projectId: 'proj-456'
    },
    async (doc) => {
      // This is where you'd call the actual KB save function
      // For now, just simulate success
    }
  );

  /**
   * EXPECTED EVENT FLOW:
   *
   * 1. kb:document:created
   *    ↓
   * 2. kb:document:processing_started (AI job queued)
   *    ↓
   * 3. [AI processing in cloud/local]
   *    ↓
   * 4. kb:document:summary_generated
   *    ↓
   * 5. graphiti:extract_from_summary
   *    ↓
   * 6. supabase:sync_document
   *    ↓
   * 7. context:regenerate_requested (if architectural doc)
   *
   * All happening automatically through event subscriptions!
   */
}

/**
 * INTEGRATION BENEFITS:
 *
 * 1. **Loose Coupling**: KB, AI, Graphiti, Supabase don't know about each other
 * 2. **Extensible**: Add new features by subscribing to events
 * 3. **Auditable**: Every action creates an event (full history)
 * 4. **Testable**: Mock events to test features in isolation
 * 5. **Observable**: Monitor event flow for debugging
 * 6. **Non-breaking**: Existing code continues to work
 */
