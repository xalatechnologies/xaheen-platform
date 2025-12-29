/**
 * TypeScript definitions for Event Bus IPC API
 */

export interface EventFilter {
  types?: string[];
  sources?: string[];
  projectId?: string;
  startTime?: number;
  endTime?: number;
  searchQuery?: string;
}

export interface EventReplayOptions {
  filter?: EventFilter;
  speed?: number;
  skipDelay?: boolean;
  dryRun?: boolean;
}

export interface EventSnapshot {
  timestamp: number;
  events: Event[];
  metrics: Record<string, any>;
}

export interface EventStats {
  totalEvents: number;
  eventsByType: Record<string, number>;
  eventsBySource: Record<string, number>;
  timeRange: { start: number; end: number } | null;
}

declare global {
  interface Window {
    electronAPI: {
      eventBus: {
        // Existing metrics handler
        getMetrics: () => Promise<{
          success: boolean;
          data?: {
            events: Record<string, any>;
            local: { pending: number; processing: number };
            cloud: { pending: number; processing: number };
          };
          error?: string;
        }>;

        // Event replay handlers
        replayFilter: (filter: EventFilter) => Promise<{
          success: boolean;
          events?: Event[];
          error?: string;
        }>;

        replaySearch: (query: string) => Promise<{
          success: boolean;
          events?: Event[];
          error?: string;
        }>;

        replayReplay: (options: EventReplayOptions) => Promise<{
          success: boolean;
          error?: string;
        }>;

        replaySnapshot: () => Promise<{
          success: boolean;
          snapshot?: EventSnapshot;
          error?: string;
        }>;

        replayRestore: (snapshot: EventSnapshot) => Promise<{
          success: boolean;
          error?: string;
        }>;

        replayExport: (filter?: EventFilter) => Promise<{
          success: boolean;
          json?: string;
          error?: string;
        }>;

        replayStats: () => Promise<{
          success: boolean;
          stats?: EventStats;
          error?: string;
        }>;

        replayClear: () => Promise<{
          success: boolean;
          error?: string;
        }>;
      };
    };
  }
}

export {};
