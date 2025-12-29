/**
 * Event Bus Types
 * Core type definitions for the event-driven integration system
 */

// ============================================================================
// Event Types
// ============================================================================

/**
 * Base event structure - all events inherit from this
 */
export interface BaseEvent {
  id: string;
  type: string;
  source: string;
  projectId: string;
  timestamp: Date;
  vectorClock: VectorClock;
  causedBy?: string; // Event ID that caused this event (causality chain)
  userId?: string;
  agentId?: string;
}

/**
 * Vector clock for distributed causality tracking
 * Allows us to determine if events happened before, after, or concurrently
 */
export interface VectorClock {
  [service: string]: number;
}

// ============================================================================
// Specific Event Types (Discriminated Union)
// ============================================================================

export interface KBDocumentCreatedEvent extends BaseEvent {
  type: 'kb:document:created';
  payload: {
    documentId: string;
    category: string;
    name: string;
    content: string;
    size: number;
  };
}

export interface KBDocumentUpdatedEvent extends BaseEvent {
  type: 'kb:document:updated';
  payload: {
    documentId: string;
    content: string;
    previousHash: string;
    currentHash: string;
  };
}

export interface KBDocumentDeletedEvent extends BaseEvent {
  type: 'kb:document:deleted';
  payload: {
    documentId: string;
  };
}

export interface KBDocumentSummaryGeneratedEvent extends BaseEvent {
  type: 'kb:document:summary_generated';
  payload: {
    documentId: string;
    summary: {
      summary?: string;
      keyPoints?: string[];
      actionItems?: string[];
      tags?: string[];
      relatedConcepts?: string[];
    };
  };
}

export interface BMADArtifactCreatedEvent extends BaseEvent {
  type: 'bmad:artifact:created';
  payload: {
    artifactId: string;
    type: string;
    title: string;
    content: string;
    specId: string;
  };
}

export interface BMADArtifactApprovedEvent extends BaseEvent {
  type: 'bmad:artifact:approved';
  payload: {
    artifactId: string;
    approvedBy: string;
    specId: string;
  };
}

export interface LinearIssueCreatedEvent extends BaseEvent {
  type: 'linear:issue:created';
  payload: {
    issueId: string;
    title: string;
    description: string;
    status: string;
    assignee?: string;
    url: string;
  };
}

export interface LinearIssueUpdatedEvent extends BaseEvent {
  type: 'linear:issue:updated';
  payload: {
    issueId: string;
    changes: {
      status?: string;
      assignee?: string;
      title?: string;
      description?: string;
    };
  };
}

export interface GitHubPROpenedEvent extends BaseEvent {
  type: 'github:pr:opened';
  payload: {
    prNumber: number;
    title: string;
    description: string;
    branch: string;
    author: string;
    url: string;
  };
}

export interface GitHubPRMergedEvent extends BaseEvent {
  type: 'github:pr:merged';
  payload: {
    prNumber: number;
    mergedBy: string;
    mergedAt: Date;
  };
}

export interface ContextIndexRegeneratedEvent extends BaseEvent {
  type: 'context:index:regenerated';
  payload: {
    indexPath: string;
    filesAnalyzed: number;
    insights: string[];
  };
}

export interface GraphitiNodeAddedEvent extends BaseEvent {
  type: 'graphiti:node:added';
  payload: {
    nodeId: string;
    nodeType: string;
    content: string;
    relations: Array<{ target: string; type: string }>;
  };
}

export interface AgentSubtaskCompletedEvent extends BaseEvent {
  type: 'agent:subtask:completed';
  payload: {
    agentId: string;
    subtaskId: string;
    result: 'success' | 'failure';
    details: string;
  };
}

// Discriminated union of all event types
export type Event =
  | KBDocumentCreatedEvent
  | KBDocumentUpdatedEvent
  | KBDocumentDeletedEvent
  | KBDocumentSummaryGeneratedEvent
  | BMADArtifactCreatedEvent
  | BMADArtifactApprovedEvent
  | LinearIssueCreatedEvent
  | LinearIssueUpdatedEvent
  | GitHubPROpenedEvent
  | GitHubPRMergedEvent
  | ContextIndexRegeneratedEvent
  | GraphitiNodeAddedEvent
  | AgentSubtaskCompletedEvent;

// ============================================================================
// Job Queue Types
// ============================================================================

export type JobPriority = 'critical' | 'high' | 'medium' | 'low' | 'scheduled';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface Job<TPayload = Record<string, unknown>, TResult = Record<string, unknown>> {
  id: string;
  type: string;
  priority: JobPriority;
  status: JobStatus;
  payload: TPayload;
  result?: TResult;
  error?: string;
  retries: number;
  maxRetries: number;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  scheduledFor: Date;
  projectId: string;
}

// ============================================================================
// Event Handler Types
// ============================================================================

export type EventHandler<T extends Event = Event> = (event: T) => void | Promise<void>;

export interface EventSubscription {
  id: string;
  pattern: string;
  handler: EventHandler;
  priority: number;
}

// ============================================================================
// Service Adapter Types
// ============================================================================

export interface ServiceAdapter {
  name: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  sync(event: Event): Promise<void>;
  isConnected(): boolean;
}

// ============================================================================
// Monitoring Types
// ============================================================================

export interface EventMetrics {
  eventType: string;
  count: number;
  successCount: number;
  failureCount: number;
  averageLatency: number;
  p95Latency: number;
  p99Latency: number;
}

export interface JobMetrics {
  jobType: string;
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  averageProcessingTime: number;
}

export interface SystemHealth {
  eventBus: {
    isHealthy: boolean;
    eventsProcessed: number;
    errorRate: number;
  };
  jobQueue: {
    isHealthy: boolean;
    queueDepth: number;
    processingRate: number;
  };
  services: Array<{
    name: string;
    isConnected: boolean;
    lastSync: Date;
    errorCount: number;
  }>;
}
