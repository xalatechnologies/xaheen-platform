/**
 * Agent Integration Module
 *
 * Emits events for agent lifecycle and execution:
 * - Agent session start/end
 * - Subtask completion/failure
 * - Agent spawning (subagents)
 * - Progress updates
 *
 * This enables:
 * - Real-time progress tracking in Linear/GitHub
 * - Performance analytics in Graphiti
 * - Cross-feature coordination
 */

import { getEventBus } from '../event-bus';

export interface AgentSession {
  id: string;
  specId: string;
  agentType: 'planner' | 'coder' | 'qa_reviewer' | 'qa_fixer' | 'spec_gatherer';
  startedAt: string;
  endedAt?: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
}

export interface Subtask {
  id: string;
  sessionId: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  startedAt?: string;
  completedAt?: string;
  result?: string;
  error?: string;
}

export class AgentIntegration {
  private bus = getEventBus();

  /**
   * Emit event when agent session starts
   */
  async sessionStarted(session: AgentSession): Promise<void> {
    await this.bus.emit({
      type: 'agent:session:started',
      source: 'agent',
      projectId: session.specId,
      payload: {
        sessionId: session.id,
        specId: session.specId,
        agentType: session.agentType,
        startedAt: session.startedAt,
      },
    });

    console.log(`[Agent Integration] ✓ Session started: ${session.agentType} (${session.id})`);
  }

  /**
   * Emit event when agent session ends
   */
  async sessionEnded(
    session: AgentSession,
    result: { success: boolean; summary?: string; error?: string }
  ): Promise<void> {
    await this.bus.emit({
      type: 'agent:session:ended',
      source: 'agent',
      projectId: session.specId,
      payload: {
        sessionId: session.id,
        specId: session.specId,
        agentType: session.agentType,
        startedAt: session.startedAt,
        endedAt: session.endedAt || new Date().toISOString(),
        status: session.status,
        success: result.success,
        summary: result.summary,
        error: result.error,
        duration: session.endedAt
          ? new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()
          : 0,
      },
    });

    console.log(
      `[Agent Integration] ✓ Session ended: ${session.agentType} - ${result.success ? 'success' : 'failed'}`
    );
  }

  /**
   * Emit event when subtask starts
   */
  async subtaskStarted(subtask: Subtask): Promise<void> {
    await this.bus.emit({
      type: 'agent:subtask:started',
      source: 'agent',
      projectId: subtask.sessionId, // Using sessionId as projectId
      payload: {
        subtaskId: subtask.id,
        sessionId: subtask.sessionId,
        description: subtask.description,
        startedAt: subtask.startedAt || new Date().toISOString(),
      },
    });

    console.log(`[Agent Integration] ✓ Subtask started: ${subtask.description}`);
  }

  /**
   * Emit event when subtask completes successfully
   */
  async subtaskCompleted(subtask: Subtask): Promise<void> {
    const duration = subtask.completedAt && subtask.startedAt
      ? new Date(subtask.completedAt).getTime() - new Date(subtask.startedAt).getTime()
      : 0;

    await this.bus.emit({
      type: 'agent:subtask:completed',
      source: 'agent',
      projectId: subtask.sessionId,
      payload: {
        subtaskId: subtask.id,
        sessionId: subtask.sessionId,
        description: subtask.description,
        result: subtask.result || 'Completed',
        startedAt: subtask.startedAt || '',
        completedAt: subtask.completedAt || new Date().toISOString(),
        duration,
      },
    });

    console.log(
      `[Agent Integration] ✓ Subtask completed: ${subtask.description} (${duration}ms)`
    );
  }

  /**
   * Emit event when subtask fails
   */
  async subtaskFailed(subtask: Subtask): Promise<void> {
    await this.bus.emit({
      type: 'agent:subtask:failed',
      source: 'agent',
      projectId: subtask.sessionId,
      payload: {
        subtaskId: subtask.id,
        sessionId: subtask.sessionId,
        description: subtask.description,
        error: subtask.error || 'Unknown error',
        startedAt: subtask.startedAt || '',
        failedAt: new Date().toISOString(),
      },
    });

    console.error(`[Agent Integration] ✗ Subtask failed: ${subtask.description}`);
  }

  /**
   * Emit event when agent spawns a subagent
   */
  async subagentSpawned(parent: AgentSession, child: AgentSession): Promise<void> {
    await this.bus.emit({
      type: 'agent:subagent:spawned',
      source: 'agent',
      projectId: parent.specId,
      payload: {
        parentSessionId: parent.id,
        childSessionId: child.id,
        parentType: parent.agentType,
        childType: child.agentType,
        spawnedAt: child.startedAt,
      },
    });

    console.log(
      `[Agent Integration] ✓ Subagent spawned: ${parent.agentType} → ${child.agentType}`
    );
  }

  /**
   * Emit progress update event
   */
  async progressUpdate(
    sessionId: string,
    specId: string,
    progress: {
      completed: number;
      total: number;
      currentTask?: string;
      percentage?: number;
    }
  ): Promise<void> {
    await this.bus.emit({
      type: 'agent:progress:updated',
      source: 'agent',
      projectId: specId,
      payload: {
        sessionId,
        specId,
        completed: progress.completed,
        total: progress.total,
        percentage: progress.percentage || Math.round((progress.completed / progress.total) * 100),
        currentTask: progress.currentTask,
      },
    });

    console.log(
      `[Agent Integration] Progress: ${progress.completed}/${progress.total} (${progress.percentage}%)`
    );
  }
}

// Singleton instance
let agentIntegration: AgentIntegration | null = null;

export function getAgentIntegration(): AgentIntegration {
  if (!agentIntegration) {
    agentIntegration = new AgentIntegration();
  }
  return agentIntegration;
}
