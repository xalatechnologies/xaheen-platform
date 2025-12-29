/**
 * EventBus - Core event distribution system
 *
 * Non-breaking design: This event bus is additive and doesn't modify existing code.
 * Features can gradually adopt event emission while maintaining current functionality.
 */

import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import type {
  Event,
  EventHandler,
  EventSubscription,
  EventMetrics,
  VectorClock
} from './types';

// Memory limits to prevent unbounded growth
const MAX_METRICS_ENTRIES = 1000;
const MAX_VECTOR_CLOCK_SERVICES = 100;

export class EventBus {
  private emitter: EventEmitter;
  private subscriptions: Map<string, EventSubscription>;
  private vectorClock: VectorClock;
  private metrics: Map<string, EventMetrics>;
  private serviceName: string;

  constructor(serviceName: string = 'local') {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(100); // Allow many subscribers
    this.subscriptions = new Map();
    this.vectorClock = { [serviceName]: 0 };
    this.metrics = new Map();
    this.serviceName = serviceName;
  }

  /**
   * Emit an event to all matching subscribers
   * This is non-blocking and won't affect the caller's flow
   */
  async emit(event: Omit<Event, 'id' | 'timestamp' | 'vectorClock'>): Promise<void> {
    // Increment our vector clock
    this.vectorClock[this.serviceName]++;

    // Create full event with metadata
    const fullEvent: Event = {
      ...event,
      id: uuidv4(),
      timestamp: new Date(),
      vectorClock: { ...this.vectorClock }
    } as Event;

    const startTime = Date.now();

    try {
      // Get matching subscriptions
      const subscribers = this.getMatchingSubscriptions(fullEvent.type);

      // Sort by priority (lower number = higher priority)
      subscribers.sort((a, b) => a.priority - b.priority);

      // Execute handlers sequentially (to preserve ordering)
      for (const sub of subscribers) {
        try {
          await sub.handler(fullEvent);
          this.recordMetric(fullEvent.type, 'success', Date.now() - startTime);
        } catch (error) {
          console.error(`[EventBus] Handler error for ${fullEvent.type}:`, error);
          this.recordMetric(fullEvent.type, 'failure', Date.now() - startTime);

          // Emit error event (but don't throw - we don't want to break the caller)
          this.emitErrorEvent(fullEvent, error as Error);
        }
      }

      // Emit success metric event
      this.emitInternal('eventbus:event:processed', {
        eventType: fullEvent.type,
        eventId: fullEvent.id,
        duration: Date.now() - startTime
      });
    } catch (error) {
      console.error(`[EventBus] Critical error processing ${fullEvent.type}:`, error);
      this.recordMetric(fullEvent.type, 'failure', Date.now() - startTime);
    }
  }

  /**
   * Subscribe to events matching a pattern
   * Supports wildcards: 'kb:*', '*:document:created', 'kb:document:*'
   */
  on<T extends Event = Event>(
    pattern: string,
    handler: EventHandler<T>,
    priority: number = 50
  ): string {
    const subscriptionId = uuidv4();

    const subscription: EventSubscription = {
      id: subscriptionId,
      pattern,
      handler: handler as EventHandler,
      priority
    };

    this.subscriptions.set(subscriptionId, subscription);

    return subscriptionId;
  }

  /**
   * Subscribe to multiple patterns
   */
  onMany(patterns: string[], handler: EventHandler, priority: number = 50): string[] {
    return patterns.map(pattern => this.on(pattern, handler, priority));
  }

  /**
   * Unsubscribe from events
   */
  off(subscriptionId: string): boolean {
    return this.subscriptions.delete(subscriptionId);
  }

  /**
   * Unsubscribe multiple subscriptions
   */
  offMany(subscriptionIds: string[]): void {
    subscriptionIds.forEach(id => this.off(id));
  }

  /**
   * Get all subscriptions matching an event type
   */
  private getMatchingSubscriptions(eventType: string): EventSubscription[] {
    const matching: EventSubscription[] = [];

    for (const sub of this.subscriptions.values()) {
      if (this.matchesPattern(eventType, sub.pattern)) {
        matching.push(sub);
      }
    }

    return matching;
  }

  /**
   * Check if an event type matches a subscription pattern
   * Supports wildcards: 'kb:*', '*:document:created', 'kb:document:*'
   */
  private matchesPattern(eventType: string, pattern: string): boolean {
    // Exact match
    if (eventType === pattern) {
      return true;
    }

    // Wildcard match
    if (pattern.includes('*')) {
      const regexPattern = pattern
        .replace(/\*/g, '.*')
        .replace(/:/g, '\\:');
      const regex = new RegExp(`^${regexPattern}$`);
      return regex.test(eventType);
    }

    return false;
  }

