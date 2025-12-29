/**
 * Hybrid Job Queue - Routes jobs between local and cloud processing
 *
 * Smart routing logic:
 * - Small, fast operations → Local processing
 * - Heavy AI operations → Cloud (Supabase Edge Functions)
 * - User-facing actions → Local (immediate feedback)
 * - Batch operations → Cloud (scalability)
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Job, JobPriority } from './types';

export interface HybridJobQueueOptions {
  supabase?: SupabaseClient;
  localSizeThresholdBytes?: number;
  cloudProcessingTypes?: Set<string>;
  webhookUrl?: string;
}

export interface JobEnqueueOptions {
  priority?: JobPriority;
  maxRetries?: number;
  delay?: number;
  projectId: string;
  forceLocal?: boolean;
  forceCloud?: boolean;
}

/**
 * Decides whether to process locally or in the cloud
 */
export class HybridJobQueue {
  private supabase?: SupabaseClient;
  private localSizeThreshold: number;
  private cloudProcessingTypes: Set<string>;
  private webhookUrl?: string;

  constructor(options: HybridJobQueueOptions = {}) {
    this.supabase = options.supabase;
    this.localSizeThreshold = options.localSizeThresholdBytes || 100_000; // 100KB
    this.cloudProcessingTypes = options.cloudProcessingTypes || new Set([
      'ai:summarize:large',
      'ai:embeddings:batch',
      'git:history:analyze',
      'codebase:full:scan',
      'image:process:batch'
    ]);
    this.webhookUrl = options.webhookUrl;
  }

  /**
   * Enqueue a job with smart routing
   */
  async enqueue<TPayload extends Record<string, unknown>>(
    type: string,
    payload: TPayload,
    options: JobEnqueueOptions
  ): Promise<{ jobId: string; location: 'local' | 'cloud' }> {
    // Respect force flags
    if (options.forceLocal) {
      return { jobId: await this.enqueueLocal(type, payload, options), location: 'local' };
    }
    if (options.forceCloud) {
      return { jobId: await this.enqueueCloud(type, payload, options), location: 'cloud' };
    }

    // Smart routing decision
    const shouldUseCloud = this.shouldProcessInCloud(type, payload, options);

    if (shouldUseCloud && this.supabase) {
      const jobId = await this.enqueueCloud(type, payload, options);
      return { jobId, location: 'cloud' };
    } else {
      const jobId = await this.enqueueLocal(type, payload, options);
      return { jobId, location: 'local' };
    }
  }

  /**
   * Decide if job should be processed in cloud
   */
  private shouldProcessInCloud(
    type: string,
    payload: Record<string, unknown>,
    options: JobEnqueueOptions
  ): boolean {
    // 1. Check if this job type requires cloud processing
    if (this.cloudProcessingTypes.has(type)) {
      return true;
    }

    // 2. Check payload size
    const payloadSize = new Blob([JSON.stringify(payload)]).size;
    if (payloadSize > this.localSizeThreshold) {
      return true;
    }

    // 3. Critical priority should be local (immediate feedback)
    if (options.priority === 'critical') {
      return false;
    }

    // 4. Scheduled jobs can go to cloud (not time-sensitive)
    if (options.priority === 'scheduled') {
      return true;
    }

    // 5. Jobs with specific markers
    if (payload.requiresAI === true) {
      return true;
    }

    if (payload.batchSize && (payload.batchSize as number) > 10) {
      return true;
    }

    // Default: process locally
    return false;
  }

