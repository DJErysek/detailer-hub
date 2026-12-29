-- History of a job: who created it and who changed its status to what.
-- Rows are only ever added, never changed – like a logbook.
CREATE TABLE job_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id     uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  -- If the account is deleted, the entry stays, just without a name.
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  type       text NOT NULL CHECK (type IN ('created', 'status')),
  -- The new status (for type = 'status').
  status     text CHECK (status IN ('new', 'in_progress', 'done', 'picked_up', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((type = 'status') = (status IS NOT NULL))
);

CREATE INDEX job_events_job_id_idx ON job_events(job_id, created_at);

-- Jobs created before this change: we know who created them and when.
-- Earlier status changes were never recorded, so they cannot be added.
INSERT INTO job_events (job_id, user_id, type, created_at)
SELECT id, created_by, 'created', created_at FROM jobs;