  /**
   * Update vector clock from external event (for distributed consistency)
   * Limits service count to prevent unbounded memory growth
   */
  updateVectorClock(externalClock: VectorClock): void {
    for (const [service, timestamp] of Object.entries(externalClock)) {
      // Skip if we'd exceed the limit and this is a new service
      if (!(service in this.vectorClock) &&
          Object.keys(this.vectorClock).length >= MAX_VECTOR_CLOCK_SERVICES) {
        continue;
      }
      const current = this.vectorClock[service] || 0;
      this.vectorClock[service] = Math.max(current, timestamp);
    }
    // Increment our own clock
    this.vectorClock[this.serviceName]++;
  }

  /**
   * Check if event A happened before event B (causality)
   */
  happenedBefore(clockA: VectorClock, clockB: VectorClock): boolean {
    let allLessOrEqual = true;
    let atLeastOneLess = false;

    for (const service of Object.keys({ ...clockA, ...clockB })) {
      const a = clockA[service] || 0;
      const b = clockB[service] || 0;

      if (a > b) {
        return false; // A is not less than B
      }
      if (a < b) {
        atLeastOneLess = true;
      }
    }

    return allLessOrEqual && atLeastOneLess;
  }

  /**
   * Check if two events are concurrent (neither happened before the other)
   */
  areConcurrent(clockA: VectorClock, clockB: VectorClock): boolean {
    return !this.happenedBefore(clockA, clockB) && !this.happenedBefore(clockB, clockA);
  }

  /**
   * Record metrics for monitoring
   * Limits metrics map size to prevent unbounded memory growth
   */
  private recordMetric(eventType: string, result: 'success' | 'failure', latency: number): void {
    // Enforce metrics size limit - remove oldest entries when limit exceeded
    if (!this.metrics.has(eventType) && this.metrics.size >= MAX_METRICS_ENTRIES) {
      // Remove the oldest entry (first key in Map preserves insertion order)
      const oldestKey = this.metrics.keys().next().value;
      if (oldestKey) {
        this.metrics.delete(oldestKey);
      }
    }

    const existing = this.metrics.get(eventType) || {
      eventType,
      count: 0,
      successCount: 0,
      failureCount: 0,
      averageLatency: 0,
      p95Latency: 0,
      p99Latency: 0
    };

    existing.count++;
    if (result === 'success') {
      existing.successCount++;
    } else {
      existing.failureCount++;
    }

    // Simple moving average for latency
    existing.averageLatency =
      (existing.averageLatency * (existing.count - 1) + latency) / existing.count;

    this.metrics.set(eventType, existing);
  }

  /**
   * Get metrics for a specific event type
   */
  getMetrics(eventType: string): EventMetrics | undefined {
    return this.metrics.get(eventType);
  }

  /**
   * Get all metrics
   */
  getAllMetrics(): EventMetrics[] {
    return Array.from(this.metrics.values());
  }

  /**
   * Reset metrics (for testing or periodic cleanup)
   */
  resetMetrics(): void {
    this.metrics.clear();
  }

  /**
   * Emit internal event (for monitoring, doesn't trigger user handlers)
   */
  private emitInternal(type: string, payload: Record<string, unknown>): void {
    this.emitter.emit('__internal__', { type, payload, timestamp: new Date() });
  }

  /**
   * Subscribe to internal events (for monitoring dashboard)
   */
  onInternal(handler: (event: { type: string; payload: Record<string, unknown>; timestamp: Date }) => void): void {
    this.emitter.on('__internal__', handler);
  }

  /**
   * Emit error event when handler fails
   */
  private emitErrorEvent(originalEvent: Event, error: Error): void {
    this.emitInternal('eventbus:handler:error', {
      eventType: originalEvent.type,
      eventId: originalEvent.id,
      error: error.message,
      stack: error.stack
    });
  }

  /**
   * Get current state (for debugging)
   */
  getState(): {
    vectorClock: VectorClock;
    subscriptionCount: number;
    metricsCount: number;
  } {
    return {
      vectorClock: { ...this.vectorClock },
      subscriptionCount: this.subscriptions.size,
      metricsCount: this.metrics.size
    };
  }

  /**
   * Cleanup - remove all subscriptions, metrics, and listeners
   * Should be called on app shutdown to prevent memory leaks
   */
  dispose(): void {
    this.subscriptions.clear();
    this.metrics.clear();
    this.vectorClock = { [this.serviceName]: 0 };
    this.emitter.removeAllListeners();
  }
}

// Singleton instance for the app
let globalEventBus: EventBus | null = null;

/**
 * Get the global event bus instance
 * Non-breaking: This doesn't affect existing code until they call this function
 */
export function getEventBus(): EventBus {
  if (!globalEventBus) {
    globalEventBus = new EventBus('local');
  }
  return globalEventBus;
}

/**
 * Create a new isolated event bus (for testing or multi-project scenarios)
 */
export function createEventBus(serviceName: string): EventBus {
  return new EventBus(serviceName);
}
