/**
 * Knowledge Base Integration
 *
 * NON-BREAKING INTEGRATION:
 * This module wraps existing KB functionality to emit events without modifying
 * the original code. Existing KB operations continue to work exactly as before.
 */

import { getEventBus } from '../event-bus';
import type {
  KBDocumentCreatedEvent,
  KBDocumentUpdatedEvent,
  KBDocumentDeletedEvent,
  KBDocumentSummaryGeneratedEvent
} from '../types';
import { createHash } from 'crypto';

export interface KBDocument {
  id: string;
  category: string;
  name: string;
  content: string;
  size: number;
  projectId: string;
}

export interface DocumentSummary {
  summary?: string;
  keyPoints?: string[];
  actionItems?: string[];
  tags?: string[];
  relatedConcepts?: string[];
}

/**
 * Enhanced KB operations that emit events
 * Use these instead of direct KB calls to enable event-driven features
 */
export class KBIntegration {
  private bus = getEventBus();

  /**
   * Create a document and emit event
   * This wraps the existing KB document creation
   */
  async createDocument(
    document: KBDocument,
    originalCreateFn: (doc: KBDocument) => Promise<void>
  ): Promise<void> {
    // Call original function first (non-breaking)
    await originalCreateFn(document);

    // Then emit event for new integrations
    await this.bus.emit({
      type: 'kb:document:created',
      source: 'kb',
      projectId: document.projectId,
      payload: {
        documentId: document.id,
        category: document.category,
        name: document.name,
        content: document.content,
        size: document.size
      }
    } as Omit<KBDocumentCreatedEvent, 'id' | 'timestamp' | 'vectorClock'>);
  }

  /**
   * Update a document and emit event
   */
  async updateDocument(
    documentId: string,
    content: string,
    projectId: string,
    previousContent: string,
    originalUpdateFn: (id: string, content: string) => Promise<void>
  ): Promise<void> {
    // Call original function
    await originalUpdateFn(documentId, content);

    // Emit event
    await this.bus.emit({
      type: 'kb:document:updated',
      source: 'kb',
      projectId,
      payload: {
        documentId,
        content,
        previousHash: this.hashContent(previousContent),
        currentHash: this.hashContent(content)
      }
    } as Omit<KBDocumentUpdatedEvent, 'id' | 'timestamp' | 'vectorClock'>);
  }

  /**
   * Delete a document and emit event
   */
  async deleteDocument(
    documentId: string,
    projectId: string,
    originalDeleteFn: (id: string) => Promise<void>
  ): Promise<void> {
    // Call original function
    await originalDeleteFn(documentId);

    // Emit event
    await this.bus.emit({
      type: 'kb:document:deleted',
      source: 'kb',
      projectId,
      payload: {
        documentId
      }
    } as Omit<KBDocumentDeletedEvent, 'id' | 'timestamp' | 'vectorClock'>);
  }

  /**
   * Emit summary generated event
   * Call this after AI summary is generated
   */
  async onSummaryGenerated(
    documentId: string,
    summary: DocumentSummary,
    projectId: string
  ): Promise<void> {
    await this.bus.emit({
      type: 'kb:document:summary_generated',
      source: 'kb',
      projectId,
      payload: {
        documentId,
        summary
      }
    } as Omit<KBDocumentSummaryGeneratedEvent, 'id' | 'timestamp' | 'vectorClock'>);
  }

  /**
   * Helper: Hash content for change detection
   */
  private hashContent(content: string): string {
    return createHash('sha256').update(content).digest('hex').substring(0, 16);
  }
}

/**
 * Singleton instance
 */
let kbIntegration: KBIntegration | null = null;

export function getKBIntegration(): KBIntegration {
  if (!kbIntegration) {
    kbIntegration = new KBIntegration();
  }
  return kbIntegration;
}

/**
 * EXAMPLE USAGE PATTERN (Non-breaking migration):
 *
 * BEFORE (existing code):
 * ```typescript
 * await saveKBDocument(projectPath, category, name, content);
 * ```
 *
 * AFTER (with event integration):
 * ```typescript
 * const kbInt = getKBIntegration();
 * await kbInt.createDocument(
 *   { id, category, name, content, size, projectId },
 *   (doc) => saveKBDocument(projectPath, doc.category, doc.name, doc.content)
 * );
 * ```
 *
 * This pattern:
 * 1. Preserves existing functionality
 * 2. Adds event emission for new features
 * 3. Can be adopted gradually (file by file)
 * 4. Doesn't break anything if not used
 */
