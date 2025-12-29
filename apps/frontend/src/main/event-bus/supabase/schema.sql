/**
 * Supabase Job Queue Schema
 *
 * Run this migration in your Supabase project:
 * 1. Go to Supabase Dashboard → SQL Editor
 * 2. Paste this SQL
 * 3. Click "Run"
 */

-- ============================================================================
-- Job Queue Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
  payload JSONB NOT NULL,
  result JSONB,
  error TEXT,
  retries INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  project_id TEXT NOT NULL,
  webhook_url TEXT
);

-- ============================================================================
-- Indexes for Performance
-- ============================================================================

-- Index for efficient worker polling (most important!)
CREATE INDEX IF NOT EXISTS idx_job_queue_pending
  ON job_queue(priority ASC, scheduled_for ASC)
  WHERE status = 'pending';

-- Index for status queries
CREATE INDEX IF NOT EXISTS idx_job_queue_status
  ON job_queue(status, created_at DESC);

-- Index for project queries
CREATE INDEX IF NOT EXISTS idx_job_queue_project
  ON job_queue(project_id, created_at DESC);

-- ============================================================================
-- Dead Letter Queue
-- ============================================================================

CREATE TABLE IF NOT EXISTS dead_letter_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_job_id UUID NOT NULL REFERENCES job_queue(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  error TEXT NOT NULL,
  failed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retries_attempted INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dlq_failed_at
  ON dead_letter_queue(failed_at DESC);

-- ============================================================================
-- Event Log (for audit trail)
-- ============================================================================

CREATE TABLE IF NOT EXISTS event_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  source TEXT NOT NULL,
  project_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  vector_clock JSONB NOT NULL,
  caused_by UUID REFERENCES event_log(id),
  user_id TEXT,
  agent_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for event queries
CREATE INDEX IF NOT EXISTS idx_event_log_type_time
  ON event_log(event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_event_log_project
  ON event_log(project_id, created_at DESC);

-- ============================================================================
-- Functions
-- ============================================================================

/**
 * Function to process pending jobs
 * Called by pg_cron every minute
 */
CREATE OR REPLACE FUNCTION process_pending_jobs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  job RECORD;
BEGIN
  -- Get highest priority pending job that's ready to run
  SELECT * INTO job
  FROM job_queue
  WHERE status = 'pending'
    AND scheduled_for <= NOW()
  ORDER BY priority ASC, created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF job.id IS NOT NULL THEN
    -- Trigger Edge Function via pg_net
    PERFORM net.http_post(
      url := current_setting('app.edge_function_url', true),
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || current_setting('app.service_role_key', true),
        'Content-Type', 'application/json'
      ),
      body := jsonb_build_object('job', to_jsonb(job))
    );
  END IF;
END;
$$;

/**
 * Function to move failed jobs to DLQ
 */
CREATE OR REPLACE FUNCTION move_to_dlq(job_id UUID)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  job RECORD;
BEGIN
  SELECT * INTO job FROM job_queue WHERE id = job_id;

  IF job.id IS NOT NULL THEN
    INSERT INTO dead_letter_queue (
      original_job_id,
      job_type,
      payload,
      error,
      failed_at,
      retries_attempted
    ) VALUES (
      job.id,
      job.type,
      job.payload,
      COALESCE(job.error, 'Max retries exceeded'),
      NOW(),
      job.retries
    );
  END IF;
END;
$$;

/**
 * Function to retry job with exponential backoff
 */
CREATE OR REPLACE FUNCTION retry_job(job_id UUID)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  job RECORD;
  delay_ms INTEGER;
BEGIN
  SELECT * INTO job FROM job_queue WHERE id = job_id;

  IF job.id IS NOT NULL THEN
    -- Calculate exponential backoff: 1000ms * 2^retries
    delay_ms := 1000 * POWER(2, job.retries)::INTEGER;

    UPDATE job_queue
    SET
      status = 'pending',
      retries = retries + 1,
      scheduled_for = NOW() + (delay_ms || ' milliseconds')::INTERVAL
    WHERE id = job_id;
  END IF;
END;
$$;

-- ============================================================================
-- Realtime Subscriptions (for live updates in Electron app)
-- ============================================================================

-- Enable realtime for job_queue table
ALTER PUBLICATION supabase_realtime ADD TABLE job_queue;

-- Enable realtime for event_log table
ALTER PUBLICATION supabase_realtime ADD TABLE event_log;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE job_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE dead_letter_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_log ENABLE ROW LEVEL SECURITY;

-- Policy: Service role can do everything
CREATE POLICY "Service role full access on job_queue"
  ON job_queue
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role full access on dlq"
  ON dead_letter_queue
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role full access on event_log"
  ON event_log
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- Scheduled Job Processing (pg_cron)
-- ============================================================================

-- Install pg_cron extension (if not already installed)
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule job processing every minute
SELECT cron.schedule(
  'process-pending-jobs',
  '* * * * *', -- Every minute
  $$SELECT process_pending_jobs()$$
);

-- Schedule cleanup of old jobs (daily at 3 AM)
SELECT cron.schedule(
  'cleanup-old-jobs',
  '0 3 * * *', -- Daily at 3 AM
  $$
    DELETE FROM job_queue
    WHERE (status = 'completed' OR status = 'failed')
      AND completed_at < NOW() - INTERVAL '7 days'
  $$
);

-- ============================================================================
-- Configuration
-- ============================================================================

-- Set Edge Function URL (replace with your actual URL)
-- ALTER DATABASE postgres SET app.edge_function_url = 'https://yourproject.supabase.co/functions/v1/job-worker';
-- ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key';

/**
 * SETUP INSTRUCTIONS:
 *
 * 1. Run this SQL in Supabase SQL Editor
 * 2. Set configuration:
 *    ALTER DATABASE postgres SET app.edge_function_url = 'https://yourproject.supabase.co/functions/v1/job-worker';
 *    ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key';
 *
 * 3. Install pg_net extension (if needed):
 *    CREATE EXTENSION IF NOT EXISTS pg_net;
 *
 * 4. Deploy Edge Function:
 *    supabase functions deploy job-worker
 *
 * 5. Test by inserting a job:
 *    INSERT INTO job_queue (type, payload, project_id)
 *    VALUES ('test:job', '{"message": "hello"}', 'test-project');
 */
