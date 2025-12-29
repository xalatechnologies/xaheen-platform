/**
 * Event Replay System
 *
 * Provides time-travel debugging capabilities for the event bus:
 * - Filter events by type, source, time range
 * - Search events by payload content
 * - Replay events to reconstruct state
 * - Export event logs for analysis
 */

import { getEventBus } from './event-bus';
import type { Event, EventType } from './types';

export interface EventFilter {
  types?: EventType[];
  sources?: string[];
  projectId?: string;
  startTime?: number;
  endTime?: number;
  searchQuery?: string;
}

export interface EventReplayOptions {
  filter?: EventFilter;
  speed?: number; // Replay speed multiplier (1.0 = real-time, 0 = instant)
  skipDelay?: boolean; // Skip delays between events
  dryRun?: boolean; // Don't actually emit, just validate
}

export interface EventSnapshot {
  timestamp: number;
  events: Event[];
  metrics: Record<string, any>;
}

/**
 * Event Replay Service
 */
export class EventReplayService {
  private bus = getEventBus();
  private eventHistory: Event[] = [];
  private maxHistorySize = 10000; // Keep last 10k events in memory
  private isReplaying = false;

  constructor() {
    // Subscribe to all events to build history
    this.bus.on('*', (event) => {
      this.addToHistory(event);
    });
  }

  /**
   * Add event to history buffer
   */
  private addToHistory(event: Event): void {
    this.eventHistory.push(event);

    // Trim history if it exceeds max size
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory = this.eventHistory.slice(-this.maxHistorySize);
    }
  }

  /**
   * Filter events based on criteria
   */
  filterEvents(filter: EventFilter): Event[] {
    let filtered = [...this.eventHistory];

    // Filter by type
    if (filter.types && filter.types.length > 0) {
      filtered = filtered.filter(e => filter.types!.includes(e.type));
    }

    // Filter by source
    if (filter.sources && filter.sources.length > 0) {
      filtered = filtered.filter(e => filter.sources!.includes(e.source));
    }

    // Filter by project ID
    if (filter.projectId) {
      filtered = filtered.filter(e => e.projectId === filter.projectId);
    }

    // Filter by time range
    if (filter.startTime) {
      filtered = filtered.filter(e => e.timestamp >= filter.startTime!);
    }
    if (filter.endTime) {
      filtered = filtered.filter(e => e.timestamp <= filter.endTime!);
    }

    // Search by payload content
    if (filter.searchQuery) {
      const query = filter.searchQuery.toLowerCase();
      filtered = filtered.filter(e => {
        const payloadStr = JSON.stringify(e.payload).toLowerCase();
        return payloadStr.includes(query);
      });
    }

    return filtered;
  }

  /**
   * Get event timeline by time range
   */
  getTimeline(startTime: number, endTime: number): Event[] {
    return this.filterEvents({ startTime, endTime });
  }

  /**
   * Search events by payload content
   */
  search(query: string): Event[] {
    return this.filterEvents({ searchQuery: query });
  }

  /**
   * Get events of specific type
   */
  getEventsByType(type: EventType): Event[] {
    return this.filterEvents({ types: [type] });
  }

  /**
   * Get events from specific source
   */
  getEventsBySource(source: string): Event[] {
    return this.filterEvents({ sources: [source] });
  }

  /**
   * Replay events (re-emit them in order)
   */
  async replay(options: EventReplayOptions = {}): Promise<void> {
    if (this.isReplaying) {
      throw new Error('Replay already in progress');
    }

    this.isReplaying = true;

    try {
      // Get events to replay
      const events = options.filter ? this.filterEvents(options.filter) : this.eventHistory;

      console.log(`[EventReplay] Replaying ${events.length} events...`);

      if (options.dryRun) {
        console.log('[EventReplay] Dry run - events would be replayed:', events.length);
        return;
      }

      const speed = options.speed ?? 1.0;
      const skipDelay = options.skipDelay ?? (speed === 0);

      for (let i = 0; i < events.length; i++) {
        const event = events[i];

        // Calculate delay between events
        if (!skipDelay && i > 0) {
          const prevEvent = events[i - 1];
          const actualDelay = event.timestamp - prevEvent.timestamp;
          const replayDelay = actualDelay / speed;

          if (replayDelay > 0) {
            await this.sleep(replayDelay);
          }
        }

        // Re-emit event
        await this.bus.emit({
          type: event.type,
          source: `replay:${event.source}`,
          projectId: event.projectId,
          payload: event.payload
        });
      }

      console.log(`[EventReplay] Replay complete: ${events.length} events`);
    } finally {
      this.isReplaying = false;
    }
  }

  /**
   * Create snapshot of current state
   */
  createSnapshot(): EventSnapshot {
    return {
      timestamp: Date.now(),
      events: [...this.eventHistory],
      metrics: this.bus.getAllMetrics()
    };
  }

  /**
   * Restore from snapshot
   */
  restoreSnapshot(snapshot: EventSnapshot): void {
    this.eventHistory = [...snapshot.events];
    console.log(`[EventReplay] Restored snapshot from ${new Date(snapshot.timestamp).toISOString()}`);
  }

  /**
   * Export events as JSON
   */
  exportEvents(filter?: EventFilter): string {
    const events = filter ? this.filterEvents(filter) : this.eventHistory;
    return JSON.stringify(events, null, 2);
  }

  /**
   * Import events from JSON
   */
  importEvents(json: string): void {
    try {
      const events = JSON.parse(json) as Event[];
      this.eventHistory = events;
      console.log(`[EventReplay] Imported ${events.length} events`);
    } catch (error) {
      throw new Error(`Failed to import events: ${(error as Error).message}`);
    }
  }

  /**
   * Clear event history
   */
  clearHistory(): void {
    this.eventHistory = [];
    console.log('[EventReplay] History cleared');
  }

  /**
   * Get event statistics
   */
  getStatistics(): {
    totalEvents: number;
    eventsByType: Record<string, number>;
    eventsBySource: Record<string, number>;
    timeRange: { start: number; end: number } | null;
  } {
    const eventsByType: Record<string, number> = {};
    const eventsBySource: Record<string, number> = {};
    let minTime = Infinity;
    let maxTime = -Infinity;

    for (const event of this.eventHistory) {
      // Count by type
      eventsByType[event.type] = (eventsByType[event.type] || 0) + 1;

      // Count by source
      eventsBySource[event.source] = (eventsBySource[event.source] || 0) + 1;

      // Track time range
      if (event.timestamp < minTime) minTime = event.timestamp;
      if (event.timestamp > maxTime) maxTime = event.timestamp;
    }

    return {
      totalEvents: this.eventHistory.length,
      eventsByType,
      eventsBySource,
      timeRange: this.eventHistory.length > 0 ? { start: minTime, end: maxTime } : null
    };
  }

  /**
   * Helper: Sleep for milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get current history size
   */
  getHistorySize(): number {
    return this.eventHistory.length;
  }

  /**
   * Check if replay is in progress
   */
  isReplayInProgress(): boolean {
    return this.isReplaying;
  }
}

