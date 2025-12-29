import { EventEmitter } from 'events';
import path from 'path';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { AgentState } from './agent-state';
import { AgentEvents } from './agent-events';
import { AgentProcessManager } from './agent-process';
import { AgentQueueManager } from './agent-queue';
import { getClaudeProfileManager } from '../claude-profile-manager';
import {
  SpecCreationMetadata,
  TaskExecutionOptions,
  RoadmapConfig
} from './types';
import type { IdeationConfig } from '../../shared/types';
import { getAgentIntegration } from '../event-bus/integrations/agent-integration';
import { projectContextProvider } from '../supabase/project-context-provider';

// Maximum age for stale contexts (24 hours)
const STALE_CONTEXT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// Cleanup interval (1 hour)
const STALE_CONTEXT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Main AgentManager - orchestrates agent process lifecycle
 * This is a slim facade that delegates to focused modules
 */
export class AgentManager extends EventEmitter {
  private state: AgentState;
  private events: AgentEvents;
  private processManager: AgentProcessManager;
  private queueManager: AgentQueueManager;
  private taskExecutionContext: Map<string, {
    projectPath: string;
    specId: string;
    options: TaskExecutionOptions;
    isSpecCreation?: boolean;
    taskDescription?: string;
    specDir?: string;
    metadata?: SpecCreationMetadata;
    swapCount: number;
    createdAt: number;
  }> = new Map();
  private staleCleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    super();

    // Initialize modular components
    this.state = new AgentState();
    this.events = new AgentEvents();
    this.processManager = new AgentProcessManager(this.state, this.events, this);
    this.queueManager = new AgentQueueManager(this.state, this.events, this.processManager, this);

    // Start periodic stale context cleanup (every hour)
    this.staleCleanupInterval = setInterval(() => {
      this.cleanupStaleContexts();
    }, STALE_CONTEXT_CLEANUP_INTERVAL_MS);

    // Listen for auto-swap restart events
    this.on('auto-swap-restart-task', (taskId: string, newProfileId: string) => {
      console.log('[AgentManager] Received auto-swap-restart-task event:', { taskId, newProfileId });
      const success = this.restartTask(taskId, newProfileId);
      console.log('[AgentManager] Task restart result:', success ? 'SUCCESS' : 'FAILED');
    });

    // Listen for task completion to clean up context (prevent memory leak)
    this.on('exit', (taskId: string, code: number | null) => {
      // Clean up context when:
      // 1. Task completed successfully (code === 0), or
      // 2. Task failed and won't be restarted (swapCount >= 2)
      //
      // Note: Auto-swap restart preserves context by calling storeTaskContext again,
      // so we use a short delay to check if context was refreshed (indicating restart)
      const contextBefore = this.taskExecutionContext.get(taskId);
      const swapCountBefore = contextBefore?.swapCount ?? 0;

      setTimeout(() => {
        const context = this.taskExecutionContext.get(taskId);
        if (!context) return; // Already cleaned up

        // If swapCount increased, a restart happened - keep context
        if (context.swapCount > swapCountBefore) {
          return;
        }

        // If task completed successfully, always clean up
        if (code === 0) {
          this.taskExecutionContext.delete(taskId);
          return;
        }

        // If task failed and hit max retries, clean up
        if (context.swapCount >= 2) {
          this.taskExecutionContext.delete(taskId);
          return;
        }

        // For failed tasks that might restart, clean up after a longer delay
        // This prevents memory leak if restart never happens
        setTimeout(() => {
          const laterContext = this.taskExecutionContext.get(taskId);
          // If still same swapCount and no active process, clean up
          if (laterContext && laterContext.swapCount === context.swapCount && !this.state.hasProcess(taskId)) {
            this.taskExecutionContext.delete(taskId);
          }
        }, 5000); // 5 second grace period for delayed restarts
      }, 600); // Short delay to allow restart to increment swapCount
    });

    // ============================================================================
    // EventBus Integration - Emit events for cross-feature coordination
    // ============================================================================
    const agentIntegration = getAgentIntegration();

