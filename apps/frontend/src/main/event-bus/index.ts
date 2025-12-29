/**
 * Event-Driven Integration System
 *
 * Main exports for the event bus architecture
 */

// Core system
export { EventBus, getEventBus, createEventBus } from './event-bus';
export { HybridJobQueue, createHybridQueue } from './hybrid-queue';

// Types
export type {
  Event,
  BaseEvent,
  EventHandler,
  EventSubscription,
  Job,
  JobPriority,
  JobStatus,
  VectorClock,
  ServiceAdapter,
  EventMetrics,
  JobMetrics,
  SystemHealth,
  // Specific event types
  KBDocumentCreatedEvent,
  KBDocumentUpdatedEvent,
  KBDocumentDeletedEvent,
  KBDocumentSummaryGeneratedEvent,
  BMADArtifactCreatedEvent,
  BMADArtifactApprovedEvent,
  LinearIssueCreatedEvent,
  LinearIssueUpdatedEvent,
  GitHubPROpenedEvent,
  GitHubPRMergedEvent,
  ContextIndexRegeneratedEvent,
  GraphitiNodeAddedEvent,
  AgentSubtaskCompletedEvent
} from './types';

// Integrations
export { KBIntegration, getKBIntegration } from './integrations/kb-integration';
export type { KBDocument, DocumentSummary } from './integrations/kb-integration';

// Examples
export { setupDocumentWorkflow, exampleCreateDocument } from './examples/document-workflow';

// Supabase
export { handleJobWebhook, setupJobWebhookHandler } from './supabase/edge-function-worker';
export type { JobWebhookPayload } from './supabase/edge-function-worker';

/**
 * QUICK START GUIDE:
 *
 * 1. Get the event bus:
 *    ```typescript
 *    import { getEventBus } from './event-bus';
 *    const bus = getEventBus();
 *    ```
 *
 * 2. Subscribe to events:
 *    ```typescript
 *    bus.on('kb:document:created', async (event) => {
 *      console.log('New document created:', event.payload);
 *    });
 *    ```
 *
 * 3. Emit events:
 *    ```typescript
 *    await bus.emit({
 *      type: 'kb:document:created',
 *      source: 'kb',
 *      projectId: 'proj-123',
 *      payload: { documentId, category, name, content, size }
 *    });
 *    ```
 *
 * 4. Use KB integration (non-breaking):
 *    ```typescript
 *    import { getKBIntegration } from './event-bus/integrations/kb-integration';
 *    const kbInt = getKBIntegration();
 *
 *    await kbInt.createDocument(
 *      { id, category, name, content, size, projectId },
 *      (doc) => yourExistingKBSaveFunction(doc)
 *    );
 *    ```
 *
 * 5. Setup hybrid job queue:
 *    ```typescript
 *    import { createHybridQueue } from './event-bus';
 *    const queue = createHybridQueue({ supabase });
 *
 *    const { jobId, location } = await queue.enqueue(
 *      'ai:summarize:document',
 *      { documentId, content },
 *      { priority: 'high', projectId }
 *    );
 *    ```
 *
 * 6. Setup complete workflow:
 *    ```typescript
 *    import { setupDocumentWorkflow } from './event-bus/examples/document-workflow';
 *    setupDocumentWorkflow('your-project-id');
 *    ```
 */
