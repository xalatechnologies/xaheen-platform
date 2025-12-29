/**
 * IPC Handlers for Slack Integration
 */

import { ipcMain } from 'electron';
import { slackNotifier, TaskEvent, TaskEventType } from '../services/slack-notifier';
import { IPC_CHANNELS } from '../../shared/constants/ipc';

interface SlackConfigPayload {
  botToken: string;
  channel: string;
  signingSecret?: string;
  appToken?: string;
}

interface SlackMessagePayload {
  text: string;
  threadTs?: string;
}

interface SlackReviewPayload {
  taskId: string;
  taskName: string;
  reason: string;
  files?: string[];
  diff?: string;
}

interface TaskEventPayload {
  type: TaskEventType;
  taskId: string;
  taskName?: string;
  message: string;
  details?: Record<string, unknown>;
}

export function registerSlackHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.SLACK_GET_STATUS, async () => {
    return slackNotifier.getStatus();
  });

  ipcMain.handle(
    IPC_CHANNELS.SLACK_CONFIGURE,
    async (_event, config: SlackConfigPayload) => {
      try {
        slackNotifier.configure({
          ...config,
          enabled: !!config.botToken,
        });
        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Configuration failed',
        };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.SLACK_SEND_MESSAGE,
    async (_event, payload: SlackMessagePayload) => {
      try {
        await slackNotifier.sendMessage(payload.text, payload.threadTs);
        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to send message',
        };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.SLACK_NOTIFY_TASK_EVENT,
    async (_event, payload: TaskEventPayload) => {
      try {
        const event: TaskEvent = {
          ...payload,
          timestamp: new Date().toISOString(),
        };
        await slackNotifier.notifyTaskEvent(event);
        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to notify',
        };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.SLACK_REQUEST_REVIEW,
    async (_event, payload: SlackReviewPayload) => {
      try {
        await slackNotifier.requestReview(payload.taskId, payload.taskName, payload.reason, {
          files: payload.files,
          diff: payload.diff,
        });
        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to request review',
        };
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.SLACK_TEST_CONNECTION, async () => {
    try {
      if (!slackNotifier.isEnabled()) {
        return { success: false, error: 'Slack is not configured' };
      }
      await slackNotifier.sendMessage('🔌 Auto-Claude connection test successful!');
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Connection test failed',
      };
    }
  });
}
