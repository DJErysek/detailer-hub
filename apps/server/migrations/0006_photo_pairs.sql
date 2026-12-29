-- Photos come in pairs: every "before" photo starts a comparison, and one
-- "after" photo can be added to it. The "after" photo points at its "before".
ALTER TABLE job_photos
  ADD COLUMN before_id uuid REFERENCES job_photos(id) ON DELETE CASCADE,
  -- only an "after" photo may point at another photo
  ADD CONSTRAINT job_photos_before_id_only_after CHECK (kind = 'after' OR before_id IS NULL);

-- At most one "after" photo per "before" photo.
CREATE UNIQUE INDEX job_photos_before_id_key ON job_photos(before_id);

-- Photos added before this change: pair them in the order they were added
-- (1st before with 1st after, 2nd with 2nd, …). Extra "after" photos stay unpaired.
WITH b AS (
  SELECT id, job_id, row_number() OVER (PARTITION BY job_id ORDER BY created_at, id) AS n
  FROM job_photos WHERE kind = 'before'
), a AS (
  SELECT id, job_id, row_number() OVER (PARTITION BY job_id ORDER BY created_at, id) AS n
  FROM job_photos WHERE kind = 'after'
)
UPDATE job_photos p
SET before_id = b.id
FROM a JOIN b ON a.job_id = b.job_id AND a.n = b.n
WHERE p.id = a.id;
