/**
 * Slack Notifier
 * 
 * Sends notifications to Slack and handles commands.
 */

import { createLogger } from '../lib/logger.js';

const logger = createLogger('slack');

export interface SlackEvent {
  type: string;
  message: string;
  timestamp: string;
  taskId?: string;
  data?: Record<string, unknown>;
}

interface SlackConfig {
  botToken: string;
  signingSecret: string;
  appToken?: string;
  channel: string;
}

export class SlackNotifier {
  private config: SlackConfig;
  private isRunning = false;

  constructor() {
    this.config = {
      botToken: process.env.SLACK_BOT_TOKEN || '',
      signingSecret: process.env.SLACK_SIGNING_SECRET || '',
      appToken: process.env.SLACK_APP_TOKEN,
      channel: process.env.SLACK_CHANNEL || '#auto-claude',
    };
  }

  async start(): Promise<void> {
    if (!this.config.botToken) {
      throw new Error('SLACK_BOT_TOKEN is required');
    }

    logger.info('Starting Slack notifier', { channel: this.config.channel });
    
    // TODO: Initialize @slack/bolt app for full bidirectional communication
    // For now, we'll use simple webhook-style notifications
    
    this.isRunning = true;
    logger.info('Slack notifier started');
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    logger.info('Slack notifier stopped');
  }

  async notify(event: SlackEvent): Promise<void> {
    if (!this.isRunning) {
      logger.warn('Slack notifier not running, skipping notification');
      return;
    }

    try {
      const blocks = this.formatEventBlocks(event);
      await this.postMessage(blocks);
      logger.debug('Slack notification sent', { type: event.type });
    } catch (error) {
      logger.error('Failed to send Slack notification', { error, event });
    }
  }

  private async postMessage(blocks: SlackBlock[]): Promise<void> {
    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.botToken}`,
      },
      body: JSON.stringify({
        channel: this.config.channel,
        blocks,
      }),
    });

    if (!response.ok) {
      throw new Error(`Slack API error: ${response.status}`);
    }

    const data = await response.json() as { ok: boolean; error?: string };
    if (!data.ok) {
      throw new Error(`Slack API error: ${data.error}`);
    }
  }

  private formatEventBlocks(event: SlackEvent): SlackBlock[] {
    const emoji = this.getEventEmoji(event.type);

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
            text: { type: 'mrkdwn', text: `Task: \`${event.taskId}\` | ${event.timestamp}` },
          },
        ],
      });
    }

    // Add action buttons for review events
    if (event.type === 'review_required' && event.taskId) {
      blocks.push({
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: '✅ Approve' },
            style: 'primary',
            action_id: `approve_${event.taskId}`,
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: '❌ Reject' },
            style: 'danger',
            action_id: `reject_${event.taskId}`,
          },
        ],
      });
    }

    return blocks;
  }

  private getEventEmoji(type: string): string {
    const emojis: Record<string, string> = {
      server_started: '🟢',
      server_stopped: '🔴',
      task_started: '🚀',
      task_completed: '✅',
      task_failed: '❌',
      review_required: '👀',
      agent_stuck: '🆘',
      provider_offline: '⚠️',
      provider_online: '✨',
    };
    return emojis[type] || '📢';
  }

  private getEventColor(type: string): string {
    const colors: Record<string, string> = {
      server_started: 'good',
      task_completed: 'good',
      task_failed: 'danger',
      review_required: 'warning',
      agent_stuck: 'danger',
    };
    return colors[type] || '';
  }

  private formatEventType(type: string): string {
    return type
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
}

// Slack Block Kit types (simplified)
interface SlackBlock {
  type: string;
  text?: {
    type: string;
    text: string;
  };
  elements?: Array<{
    type: string;
    text?: { type: string; text: string };
    style?: string;
    action_id?: string;
  }>;
}
