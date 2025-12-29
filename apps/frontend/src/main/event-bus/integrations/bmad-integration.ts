/**
 * BMAD Integration Module
 *
 * Wraps BMAD artifact operations to emit events for:
 * - Artifact creation
 * - Artifact updates
 * - Artifact approvals
 * - Artifact generation
 *
 * This module follows the non-breaking wrapper pattern - existing BMAD code
 * works unchanged, events are additive.
 */

import { getEventBus } from '../event-bus';
import type { BMADArtifact, ArtifactStatus, ArtifactType } from '../../../shared/types/bmad';

export class BMADIntegration {
  private bus = getEventBus();

  /**
   * Wrap artifact creation to emit event
   *
   * @param artifact - The artifact being created
   * @param originalCreateFn - Original creation function (for non-breaking compatibility)
   */
  async createArtifact(
    artifact: BMADArtifact,
    originalCreateFn: (art: BMADArtifact) => Promise<void>
  ): Promise<void> {
    // Call original function first (non-breaking)
    await originalCreateFn(artifact);

    // Then emit event for integrations
    await this.bus.emit({
      type: 'bmad:artifact:created',
      source: 'bmad',
      projectId: artifact.projectId,
      payload: {
        artifactId: artifact.id,
        artifactType: artifact.type,
        title: artifact.title,
        generatedBy: artifact.generatedBy,
        phase: artifact.phase,
        status: artifact.status,
        linkedTasks: artifact.linkedTasks,
        createdAt: artifact.createdAt
      }
    });

    console.log(`[BMAD Integration] ✓ Artifact created event emitted: ${artifact.id}`);
  }

  /**
   * Wrap artifact update to emit event
   * Detects status changes and emits appropriate events
   *
   * @param projectId - Project identifier
   * @param artifactId - Artifact being updated
   * @param updates - Fields being updated
   * @param previousStatus - Status before update (to detect approval)
   * @param originalUpdateFn - Original update function
   */
  async updateArtifact(
    projectId: string,
    artifactId: string,
    updates: Partial<BMADArtifact>,
    previousStatus: ArtifactStatus,
    originalUpdateFn: (id: string, updates: Partial<BMADArtifact>) => Promise<BMADArtifact>
  ): Promise<BMADArtifact> {
    // Call original function first
    const updatedArtifact = await originalUpdateFn(artifactId, updates);

    // Check if status changed to 'approved'
    const wasApproved = previousStatus !== 'approved' && updates.status === 'approved';

    if (wasApproved) {
      // Emit approval event (high-value event for integrations)
      await this.emitApprovalEvent(updatedArtifact);
    } else if (updates.status) {
      // Emit general status change event
      await this.bus.emit({
        type: 'bmad:artifact:status-changed',
        source: 'bmad',
        projectId,
        payload: {
          artifactId,
          previousStatus,
          newStatus: updates.status,
          artifactType: updatedArtifact.type,
          title: updatedArtifact.title
        }
      });
    }

    // Emit general update event
    await this.bus.emit({
      type: 'bmad:artifact:updated',
      source: 'bmad',
      projectId,
      payload: {
        artifactId,
        updates: Object.keys(updates),
        version: updatedArtifact.version
      }
    });

    console.log(`[BMAD Integration] ✓ Artifact update event emitted: ${artifactId}`);
    return updatedArtifact;
  }

  /**
   * Emit approval event with smart payload strategy
   *
   * Strategy: Include rich metadata + content preview (not full content)
   * - Provides enough context for Linear/GitHub to create meaningful issues
   * - Keeps payload size reasonable (typically <10KB)
   * - Subscribers can fetch full content using artifactId if needed
   */
  private async emitApprovalEvent(artifact: BMADArtifact): Promise<void> {
    // Extract content preview (first 500 chars for context)
    const contentPreview = artifact.content.substring(0, 500);
    const contentLength = artifact.content.length;
    const hasMoreContent = contentLength > 500;

    // Build rich but efficient payload
    const payload = {
      // Core identification
      artifactId: artifact.id,
      specId: artifact.projectId, // Alias for consistency with other events
      artifactType: artifact.type,
      title: artifact.title,

      // Metadata for context
      generatedBy: artifact.generatedBy,
      phase: artifact.phase,
      version: artifact.version,

      // Content preview (enough for issue creation)
      summary: artifact.summary || `${artifact.type} document for project`,
      contentPreview,
      contentLength,
      hasMoreContent,

      // Task linking
      linkedTasks: artifact.linkedTasks,

      // Audit trail
      createdAt: artifact.createdAt,
      approvedAt: artifact.approvedAt,
      approvedBy: artifact.approvedBy,

      // Metadata for subscribers
      requiresFullContent: contentLength > 5000, // Hint for subscribers
    };

    await this.bus.emit({
      type: 'bmad:artifact:approved',
      source: 'bmad',
      projectId: artifact.projectId,
      payload,
    });

    console.log(
      `[BMAD Integration] ✓ Artifact approved event emitted: ${artifact.id} (${artifact.type})`
    );
  }

  /**
   * Wrap artifact generation to emit event
   *
   * @param projectId - Project identifier
   * @param artifactType - Type of artifact being generated
   * @param generatedContent - The AI-generated content
   * @param originalGenerateFn - Original generation function
   */
  async generateArtifact(
    projectId: string,
    artifactType: ArtifactType,
    generatedContent: string,
    originalGenerateFn: (type: ArtifactType, content: string) => Promise<BMADArtifact>
  ): Promise<BMADArtifact> {
    // Call original function first
    const artifact = await originalGenerateFn(artifactType, generatedContent);

    // Emit generation event
    await this.bus.emit({
      type: 'bmad:artifact:generated',
      source: 'bmad',
      projectId,
      payload: {
        artifactId: artifact.id,
        artifactType,
        title: artifact.title,
        generatedBy: artifact.generatedBy,
        contentLength: generatedContent.length,
        usedAI: true
      }
    });

    console.log(`[BMAD Integration] ✓ Artifact generation event emitted: ${artifact.id}`);
    return artifact;
  }
}

// Singleton instance
let bmadIntegration: BMADIntegration | null = null;

export function getBMADIntegration(): BMADIntegration {
  if (!bmadIntegration) {
    bmadIntegration = new BMADIntegration();
  }
  return bmadIntegration;
}
