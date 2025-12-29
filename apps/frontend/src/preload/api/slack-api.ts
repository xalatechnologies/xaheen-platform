/**
 * Slack API for renderer process
 */

import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc';

export interface SlackStatus {
  enabled: boolean;
  channel: string;
  connected: boolean;
}

export interface SlackConfig {
  botToken: string;
  channel: string;
  signingSecret?: string;
  appToken?: string;
}

export interface SlackTaskEvent {
  type:
    | 'task_started'
    | 'task_progress'
    | 'task_completed'
    | 'task_failed'
    | 'task_paused'
    | 'review_required'
    | 'agent_swapped'
    | 'provider_fallback';
  taskId: string;
  taskName?: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface SlackReviewRequest {
  taskId: string;
  taskName: string;
  reason: string;
  files?: string[];
  diff?: string;
}

export interface SlackAPI {
  getStatus(): Promise<SlackStatus>;
  configure(config: SlackConfig): Promise<{ success: boolean; error?: string }>;
  sendMessage(
    text: string,
    threadTs?: string
  ): Promise<{ success: boolean; error?: string }>;
  notifyTaskEvent(event: SlackTaskEvent): Promise<{ success: boolean; error?: string }>;
  requestReview(request: SlackReviewRequest): Promise<{ success: boolean; error?: string }>;
  testConnection(): Promise<{ success: boolean; error?: string }>;
}

export const slackAPI: SlackAPI = {
  getStatus: (): Promise<SlackStatus> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SLACK_GET_STATUS);
  },

  configure: (config: SlackConfig): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SLACK_CONFIGURE, config);
  },

  sendMessage: (
    text: string,
    threadTs?: string
  ): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SLACK_SEND_MESSAGE, { text, threadTs });
  },

  notifyTaskEvent: (event: SlackTaskEvent): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SLACK_NOTIFY_TASK_EVENT, event);
  },

  requestReview: (request: SlackReviewRequest): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SLACK_REQUEST_REVIEW, request);
  },

  testConnection: (): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SLACK_TEST_CONNECTION);
  },
};
