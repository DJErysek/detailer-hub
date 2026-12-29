-- Price list and jobs.
-- Money is stored as whole numbers in the smallest unit (grosze / cents),
-- e.g. 149.99 zł = 14999. Decimal fractions in floats would give rounding errors.

CREATE TABLE services (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL UNIQUE,
  price      integer NOT NULL CHECK (price >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Short number people can say on the phone: "job 42".
  number       integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  -- A car with jobs cannot be deleted, so the history is never lost.
  vehicle_id   uuid NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  status       text NOT NULL DEFAULT 'new'
               CHECK (status IN ('new', 'in_progress', 'done', 'picked_up', 'cancelled')),
  -- If an employee's account is deleted, their jobs stay, just unassigned.
  assigned_to  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  scheduled_at timestamptz,
  notes        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX jobs_vehicle_id_idx ON jobs(vehicle_id);
CREATE INDEX jobs_status_idx ON jobs(status);

-- What was done in a job. Name and price are copied from the price list,
-- so changing prices later does not change old jobs.
CREATE TABLE job_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id     uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  service_id uuid REFERENCES services(id) ON DELETE SET NULL,
  name       text NOT NULL,
  price      integer NOT NULL CHECK (price >= 0),
  position   integer NOT NULL DEFAULT 0
);

CREATE INDEX job_items_job_id_idx ON job_items(job_id);
