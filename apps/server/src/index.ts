/**
 * Xaheen Server - Headless Runtime
 * 
 * Entry point for the VPS deployment. Runs without Electron GUI.
 */

import 'dotenv/config';
import { createServer } from './server.js';
import { createLogger } from './lib/logger.js';
import { ProviderHealthMonitor } from './services/provider-health.js';
import { TaskQueueService } from './services/task-queue.js';
import { SlackNotifier } from './notifiers/slack.js';

const logger = createLogger('main');

interface ServerConfig {
  port: number;
  redisUrl: string;
  projectPath: string;
  slackEnabled: boolean;
}

function loadConfig(): ServerConfig {
  return {
    port: parseInt(process.env.PORT || '3000', 10),
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    projectPath: process.env.PROJECT_PATH || '/app/projects',
    slackEnabled: !!process.env.SLACK_BOT_TOKEN,
  };
}

async function main(): Promise<void> {
  const config = loadConfig();
  
  logger.info('Starting Xaheen Server...', { config });

  // Initialize provider health monitor
  const healthMonitor = new ProviderHealthMonitor();
  await healthMonitor.start();
  
  // Initialize task queue (if Redis available)
  let taskQueue: TaskQueueService | null = null;
  try {
    taskQueue = new TaskQueueService(config.redisUrl);
    await taskQueue.initialize();
    logger.info('Task queue initialized');
  } catch (error) {
    logger.warn('Task queue unavailable, running without queue', { error });
  }

  // Initialize Slack notifier (if configured)
  let slackNotifier: SlackNotifier | null = null;
  if (config.slackEnabled) {
    try {
      slackNotifier = new SlackNotifier();
      await slackNotifier.start();
      logger.info('Slack notifier initialized');
    } catch (error) {
      logger.warn('Slack notifier failed to start', { error });
    }
  }

  // Create and start HTTP/WebSocket server
  const server = createServer({
    healthMonitor,
    taskQueue,
    slackNotifier,
    projectPath: config.projectPath,
  });

  server.listen(config.port, () => {
    logger.info(`Server listening on port ${config.port}`);
    
    // Notify Slack that server is online
    if (slackNotifier) {
      slackNotifier.notify({
        type: 'server_started',
        message: `Xaheen server started on port ${config.port}`,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`Received ${signal}, shutting down...`);
    
    if (slackNotifier) {
      await slackNotifier.notify({
        type: 'server_stopped',
        message: 'Xaheen server shutting down',
        timestamp: new Date().toISOString(),
      });
      await slackNotifier.stop();
    }
    
    if (taskQueue) {
      await taskQueue.shutdown();
    }
    
    healthMonitor.stop();
    
    server.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  logger.error('Failed to start server', { error });
  process.exit(1);
});
