/**
 * Supabase Service Adapter
 * Syncs all events to Supabase for cloud backup and cross-device sync
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Event, ServiceAdapter } from '../types';
import { getEventBus } from '../event-bus';

export class SupabaseAdapter implements ServiceAdapter {
  name = 'supabase';
  private client: SupabaseClient | null = null;
  private connected = false;

  constructor(client?: SupabaseClient) {
    if (client) {
      this.client = client;
    }
  }

  async connect(): Promise<void> {
    if (!this.client) {
      console.warn('[SupabaseAdapter] No client configured - running in offline mode');
      return;
    }

    try {
      // Test connection
      const { error } = await this.client.from('event_log').select('id').limit(1);
      if (error && !error.message.includes('relation "event_log" does not exist')) {
        throw error;
      }

      this.connected = true;
      console.warn('[SupabaseAdapter] ✓ Connected');

      // Subscribe to all events for cloud backup
      const bus = getEventBus();
      bus.on('*', this.handleEvent.bind(this));

    } catch (error) {
      console.error('[SupabaseAdapter] Connection failed:', error);
      this.connected = false;
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    console.warn('[SupabaseAdapter] Disconnected');
  }

  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Sync event to Supabase
   */
  async sync(event: Event): Promise<void> {
    if (!this.client || !this.connected) {
      return; // Silently skip if not connected
    }

    try {
      const { error } = await this.client.from('event_log').insert({
        id: event.id,
        event_type: event.type,
        source: event.source,
        project_id: event.projectId,
        payload: event.payload,
        vector_clock: event.vectorClock,
        caused_by: event.causedBy,
        user_id: event.userId,
        agent_id: event.agentId,
        created_at: event.timestamp.toISOString()
      });

      if (error) {
        // If table doesn't exist, that's ok - schema might not be deployed yet
        if (!error.message.includes('relation "event_log" does not exist')) {
          console.error('[SupabaseAdapter] Sync failed:', error.message);
        }
      }
    } catch (error) {
      console.error('[SupabaseAdapter] Sync error:', error);
    }
  }

  /**
   * Handle event from bus
   */
  private async handleEvent(event: Event): Promise<void> {
    // Filter out internal events
    if (event.source === 'internal' || event.type.startsWith('eventbus:')) {
      return;
    }

    await this.sync(event);
  }
}

/**
 * Factory function to create and connect adapter
 */
export async function createSupabaseAdapter(client?: SupabaseClient): Promise<SupabaseAdapter> {
  const adapter = new SupabaseAdapter(client);
  await adapter.connect();
  return adapter;
}
