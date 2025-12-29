/**
 * Graphiti Knowledge Graph Integration
 *
 * Connects the event bus to Graphiti's semantic memory system.
 * When events occur, they're automatically added to the knowledge graph
 * for pattern learning and context retrieval.
 */

import { ipcMain } from 'electron';
import { getEventBus } from '../event-bus';
import type { Event } from '../types';

export interface GraphitiNode {
  type: string;
  id: string;
  properties: Record<string, unknown>;
  content?: string;
}

export interface GraphitiEdge {
  type: string;
  sourceId: string;
  targetId: string;
  properties?: Record<string, unknown>;
}

export interface GraphitiSessionInsight {
  sessionId: string;
  category: 'pattern' | 'gotcha' | 'discovery' | 'best_practice';
  insight: string;
  context?: Record<string, unknown>;
}

/**
 * Graphiti Integration - Semantic Memory System
 */
export class GraphitiIntegration {
  private bus = getEventBus();

  /**
   * Add a node to the knowledge graph via IPC to backend
   */
  async addNode(projectPath: string, specId: string, node: GraphitiNode): Promise<void> {
    try {
      // Call backend Graphiti via IPC
      // Backend has the actual Graphiti instance
      const result = await this.invokeBackend('graphiti:add-node', {
        projectPath,
        specId,
        node
      });

      console.log('[GraphitiIntegration] Node added:', node.type, node.id);
    } catch (error) {
      console.error('[GraphitiIntegration] Failed to add node:', error);
    }
  }

  /**
   * Add an edge to the knowledge graph
   */
  async addEdge(projectPath: string, specId: string, edge: GraphitiEdge): Promise<void> {
    try {
      const result = await this.invokeBackend('graphiti:add-edge', {
        projectPath,
        specId,
        edge
      });

      console.log('[GraphitiIntegration] Edge added:', edge.type, edge.sourceId, '->', edge.targetId);
    } catch (error) {
      console.error('[GraphitiIntegration] Failed to add edge:', error);
    }
  }

  /**
   * Add a session insight to Graphiti
   */
  async addSessionInsight(
    projectPath: string,
    specId: string,
    insight: GraphitiSessionInsight
  ): Promise<void> {
    try {
      const result = await this.invokeBackend('graphiti:add-insight', {
        projectPath,
        specId,
        insight
      });

      console.log('[GraphitiIntegration] Insight added:', insight.category, insight.insight.substring(0, 50));
    } catch (error) {
      console.error('[GraphitiIntegration] Failed to add insight:', error);
    }
  }

  /**
   * Query the knowledge graph
   */
  async query(projectPath: string, specId: string, query: string): Promise<any> {
    try {
      const result = await this.invokeBackend('graphiti:query', {
        projectPath,
        specId,
        query
      });

      return result;
    } catch (error) {
      console.error('[GraphitiIntegration] Query failed:', error);
      return null;
    }
  }

  /**
   * Helper to invoke backend IPC handlers
   * In production, this would use Electron's ipcMain.handle
   */
  private async invokeBackend(channel: string, data: any): Promise<any> {
    // For now, just log the operation
    // In production, this would actually call the backend:
    // return ipcRenderer.invoke(channel, data);

    console.log(`[GraphitiIntegration] Would invoke: ${channel}`, data);
    return { success: true };
  }
}

/**
 * Singleton instance
 */
let graphitiIntegration: GraphitiIntegration | null = null;

export function getGraphitiIntegration(): GraphitiIntegration {
  if (!graphitiIntegration) {
    graphitiIntegration = new GraphitiIntegration();
  }
  return graphitiIntegration;
}

/**
 * Setup IPC handlers for Graphiti operations
 * These handlers communicate with the Python backend
 */
export function setupGraphitiIPC(): void {
  // Add node to knowledge graph
  ipcMain.handle('graphiti:add-node', async (_, { projectPath, specId, node }) => {
    try {
      // TODO: Call Python backend Graphiti
      // For now, just acknowledge
      console.log('[Graphiti IPC] Add node request:', node.type, node.id);
      return { success: true };
    } catch (error) {
      console.error('[Graphiti IPC] Add node failed:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  // Add edge to knowledge graph
  ipcMain.handle('graphiti:add-edge', async (_, { projectPath, specId, edge }) => {
    try {
      console.log('[Graphiti IPC] Add edge request:', edge.type);
      return { success: true };
    } catch (error) {
      console.error('[Graphiti IPC] Add edge failed:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  // Add session insight
  ipcMain.handle('graphiti:add-insight', async (_, { projectPath, specId, insight }) => {
    try {
      console.log('[Graphiti IPC] Add insight request:', insight.category);
      return { success: true };
    } catch (error) {
      console.error('[Graphiti IPC] Add insight failed:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  // Query knowledge graph
  ipcMain.handle('graphiti:query', async (_, { projectPath, specId, query }) => {
    try {
      console.log('[Graphiti IPC] Query request:', query);
      // TODO: Call Python backend Graphiti search
      return { success: true, results: [] };
    } catch (error) {
      console.error('[Graphiti IPC] Query failed:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  console.log('[Graphiti IPC] Handlers registered');
}

/**
 * USAGE PATTERN:
 *
 * In event subscribers (integration-example.ts):
 * ```typescript
 * const graphiti = getGraphitiIntegration();
 *
 * // When BMAD artifact is created
 * await graphiti.addNode(projectPath, specId, {
 *   type: 'bmad_artifact',
 *   id: artifactId,
 *   properties: { artifactType, title, phase },
 *   content: contentPreview
 * });
 *
 * // Link artifact to project
 * await graphiti.addEdge(projectPath, specId, {
 *   type: 'part_of',
 *   sourceId: artifactId,
 *   targetId: projectId
 * });
 *
 * // Add session insight when agent discovers a pattern
 * await graphiti.addSessionInsight(projectPath, specId, {
 *   sessionId: sessionId,
 *   category: 'pattern',
 *   insight: 'React hooks should be used for all state management in this project'
 * });
 * ```
 */
