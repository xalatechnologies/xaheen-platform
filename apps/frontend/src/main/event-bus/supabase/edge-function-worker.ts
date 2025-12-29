/**
 * Supabase Edge Function Worker Template
 *
 * Deploy this to Supabase Edge Functions to process cloud jobs.
 * This runs in Deno on Supabase infrastructure.
 *
 * Deploy command:
 * supabase functions deploy job-worker
 */

/* EDGE FUNCTION CODE (Deno):

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY')!;

interface Job {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  webhook_url?: string;
  project_id: string;
}

// Job processors registry
const processors: Record<string, (payload: Record<string, unknown>) => Promise<unknown>> = {

  // AI Document Summarization
  'ai:summarize:document': async (payload) => {
    const { documentId, content } = payload;

    // Call Claude API
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 1024,
        messages: [{
          role: 'user',
          content: `Summarize this document in 2-3 sentences. Extract key points, action items, tags, and related concepts.

Document:
${content}

Respond in JSON format:
{
  "summary": "...",
  "keyPoints": ["...", "..."],
  "actionItems": ["...", "..."],
  "tags": ["...", "..."],
  "relatedConcepts": ["...", "..."]
}`
        }]
      })
    });

    const data = await response.json();
    const summaryText = data.content[0].text;

    try {
      return JSON.parse(summaryText);
    } catch {
      return { summary: summaryText, keyPoints: [], actionItems: [], tags: [], relatedConcepts: [] };
    }
  },

  // Batch Embedding Generation
  'ai:embeddings:batch': async (payload) => {
    const { texts } = payload as { texts: string[] };

    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: texts
      })
    });

    const data = await response.json();
    return data.data.map((item: { embedding: number[] }) => item.embedding);
  },

  // Git History Analysis
  'git:history:analyze': async (payload) => {
    // This would analyze git commits, extract patterns, etc.
    // For now, return placeholder
    return {
      commits: 0,
      authors: [],
      patterns: [],
      insights: []
    };
  }
};

serve(async (req) => {
  try {
    // Parse request
    const { job } = await req.json() as { job: Job };

    if (!job || !job.type) {
      return new Response(JSON.stringify({ error: 'Invalid job format' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get processor
    const processor = processors[job.type];
    if (!processor) {
      return new Response(JSON.stringify({ error: `No processor for job type: ${job.type}` }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Create Supabase client
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Mark job as processing
    await supabase
      .from('job_queue')
      .update({
        status: 'processing',
        started_at: new Date().toISOString()
      })
      .eq('id', job.id);

    // Execute processor
    const result = await processor(job.payload);

    // Mark job as completed
    await supabase
      .from('job_queue')
      .update({
        status: 'completed',
        result,
        completed_at: new Date().toISOString()
      })
      .eq('id', job.id);

    // Send webhook if specified
    if (job.webhook_url) {
      await fetch(job.webhook_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: job.id,
          type: job.type,
          status: 'completed',
          result,
          projectId: job.project_id
        })
      });
    }

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Job processing error:', error);

    return new Response(JSON.stringify({
      error: error.message,
      stack: error.stack
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
});

*/

/**
 * LOCAL WEBHOOK HANDLER
 * This runs in the Electron app to receive job completion webhooks
 */

import type { Event } from '../types';
import { getEventBus } from '../event-bus';

export interface JobWebhookPayload {
  jobId: string;
  type: string;
  status: 'completed' | 'failed';
  result?: Record<string, unknown>;
  error?: string;
  projectId: string;
}

/**
 * Handle job completion webhook from Supabase
 */
export async function handleJobWebhook(payload: JobWebhookPayload): Promise<void> {
  const bus = getEventBus();

  if (payload.status === 'completed') {
    // Route to appropriate event based on job type
    if (payload.type === 'ai:summarize:document') {
      // Emit summary generated event
      await bus.emit({
        type: 'kb:document:summary_generated',
        source: 'cloud-ai',
        projectId: payload.projectId,
        payload: {
          documentId: (payload.result as { documentId?: string })?.documentId || '',
          summary: payload.result as {
            summary?: string;
            keyPoints?: string[];
            actionItems?: string[];
            tags?: string[];
            relatedConcepts?: string[];
          }
        }
      } as Omit<Event, 'id' | 'timestamp' | 'vectorClock'>);
    }
  } else {
    // Emit error event
    await bus.emit({
      type: 'job:failed' as Event['type'],
      source: 'cloud-worker',
      projectId: payload.projectId,
      payload: {
        jobId: payload.jobId,
        jobType: payload.type,
        error: payload.error || 'Unknown error'
      }
    } as Omit<Event, 'id' | 'timestamp' | 'vectorClock'>);
  }
}

/**
 * Setup webhook server endpoint
 * Add this to your Electron IPC handlers
 */
export function setupJobWebhookHandler(): void {
  // This would be registered as an IPC handler or HTTP endpoint
  // For now, export the handler function
}
