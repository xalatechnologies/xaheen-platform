/**
 * Express + Socket.IO Server
 * 
 * Provides REST API and WebSocket connections for remote control.
 */

import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import { createServer as createHttpServer, type Server } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createLogger } from './lib/logger.js';
import type { ProviderHealthMonitor } from './services/provider-health.js';
import type { TaskQueueService } from './services/task-queue.js';
import type { SlackNotifier } from './notifiers/slack.js';

const logger = createLogger('server');

export interface ServerDependencies {
  healthMonitor: ProviderHealthMonitor;
  taskQueue: TaskQueueService | null;
  slackNotifier: SlackNotifier | null;
  projectPath: string;
}

export function createServer(deps: ServerDependencies): Server {
  const app: Express = express();
  const httpServer = createHttpServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  // Middleware
  app.use(cors());
  app.use(express.json());

  // Health check endpoint
  app.get('/health', (_req: Request, res: Response) => {
    const status = deps.healthMonitor.getStatus();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      providers: status,
      queue: deps.taskQueue ? 'connected' : 'unavailable',
      slack: deps.slackNotifier ? 'connected' : 'unavailable',
    });
  });

  // Provider status endpoint
  app.get('/api/providers', (_req: Request, res: Response) => {
    res.json(deps.healthMonitor.getStatus());
  });

  // Task endpoints
  app.get('/api/tasks', async (_req: Request, res: Response) => {
    if (!deps.taskQueue) {
      res.status(503).json({ error: 'Task queue unavailable' });
      return;
    }
    const tasks = await deps.taskQueue.listTasks();
    res.json(tasks);
  });

  app.post('/api/tasks', async (req: Request, res: Response) => {
    if (!deps.taskQueue) {
      res.status(503).json({ error: 'Task queue unavailable' });
      return;
    }
    try {
      const { projectPath, specId, options } = req.body as {
        projectPath: string;
        specId: string;
        options?: Record<string, unknown>;
      };
      const taskId = await deps.taskQueue.addTask({
        projectPath,
        specId,
        options,
      });
      res.json({ taskId, status: 'queued' });
    } catch (error) {
      logger.error('Failed to create task', { error });
      res.status(500).json({ error: 'Failed to create task' });
    }
  });

  app.post('/api/tasks/:taskId/stop', async (req: Request, res: Response) => {
    if (!deps.taskQueue) {
      res.status(503).json({ error: 'Task queue unavailable' });
      return;
    }
    try {
      await deps.taskQueue.stopTask(req.params.taskId);
      res.json({ status: 'stopped' });
    } catch (error) {
      logger.error('Failed to stop task', { error });
      res.status(500).json({ error: 'Failed to stop task' });
    }
  });

  // WebSocket connections
  io.on('connection', (socket) => {
    logger.info('Client connected', { socketId: socket.id });

    socket.on('subscribe:task', (taskId: string) => {
      socket.join(`task:${taskId}`);
      logger.debug('Client subscribed to task', { socketId: socket.id, taskId });
    });

    socket.on('unsubscribe:task', (taskId: string) => {
      socket.leave(`task:${taskId}`);
    });

    socket.on('disconnect', () => {
      logger.debug('Client disconnected', { socketId: socket.id });
    });
  });

  // Broadcast task updates
  if (deps.taskQueue) {
    deps.taskQueue.on('taskProgress', (taskId: string, progress: unknown) => {
      io.to(`task:${taskId}`).emit('task:progress', { taskId, progress });
    });

    deps.taskQueue.on('taskComplete', (taskId: string, result: unknown) => {
      io.to(`task:${taskId}`).emit('task:complete', { taskId, result });
    });

    deps.taskQueue.on('taskError', (taskId: string, error: unknown) => {
      io.to(`task:${taskId}`).emit('task:error', { taskId, error });
    });
  }

  return httpServer;
}
