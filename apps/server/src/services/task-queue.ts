/**
 * Task Queue Service
 * 
 * Manages task execution queue using BullMQ (Redis-backed).
 */

import { EventEmitter } from 'events';
import { createLogger } from '../lib/logger.js';

const logger = createLogger('task-queue');

export interface TaskData {
  projectPath: string;
  specId: string;
  options?: Record<string, unknown>;
}

export interface QueuedTask {
  id: string;
  data: TaskData;
  status: 'waiting' | 'active' | 'completed' | 'failed';
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export class TaskQueueService extends EventEmitter {
  private redisUrl: string;
  private tasks: Map<string, QueuedTask> = new Map();
  public isConnected = false;

  constructor(redisUrl: string) {
    super();
    this.redisUrl = redisUrl;
  }

  async initialize(): Promise<void> {
    logger.info('Initializing task queue', { redisUrl: this.redisUrl });
    
    // For now, we'll use in-memory queue
    // TODO: Integrate with BullMQ for production
    this.isConnected = true;
    
    logger.info('Task queue initialized (in-memory mode)');
  }

  async shutdown(): Promise<void> {
    logger.info('Shutting down task queue');
    this.isConnected = false;
  }

  async addTask(data: TaskData): Promise<string> {
    const taskId = `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const task: QueuedTask = {
      id: taskId,
      data,
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };

    this.tasks.set(taskId, task);
    
    logger.info('Task added to queue', { taskId, specId: data.specId });
    
    // Start processing (in production, this would be handled by a worker)
    this.processTask(taskId);

    return taskId;
  }

  async stopTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    // Mark as failed (stopped by user)
    task.status = 'failed';
    task.completedAt = new Date().toISOString();
    task.error = 'Stopped by user';

    logger.info('Task stopped', { taskId });
  }

  async listTasks(): Promise<QueuedTask[]> {
    return Array.from(this.tasks.values());
  }

  async getTask(taskId: string): Promise<QueuedTask | null> {
    return this.tasks.get(taskId) || null;
  }

  private async processTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (!task) return;

    task.status = 'active';
    task.startedAt = new Date().toISOString();

    logger.info('Processing task', { taskId });

    try {
      // Emit progress updates
      this.emit('taskProgress', taskId, { phase: 'starting', percent: 0 });

      // TODO: Integrate with actual task execution
      // For now, simulate task processing
      await this.simulateTaskExecution(taskId);

      task.status = 'completed';
      task.completedAt = new Date().toISOString();

      this.emit('taskComplete', taskId, { success: true });
      logger.info('Task completed', { taskId });
    } catch (error) {
      task.status = 'failed';
      task.completedAt = new Date().toISOString();
      task.error = error instanceof Error ? error.message : 'Unknown error';

      this.emit('taskError', taskId, { error: task.error });
      logger.error('Task failed', { taskId, error: task.error });
    }
  }

  private async simulateTaskExecution(taskId: string): Promise<void> {
    // Simulate progress updates
    const phases = ['planning', 'coding', 'validation'];
    
    for (let i = 0; i < phases.length; i++) {
      const phase = phases[i];
      const percent = ((i + 1) / phases.length) * 100;
      
      this.emit('taskProgress', taskId, { phase, percent });
      
      // Check if task was stopped
      const task = this.tasks.get(taskId);
      if (task?.status === 'failed') {
        throw new Error('Task stopped');
      }

      // Simulate work
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}
