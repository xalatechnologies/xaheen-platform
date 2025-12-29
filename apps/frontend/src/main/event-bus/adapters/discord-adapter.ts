/**
 * Discord Adapter - Team Notifications
 *
 * Sends notifications to Discord channels for:
 * - BMAD artifact approvals
 * - Agent completions/failures
 * - Critical events
 *
 * Configuration via environment variables:
 * - DISCORD_WEBHOOK_URL: Webhook URL
 */

import { getEventBus } from '../event-bus';
import type { Event } from '../types';

export interface DiscordConfig {
  webhookUrl?: string;
  username?: string;
  avatarUrl?: string;
  enabled: boolean;
}

export interface ServiceAdapter {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  sync(event: Event): Promise<void>;
}

export class DiscordAdapter implements ServiceAdapter {
  private config: DiscordConfig;
  private connected: boolean = false;

  constructor(config: DiscordConfig) {
    this.config = {
      username: 'XAHEEN Bot',
      ...config,
    };
  }

  async connect(): Promise<void> {
    if (!this.config.webhookUrl || !this.config.enabled) {
      console.warn('[DiscordAdapter] Webhook URL not configured or disabled');
      return;
    }

    try {
      // Test webhook
      await this.sendMessage({
        content: '🤖 XAHEEN EventBus connected',
      });

      this.connected = true;
      console.warn('[DiscordAdapter] ✓ Connected');

      // Subscribe to relevant events
      const bus = getEventBus();
      bus.on('bmad:artifact:approved', this.handleArtifactApproved.bind(this));
      bus.on('agent:session:ended', this.handleAgentSessionEnded.bind(this));
      bus.on('agent:subtask:failed', this.handleSubtaskFailed.bind(this));
    } catch (error) {
      console.error('[DiscordAdapter] Connection failed:', error);
      this.connected = false;
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    console.warn('[DiscordAdapter] Disconnected');
  }

  isConnected(): boolean {
    return this.connected;
  }

  async sync(event: Event): Promise<void> {
    // Implemented by specific event handlers
  }

  /**
   * Send notification when BMAD artifact is approved
   */
  private async handleArtifactApproved(event: Event): Promise<void> {
    if (event.type !== 'bmad:artifact:approved' || !this.connected) return;

    const { artifactType, title, phase, contentPreview, approvedAt } = event.payload;

    await this.sendMessage({
      embeds: [
        {
          title: '🎉 BMAD Artifact Approved',
          color: 0x36a64f, // Green
          fields: [
            {
              name: 'Type',
              value: artifactType.toUpperCase(),
              inline: true,
            },
            {
              name: 'Phase',
              value: phase,
              inline: true,
            },
            {
              name: 'Title',
              value: title,
              inline: false,
            },
            {
              name: 'Preview',
              value: `\`\`\`\n${contentPreview.substring(0, 200)}${contentPreview.length > 200 ? '...' : ''}\n\`\`\``,
              inline: false,
            },
          ],
          timestamp: approvedAt,
          footer: {
            text: 'XAHEEN Event Bus',
          },
        },
      ],
    });

    console.warn(`[DiscordAdapter] Sent approval notification for ${artifactType}: ${title}`);
  }

  /**
   * Send notification when agent session ends
   */
  private async handleAgentSessionEnded(event: Event): Promise<void> {
    if (event.type !== 'agent:session:ended' || !this.connected) return;

    const { agentType, success, duration, summary, error } = event.payload;

    const icon = success ? '✅' : '❌';
    const color = success ? 0x36a64f : 0xff0000; // Green or Red

    await this.sendMessage({
      embeds: [
        {
          title: `${icon} Agent ${success ? 'Completed' : 'Failed'}: ${agentType}`,
          color,
          fields: [
            {
              name: 'Duration',
              value: `${(duration / 1000).toFixed(1)}s`,
              inline: true,
            },
            ...(summary
              ? [
                  {
                    name: 'Summary',
                    value: summary,
                    inline: false,
                  },
                ]
              : []),
            ...(error
              ? [
                  {
                    name: 'Error',
                    value: `\`\`\`\n${error}\n\`\`\``,
                    inline: false,
                  },
                ]
              : []),
          ],
          timestamp: new Date().toISOString(),
          footer: {
            text: 'XAHEEN Event Bus',
          },
        },
      ],
    });

    console.warn(
      `[DiscordAdapter] Sent session notification for ${agentType}: ${success ? 'Success' : 'Failed'}`
    );
  }

  /**
   * Send alert when subtask fails
   */
  private async handleSubtaskFailed(event: Event): Promise<void> {
    if (event.type !== 'agent:subtask:failed' || !this.connected) return;

    const { description, error } = event.payload;

    await this.sendMessage({
      embeds: [
        {
          title: '⚠️ Subtask Failed',
          color: 0xff9900, // Orange
          fields: [
            {
              name: 'Task',
              value: description,
              inline: false,
            },
            {
              name: 'Error',
              value: `\`${error}\``,
              inline: false,
            },
          ],
          timestamp: new Date().toISOString(),
          footer: {
            text: 'XAHEEN Event Bus',
          },
        },
      ],
    });

    console.warn(`[DiscordAdapter] Sent failure alert for: ${description}`);
  }

  /**
   * Send message to Discord webhook
   */
  private async sendMessage(payload: Record<string, unknown>): Promise<void> {
    if (!this.config.webhookUrl) {
      throw new Error('Discord webhook URL not configured');
    }

    const response = await fetch(this.config.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: this.config.username,
        avatar_url: this.config.avatarUrl,
        ...payload,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Discord API error: ${response.status} ${text}`);
    }
  }
}

// Singleton instance
let discordAdapter: DiscordAdapter | null = null;

export async function createDiscordAdapter(config: DiscordConfig): Promise<DiscordAdapter> {
  if (!discordAdapter) {
    discordAdapter = new DiscordAdapter(config);
    await discordAdapter.connect();
  }
  return discordAdapter;
}

export function getDiscordAdapter(): DiscordAdapter | null {
  return discordAdapter;
}
