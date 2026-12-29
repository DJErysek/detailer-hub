-- Before / after photos of a job. The image files live on disk (UPLOAD_DIR),
-- the database only keeps their names and who/when.
CREATE TABLE job_photos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('before', 'after')),
  file_name    text NOT NULL,          -- full size, e.g. 3f2a….jpg
  thumb_name   text NOT NULL,          -- small version for lists
  content_type text NOT NULL,
  size         integer NOT NULL,
  uploaded_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX job_photos_job_id_idx ON job_photos(job_id);
