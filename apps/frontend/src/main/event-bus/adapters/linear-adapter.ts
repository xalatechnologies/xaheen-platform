/**
 * Linear Service Adapter
 * Automatically creates and updates Linear issues based on project events
 */

import type { Event, ServiceAdapter } from '../types';
import { getEventBus } from '../event-bus';

interface LinearConfig {
  apiKey?: string;
  teamId?: string;
  enabled: boolean;
}

export class LinearAdapter implements ServiceAdapter {
  name = 'linear';
  private config: LinearConfig;
  private connected = false;

  constructor(config: LinearConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    if (!this.config.enabled || !this.config.apiKey) {
      console.warn('[LinearAdapter] Disabled - no API key configured');
      return;
    }

    try {
      // Test Linear API connection
      const response = await fetch('https://api.linear.app/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': this.config.apiKey
        },
        body: JSON.stringify({
          query: '{ viewer { id name } }'
        })
      });

      if (!response.ok) {
        throw new Error(`Linear API error: ${response.statusText}`);
      }

      this.connected = true;
      console.warn('[LinearAdapter] ✓ Connected');

      // Subscribe to relevant events
      const bus = getEventBus();
      bus.on('bmad:artifact:approved', this.handleArtifactApproved.bind(this));
      bus.on('kb:document:created', this.handleDocumentCreated.bind(this));

    } catch (error) {
      console.error('[LinearAdapter] Connection failed:', error);
      this.connected = false;
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    console.warn('[LinearAdapter] Disconnected');
  }

  isConnected(): boolean {
    return this.connected;
  }

  async sync(event: Event): Promise<void> {
    // Implemented by specific event handlers
  }

  /**
   * Create Linear issue when BMAD artifact is approved
   * Uses rich payload with title, contentPreview, and metadata
   */
  private async handleArtifactApproved(event: Event): Promise<void> {
    if (event.type !== 'bmad:artifact:approved' || !this.connected) return;

    const {
      artifactId,
      specId,
      title,
      artifactType,
      contentPreview,
      summary,
      phase,
      linkedTasks,
      requiresFullContent,
    } = event.payload;

    try {
      // Build rich issue description from payload
      const description = [
        `# ${title}`,
        '',
        `**Type:** ${artifactType}`,
        `**Phase:** ${phase}`,
        `**Artifact ID:** ${artifactId}`,
        '',
        '## Summary',
        summary || 'No summary available',
        '',
        '## Content Preview',
        contentPreview,
        requiresFullContent ? '\n\n*...content truncated, full artifact available in project*' : '',
        '',
        linkedTasks && linkedTasks.length > 0
          ? `## Linked Tasks\n${linkedTasks.map((t: string) => `- ${t}`).join('\n')}`
          : '',
        '',
        '---',
        `*Auto-generated from BMAD artifact approval*`,
      ]
        .filter(Boolean)
        .join('\n');

      await this.createIssue({
        title: `[BMAD] ${artifactType.toUpperCase()}: ${title}`,
        description,
        labels: ['bmad', 'approved', artifactType, phase],
      });

      console.warn(
        `[LinearAdapter] Created issue for ${artifactType}: ${title} (${artifactId})`
      );
    } catch (error) {
      console.error('[LinearAdapter] Failed to create issue:', error);
    }
  }

  /**
   * Create Linear issue for architectural documents
   */
  private async handleDocumentCreated(event: Event): Promise<void> {
    if (event.type !== 'kb:document:created' || !this.connected) return;

    const { category, name } = event.payload;

    // Only create issues for architectural/decision documents
    if (!['architecture', 'decisions', 'design'].includes(category)) {
      return;
    }

    try {
      await this.createIssue({
        title: `Review: ${name}`,
        description: `New ${category} document created: ${name}\n\nProject: ${event.projectId}\n\nPlease review and approve.`,
        labels: ['documentation', category]
      });

      console.warn(`[LinearAdapter] Created review issue for: ${name}`);
    } catch (error) {
      console.error('[LinearAdapter] Failed to create issue:', error);
    }
  }

  /**
   * Create Linear issue via GraphQL API
   */
  private async createIssue(params: {
    title: string;
    description: string;
    labels?: string[];
  }): Promise<string> {
    if (!this.config.apiKey || !this.config.teamId) {
      throw new Error('Linear API key or team ID not configured');
    }

    const mutation = `
      mutation CreateIssue($teamId: String!, $title: String!, $description: String!) {
        issueCreate(input: {
          teamId: $teamId
          title: $title
          description: $description
        }) {
          success
          issue {
            id
            identifier
            url
          }
        }
      }
    `;

    const response = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': this.config.apiKey
      },
      body: JSON.stringify({
        query: mutation,
        variables: {
          teamId: this.config.teamId,
          title: params.title,
          description: params.description
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Linear API error: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.errors) {
      throw new Error(`Linear GraphQL error: ${data.errors[0].message}`);
    }

    return data.data.issueCreate.issue.id;
  }
}

/**
 * Factory function to create and connect adapter
 */
export async function createLinearAdapter(config: LinearConfig): Promise<LinearAdapter> {
  const adapter = new LinearAdapter(config);
  await adapter.connect();
  return adapter;
}
