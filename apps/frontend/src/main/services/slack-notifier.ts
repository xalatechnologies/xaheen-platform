/**
 * Slack Notifier Service
 * Sends notifications to Slack for task events and handles incoming commands
 */

import { EventEmitter } from 'events';

interface SlackConfig {
  botToken: string;
  channel: string;
  signingSecret?: string;
  appToken?: string;
  enabled: boolean;
}

interface SlackMessage {
  channel: string;
  text: string;
  blocks?: SlackBlock[];
  thread_ts?: string;
}

interface SlackBlock {
  type: string;
  text?: {
    type: string;
    text: string;
    emoji?: boolean;
  };
  elements?: SlackBlockElement[];
  accessory?: SlackBlockElement;
}

interface SlackBlockElement {
  type: string;
  text?: {
    type: string;
    text: string;
    emoji?: boolean;
  };
  action_id?: string;
  value?: string;
  style?: string;
}

export type TaskEventType =
  | 'task_started'
  | 'task_progress'
  | 'task_completed'
  | 'task_failed'
  | 'task_paused'
  | 'review_required'
  | 'agent_swapped'
  | 'provider_fallback';

export interface TaskEvent {
  type: TaskEventType;
  taskId: string;
  taskName?: string;
  message: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

export class SlackNotifierService extends EventEmitter {
  private config: SlackConfig;
  private taskThreads: Map<string, string> = new Map();

  constructor() {
    super();
    this.config = {
      botToken: process.env.SLACK_BOT_TOKEN || '',
      channel: process.env.SLACK_CHANNEL || '#auto-claude',
      signingSecret: process.env.SLACK_SIGNING_SECRET,
      appToken: process.env.SLACK_APP_TOKEN,
      enabled: false,
    };
    this.config.enabled = !!this.config.botToken;
  }

  /**
   * Update configuration dynamically
   */
  configure(config: Partial<SlackConfig>): void {
    this.config = { ...this.config, ...config };
    this.config.enabled = !!this.config.botToken;
  }

  /**
   * Check if Slack is enabled and configured
   */
  isEnabled(): boolean {
    return this.config.enabled;
  }

  /**
   * Get current configuration status
   */
  getStatus(): { enabled: boolean; channel: string; connected: boolean } {
    return {
      enabled: this.config.enabled,
      channel: this.config.channel,
      connected: this.config.enabled,
    };
  }

  /**
   * Send a task event notification
   */
  async notifyTaskEvent(event: TaskEvent): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    try {
      const blocks = this.formatEventBlocks(event);
      const threadTs = this.taskThreads.get(event.taskId);

      const response = await this.postMessage({
        channel: this.config.channel,
        text: `${this.getEventEmoji(event.type)} ${event.message}`,
        blocks,
        thread_ts: threadTs,
      });

      if (event.type === 'task_started' && response?.ts) {
        this.taskThreads.set(event.taskId, response.ts);
      }

      if (event.type === 'task_completed' || event.type === 'task_failed') {
        this.taskThreads.delete(event.taskId);
      }
    } catch (error) {
      console.error('[slack] Failed to send notification:', error);
    }
  }

  /**
   * Send a simple text message
   */
  async sendMessage(text: string, threadTs?: string): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    await this.postMessage({
      channel: this.config.channel,
      text,
      thread_ts: threadTs,
    });
  }

  /**
   * Request human review for a task
   */
  async requestReview(
    taskId: string,
    taskName: string,
    reason: string,
    options?: { files?: string[]; diff?: string }
  ): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    const blocks: SlackBlock[] = [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: '🔍 Review Required',
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Task:* ${taskName}\n*Reason:* ${reason}`,
        },
      },
    ];

    if (options?.files?.length) {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Files changed:*\n${options.files.map((f) => `• \`${f}\``).join('\n')}`,
        },
      });
    }

    blocks.push({
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: {
            type: 'plain_text',
            text: '✅ Approve',
            emoji: true,
          },
          style: 'primary',
          action_id: `approve_${taskId}`,
          value: taskId,
        },
        {
          type: 'button',
          text: {
            type: 'plain_text',
            text: '❌ Reject',
            emoji: true,
          },
          style: 'danger',
          action_id: `reject_${taskId}`,
          value: taskId,
        },
        {
          type: 'button',
          text: {
            type: 'plain_text',
            text: '💬 Comment',
            emoji: true,
          },
          action_id: `comment_${taskId}`,
          value: taskId,
        },
      ],
    });

    const threadTs = this.taskThreads.get(taskId);
    await this.postMessage({
      channel: this.config.channel,
      text: `🔍 Review required for task: ${taskName}`,
      blocks,
      thread_ts: threadTs,
    });
  }

  /**
   * Post message to Slack API
   */
  private async postMessage(
    message: SlackMessage
  ): Promise<{ ok: boolean; ts?: string; error?: string }> {
    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.botToken}`,
      },
      body: JSON.stringify(message),
    });

    const data = (await response.json()) as { ok: boolean; ts?: string; error?: string };

    if (!data.ok) {
      throw new Error(`Slack API error: ${data.error}`);
    }

    return data;
  }

  /**
   * Format event into Slack blocks
   */
  private formatEventBlocks(event: TaskEvent): SlackBlock[] {
    const emoji = this.getEventEmoji(event.type);
    const color = this.getEventColor(event.type);

    const blocks: SlackBlock[] = [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `${emoji} *${this.formatEventType(event.type)}*\n${event.message}`,
        },
      },
    ];

    if (event.taskId) {
      blocks.push({
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: {
              type: 'mrkdwn',
              text: `Task: \`${event.taskId}\` | ${event.timestamp}`,
            },
          },
        ],
      });
    }

    if (event.details) {
      const detailsText = Object.entries(event.details)
        .map(([key, value]) => `• *${key}:* ${value}`)
        .join('\n');

      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: detailsText,
        },
      });
    }

    return blocks;
  }

  /**
   * Get emoji for event type
   */
  private getEventEmoji(type: TaskEventType): string {
    const emojis: Record<TaskEventType, string> = {
      task_started: '🚀',
      task_progress: '⏳',
      task_completed: '✅',
      task_failed: '❌',
      task_paused: '⏸️',
      review_required: '🔍',
      agent_swapped: '🔄',
      provider_fallback: '⚠️',
    };
    return emojis[type] || '📌';
  }

  /**
   * Get color for event type (for attachments)
   */
  private getEventColor(type: TaskEventType): string {
    const colors: Record<TaskEventType, string> = {
      task_started: '#2196F3',
      task_progress: '#FF9800',
      task_completed: '#4CAF50',
      task_failed: '#F44336',
      task_paused: '#9E9E9E',
      review_required: '#9C27B0',
      agent_swapped: '#00BCD4',
      provider_fallback: '#FFC107',
    };
    return colors[type] || '#607D8B';
  }

  /**
   * Format event type for display
   */
  private formatEventType(type: TaskEventType): string {
    return type
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
}

export const slackNotifier = new SlackNotifierService();