  /**
   * Enqueue job for local processing
   * Note: Actual local queue implementation would be plugged in here
   */
  private async enqueueLocal<TPayload>(
    type: string,
    payload: TPayload,
    options: JobEnqueueOptions
  ): Promise<string> {
    // This would integrate with the JobQueue class (when security hook issue is resolved)
    // For now, return a placeholder implementation
    const jobId = `local-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    console.log(`[HybridQueue] Enqueued LOCAL job: ${type}`, {
      jobId,
      priority: options.priority,
      projectId: options.projectId
    });

    // TODO: Integrate with actual JobQueue class
    // await this.localQueue.enqueue(type, payload, options);

    return jobId;
  }

  /**
   * Enqueue job for cloud processing (Supabase)
   */
  private async enqueueCloud<TPayload>(
    type: string,
    payload: TPayload,
    options: JobEnqueueOptions
  ): Promise<string> {
    if (!this.supabase) {
      throw new Error('Supabase client not configured for cloud processing');
    }

    const priorityMap: Record<JobPriority, number> = {
      critical: 0,
      high: 1,
      medium: 3,
      low: 5,
      scheduled: 7
    };

    const now = new Date().toISOString();
    const scheduledFor = options.delay
      ? new Date(Date.now() + options.delay).toISOString()
      : now;

    const job = {
      type,
      priority: priorityMap[options.priority || 'medium'],
      status: 'pending',
      payload,
      retries: 0,
      max_retries: options.maxRetries || 3,
      created_at: now,
      scheduled_for: scheduledFor,
      project_id: options.projectId,
      webhook_url: this.webhookUrl
    };

    const { data, error } = await this.supabase
      .from('job_queue')
      .insert(job)
      .select('id')
      .single();

    if (error) {
      console.error('[HybridQueue] Failed to enqueue cloud job:', error);
      throw new Error(`Failed to enqueue cloud job: ${error.message}`);
    }

    console.log(`[HybridQueue] Enqueued CLOUD job: ${type}`, {
      jobId: data.id,
      priority: options.priority,
      projectId: options.projectId
    });

    return data.id;
  }

  /**
   * Get job status (checks both local and cloud)
   */
  async getJobStatus(jobId: string): Promise<Job | null> {
    // Check if it's a local job
    if (jobId.startsWith('local-')) {
      // TODO: Query local queue
      return null;
    }

    // Check cloud
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('job_queue')
        .select('*')
        .eq('id', jobId)
        .single();

      if (error) {
        console.error('[HybridQueue] Failed to get job status:', error);
        return null;
      }

      return this.supabaseRowToJob(data);
    }

    return null;
  }

  /**
   * Convert Supabase row to Job object
   */
  private supabaseRowToJob(row: Record<string, unknown>): Job {
    const priorityMap: Record<number, JobPriority> = {
      0: 'critical',
      1: 'high',
      3: 'medium',
      5: 'low',
      7: 'scheduled'
    };

    return {
      id: row.id as string,
      type: row.type as string,
      priority: priorityMap[(row.priority as number) || 3],
      status: row.status as 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled',
      payload: row.payload as Record<string, unknown>,
      result: row.result as Record<string, unknown> | undefined,
      error: row.error as string | undefined,
      retries: (row.retries as number) || 0,
      maxRetries: (row.max_retries as number) || 3,
      createdAt: new Date(row.created_at as string),
      startedAt: row.started_at ? new Date(row.started_at as string) : undefined,
      completedAt: row.completed_at ? new Date(row.completed_at as string) : undefined,
      scheduledFor: new Date(row.scheduled_for as string),
      projectId: row.project_id as string
    };
  }

  /**
   * Cancel a job (both local and cloud)
   */
  async cancelJob(jobId: string): Promise<boolean> {
    // Check if local
    if (jobId.startsWith('local-')) {
      // TODO: Cancel in local queue
      return false;
    }

    // Cancel in cloud
    if (this.supabase) {
      const { error } = await this.supabase
        .from('job_queue')
        .update({ status: 'cancelled' })
        .eq('id', jobId)
        .eq('status', 'pending'); // Only cancel if still pending

      if (error) {
        console.error('[HybridQueue] Failed to cancel job:', error);
        return false;
      }

      return true;
    }

    return false;
  }

  /**
   * Get queue metrics
   */
  async getMetrics(): Promise<{
    local: { pending: number; processing: number };
    cloud: { pending: number; processing: number };
  }> {
    const metrics = {
      local: { pending: 0, processing: 0 },
      cloud: { pending: 0, processing: 0 }
    };

    // Get cloud metrics
    if (this.supabase) {
      const { data: pendingData } = await this.supabase
        .from('job_queue')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending');

      const { data: processingData } = await this.supabase
        .from('job_queue')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'processing');

      metrics.cloud.pending = pendingData?.length || 0;
      metrics.cloud.processing = processingData?.length || 0;
    }

    // TODO: Get local metrics when JobQueue is integrated

    return metrics;
  }
}

/**
 * Factory function to create HybridJobQueue with Supabase
 */
export function createHybridQueue(options: HybridJobQueueOptions): HybridJobQueue {
  return new HybridJobQueue(options);
}