/**
 * Singleton instance
 */
let replayService: EventReplayService | null = null;

export function getEventReplayService(): EventReplayService {
  if (!replayService) {
    replayService = new EventReplayService();
  }
  return replayService;
}

/**
 * USAGE EXAMPLES:
 *
 * // Filter events by type and time range
 * const replay = getEventReplayService();
 * const bmadEvents = replay.filterEvents({
 *   types: ['bmad:artifact:approved', 'bmad:artifact:created'],
 *   startTime: Date.now() - 86400000 // Last 24 hours
 * });
 *
 * // Search events
 * const authEvents = replay.search('authentication');
 *
 * // Replay events at 2x speed
 * await replay.replay({
 *   filter: { types: ['agent:session:started', 'agent:session:ended'] },
 *   speed: 2.0
 * });
 *
 * // Create snapshot for debugging
 * const snapshot = replay.createSnapshot();
 * // ... do some testing ...
 * replay.restoreSnapshot(snapshot); // Restore to previous state
 *
 * // Export events for analysis
 * const json = replay.exportEvents({ projectId: 'my-project' });
 * fs.writeFileSync('events.json', json);
 *
 * // Get statistics
 * const stats = replay.getStatistics();
 * console.log(`Total events: ${stats.totalEvents}`);
 * console.log('Events by type:', stats.eventsByType);
 */