    // When execution starts → emit session started
    this.on('execution-progress', (taskId: string, data: { phase: string }) => {
      if (data.phase === 'starting' || data.phase === 'initialization') {
        const context = this.taskExecutionContext.get(taskId);
        if (context) {
          agentIntegration.sessionStarted({
            id: taskId,
            specId: context.specId,
            agentType: 'coder', // TODO: Detect actual agent type from context
            startedAt: new Date().toISOString(),
            status: 'running',
          });
        }
      }
    });

    // When execution completes → emit session ended
    this.on('exit', (taskId: string, code: number | null) => {
      const context = this.taskExecutionContext.get(taskId);
      if (context) {
        agentIntegration.sessionEnded(
          {
            id: taskId,
            specId: context.specId,
            agentType: 'coder',
            startedAt: new Date(Date.now() - 60000).toISOString(), // Approximate
            endedAt: new Date().toISOString(),
            status: code === 0 ? 'completed' : 'failed',
          },
          {
            success: code === 0,
            summary: code === 0 ? 'Agent execution completed successfully' : 'Agent execution failed',
            error: code !== 0 ? `Exit code: ${code}` : undefined,
          }
        );
      }
    });

    // When error occurs → emit session ended with error
    this.on('error', (taskId: string, errorMessage: string) => {
      const context = this.taskExecutionContext.get(taskId);
      if (context) {
        agentIntegration.sessionEnded(
          {
            id: taskId,
            specId: context.specId,
            agentType: 'coder',
            startedAt: new Date(Date.now() - 60000).toISOString(),
            endedAt: new Date().toISOString(),
            status: 'failed',
          },
          {
            success: false,
            error: errorMessage,
          }
        );
      }
    });
  }

  /**
   * Configure paths for Python and xaheen source
   */
  configure(pythonPath?: string, autoBuildSourcePath?: string): void {
    this.processManager.configure(pythonPath, autoBuildSourcePath);
  }

  /**
   * Start spec creation process
   */
  startSpecCreation(
    taskId: string,
    projectPath: string,
    taskDescription: string,
    specDir?: string,
    metadata?: SpecCreationMetadata
  ): void {
    // Pre-flight auth check: Verify active profile has valid authentication
    const profileManager = getClaudeProfileManager();
    if (!profileManager.hasValidAuth()) {
      this.emit('error', taskId, 'Claude authentication required. Please authenticate in Settings > Claude Profiles before starting tasks.');
      return;
    }

    const autoBuildSource = this.processManager.getAutoBuildSourcePath();

    if (!autoBuildSource) {
      this.emit('error', taskId, 'Auto-build source path not found. Please configure it in App Settings.');
      return;
    }

    const specRunnerPath = path.join(autoBuildSource, 'runners', 'spec_runner.py');

    if (!existsSync(specRunnerPath)) {
      this.emit('error', taskId, `Spec runner not found at: ${specRunnerPath}`);
      return;
    }

    // Get combined environment variables
    const combinedEnv = this.processManager.getCombinedEnv(projectPath);

    // spec_runner.py will auto-start run.py after spec creation completes
    const args = [specRunnerPath, '--task', taskDescription, '--project-dir', projectPath];

    // Pass spec directory if provided (for UI-created tasks that already have a directory)
    if (specDir) {
      args.push('--spec-dir', specDir);
    }

    // Check if user requires review before coding
    if (!metadata?.requireReviewBeforeCoding) {
      // Auto-approve: When user starts a task from the UI without requiring review
      args.push('--auto-approve');
    }

    // Pass model and thinking level configuration
    // For auto profile, use phase-specific config; otherwise use single model/thinking
    if (metadata?.isAutoProfile && metadata.phaseModels && metadata.phaseThinking) {
      // Pass the spec phase model and thinking level to spec_runner
      args.push('--model', metadata.phaseModels.spec);
      args.push('--thinking-level', metadata.phaseThinking.spec);
    } else if (metadata?.model) {
      // Non-auto profile: use single model and thinking level
      args.push('--model', metadata.model);
      if (metadata.thinkingLevel) {
        args.push('--thinking-level', metadata.thinkingLevel);
      }
    }

    // Store context for potential restart
    this.storeTaskContext(taskId, projectPath, '', {}, true, taskDescription, specDir, metadata);

    // Prepare project context before spawning (non-blocking)
    // Uses project path basename as projectId for context caching
    const projectId = path.basename(projectPath);
    this.prepareProjectContext(projectPath, projectId, taskDescription, taskDescription)
      .then(() => {
        // Spawn process after context is prepared
        this.processManager.spawnProcess(taskId, autoBuildSource, args, combinedEnv, 'spec-creation');
      })
      .catch(() => {
        // If context preparation fails, still spawn the process
        this.processManager.spawnProcess(taskId, autoBuildSource, args, combinedEnv, 'spec-creation');
      });
  }

  /**
   * Start task execution (run.py)
   * @returns true if execution started successfully, false if pre-flight checks failed
   */
  startTaskExecution(
    taskId: string,
    projectPath: string,
    specId: string,
    options: TaskExecutionOptions = {}
  ): boolean {
    // Pre-flight auth check: Verify active profile has valid authentication
    const profileManager = getClaudeProfileManager();
    if (!profileManager.hasValidAuth()) {
      this.emit('error', taskId, 'Claude authentication required. Please authenticate in Settings > Claude Profiles before starting tasks.');
      return false;
    }

    const autoBuildSource = this.processManager.getAutoBuildSourcePath();

    if (!autoBuildSource) {
      this.emit('error', taskId, 'Auto-build source path not found. Please configure it in App Settings.');
      return false;
    }

    const runPath = path.join(autoBuildSource, 'run.py');

    if (!existsSync(runPath)) {
      this.emit('error', taskId, `Run script not found at: ${runPath}`);
      return false;
    }

    // Get combined environment variables
    const combinedEnv = this.processManager.getCombinedEnv(projectPath);

    const args = [runPath, '--spec', specId, '--project-dir', projectPath];

    // Always use auto-continue when running from UI (non-interactive)
    args.push('--auto-continue');

    // Force: When user starts a task from the UI, that IS their approval
    args.push('--force');

    // Pass base branch if specified (ensures worktrees are created from the correct branch)
    if (options.baseBranch) {
      args.push('--base-branch', options.baseBranch);
    }

    // Note: --parallel was removed from run.py CLI - parallel execution is handled internally by the agent
    // The options.parallel and options.workers are kept for future use or logging purposes
    // Note: Model configuration is read from task_metadata.json by the Python scripts,
    // which allows per-phase configuration for planner, coder, and QA phases

    // Store context for potential restart
    this.storeTaskContext(taskId, projectPath, specId, options, false);

    // Prepare project context before spawning (non-blocking)
    // Uses project path basename as projectId for context caching
    const projectId = path.basename(projectPath);
    this.prepareProjectContext(projectPath, projectId, specId)
      .then(() => {
        // Spawn process after context is prepared
        this.processManager.spawnProcess(taskId, autoBuildSource, args, combinedEnv, 'task-execution');
      })
      .catch(() => {
        // If context preparation fails, still spawn the process
        this.processManager.spawnProcess(taskId, autoBuildSource, args, combinedEnv, 'task-execution');
      });

    return true;
  }

  /**
   * Start QA process
   */
  startQAProcess(
    taskId: string,
    projectPath: string,
    specId: string
  ): void {
    const autoBuildSource = this.processManager.getAutoBuildSourcePath();

    if (!autoBuildSource) {
      this.emit('error', taskId, 'Auto-build source path not found. Please configure it in App Settings.');
      return;
    }

    const runPath = path.join(autoBuildSource, 'run.py');

    if (!existsSync(runPath)) {
      this.emit('error', taskId, `Run script not found at: ${runPath}`);
      return;
    }

    // Get combined environment variables
    const combinedEnv = this.processManager.getCombinedEnv(projectPath);

    const args = [runPath, '--spec', specId, '--project-dir', projectPath, '--qa'];

    this.processManager.spawnProcess(taskId, autoBuildSource, args, combinedEnv, 'qa-process');
  }

  /**
   * Start roadmap generation process
   */
  startRoadmapGeneration(
    projectId: string,
    projectPath: string,
    refresh: boolean = false,
    enableCompetitorAnalysis: boolean = false,
    refreshCompetitorAnalysis: boolean = false,
    config?: RoadmapConfig
  ): void {
    this.queueManager.startRoadmapGeneration(projectId, projectPath, refresh, enableCompetitorAnalysis, refreshCompetitorAnalysis, config);
  }

  /**
   * Start ideation generation process
   */
  startIdeationGeneration(
    projectId: string,
    projectPath: string,
    config: IdeationConfig,
    refresh: boolean = false
  ): void {
    this.queueManager.startIdeationGeneration(projectId, projectPath, config, refresh);
  }

  /**
   * Kill a specific task's process
   */
  killTask(taskId: string): boolean {
    return this.processManager.killProcess(taskId);
  }

  /**
   * Stop ideation generation for a project
   */
  stopIdeation(projectId: string): boolean {
    return this.queueManager.stopIdeation(projectId);
  }

  /**
   * Check if ideation is running for a project
   */
  isIdeationRunning(projectId: string): boolean {
    return this.queueManager.isIdeationRunning(projectId);
  }

  /**
   * Stop roadmap generation for a project
   */
  stopRoadmap(projectId: string): boolean {
    return this.queueManager.stopRoadmap(projectId);
  }

  /**
   * Check if roadmap is running for a project
   */
  isRoadmapRunning(projectId: string): boolean {
    return this.queueManager.isRoadmapRunning(projectId);
  }

  /**
   * Kill all running processes and cleanup
   */
  async killAll(): Promise<void> {
    // Clear stale context cleanup interval
    if (this.staleCleanupInterval) {
      clearInterval(this.staleCleanupInterval);
      this.staleCleanupInterval = null;
    }
    // Clear all task contexts
    this.taskExecutionContext.clear();
    // Kill all processes
    await this.processManager.killAllProcesses();
  }

  /**
   * Check if a task is running
   */
  isRunning(taskId: string): boolean {
    return this.state.hasProcess(taskId);
  }

  /**
   * Get all running task IDs
   */
  getRunningTasks(): string[] {
    return this.state.getRunningTaskIds();
  }

  /**
   * Store task execution context for potential restarts
   */
  private storeTaskContext(
    taskId: string,
    projectPath: string,
    specId: string,
    options: TaskExecutionOptions,
    isSpecCreation?: boolean,
    taskDescription?: string,
    specDir?: string,
    metadata?: SpecCreationMetadata
  ): void {
    // Preserve swapCount and createdAt if context already exists (for restarts)
    const existingContext = this.taskExecutionContext.get(taskId);
    const swapCount = existingContext?.swapCount ?? 0;
    const createdAt = existingContext?.createdAt ?? Date.now();

    this.taskExecutionContext.set(taskId, {
      projectPath,
      specId,
      options,
      isSpecCreation,
      taskDescription,
      specDir,
      metadata,
      swapCount, // Preserve existing count instead of resetting
      createdAt  // Preserve original creation time
    });
  }

  /**
   * Clean up stale contexts that have been around too long without active processes
   * This prevents memory leaks from orphaned contexts
   */
  private cleanupStaleContexts(): void {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [taskId, context] of this.taskExecutionContext.entries()) {
      const age = now - context.createdAt;
      // Clean up contexts older than 24 hours with no active process
      if (age > STALE_CONTEXT_MAX_AGE_MS && !this.state.hasProcess(taskId)) {
        this.taskExecutionContext.delete(taskId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`[AgentManager] Cleaned up ${cleanedCount} stale task contexts`);
    }
  }

  /**
   * Prepare project context for agent startup
   * Loads knowledge base, tech stack, and BMAD artifacts, then writes to .xaheen/agent_context.md
   * This ensures the Python backend has access to project context before starting
   */
  private async prepareProjectContext(
    projectPath: string,
    projectId: string,
    taskTitle?: string,
    taskDescription?: string
  ): Promise<void> {
    try {
      // Load project context (uses caching internally)
      const context = await projectContextProvider.loadProjectContext(
        projectId,
        projectPath,
        {
          taskTitle,
          taskDescription,
        }
      );

      // Format as system prompt
      const contextPrompt = projectContextProvider.formatAsSystemPrompt(context);

      // Ensure .xaheen directory exists
      const xaheenDir = path.join(projectPath, '.xaheen');
      if (!existsSync(xaheenDir)) {
        mkdirSync(xaheenDir, { recursive: true });
      }

      // Write context to file for Python backend to read
      const contextPath = path.join(xaheenDir, 'agent_context.md');
      writeFileSync(contextPath, contextPrompt, 'utf-8');

      console.log('[AgentManager] Project context prepared:', {
        projectId,
        hasPRD: !!context.knowledgeBase.prd,
        hasRequirements: !!context.knowledgeBase.requirements,
        techStackCount: context.techStack.length,
        bmadArtifacts: context.knowledgeBase.bmadArtifacts.length,
        contextLength: contextPrompt.length,
      });
    } catch (err) {
      // Non-blocking: log error but continue with agent startup
      // Agent can still work without pre-loaded context
      console.warn('[AgentManager] Failed to prepare project context:', err);
    }
  }

  /**
   * Restart task after profile swap
   * @param taskId - The task to restart
   * @param newProfileId - Optional new profile ID to apply (from auto-swap)
   */
  restartTask(taskId: string, newProfileId?: string): boolean {
    console.log('[AgentManager] restartTask called for:', taskId, 'with newProfileId:', newProfileId);

    const context = this.taskExecutionContext.get(taskId);
    if (!context) {
      console.error('[AgentManager] No context for task:', taskId);
      console.log('[AgentManager] Available task contexts:', Array.from(this.taskExecutionContext.keys()));
      return false;
    }

    console.log('[AgentManager] Task context found:', {
      taskId,
      projectPath: context.projectPath,
      specId: context.specId,
      isSpecCreation: context.isSpecCreation,
      swapCount: context.swapCount
    });

    // Prevent infinite swap loops
    if (context.swapCount >= 2) {
      console.error('[AgentManager] Max swap count reached for task:', taskId, '- stopping restart loop');
      return false;
    }

    context.swapCount++;
    console.log('[AgentManager] Incremented swap count to:', context.swapCount);

    // If a new profile was specified, ensure it's set as active before restart
    if (newProfileId) {
      const profileManager = getClaudeProfileManager();
      const currentActiveId = profileManager.getActiveProfile()?.id;
      if (currentActiveId !== newProfileId) {
        console.log('[AgentManager] Setting active profile to:', newProfileId);
        profileManager.setActiveProfile(newProfileId);
      }
    }

    // Kill current process
    console.log('[AgentManager] Killing current process for task:', taskId);
    this.killTask(taskId);

    // Wait for cleanup, then restart
    console.log('[AgentManager] Scheduling task restart in 500ms');
    setTimeout(() => {
      console.log('[AgentManager] Restarting task now:', taskId);
      if (context.isSpecCreation) {
        console.log('[AgentManager] Restarting as spec creation');
        this.startSpecCreation(
          taskId,
          context.projectPath,
          context.taskDescription!,
          context.specDir,
          context.metadata
        );
      } else {
        console.log('[AgentManager] Restarting as task execution');
        this.startTaskExecution(
          taskId,
          context.projectPath,
          context.specId,
          context.options
        );
      }
    }, 500);

    return true;
  }
}
