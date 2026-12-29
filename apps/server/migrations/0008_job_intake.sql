-- Vehicle intake protocol: the state of the car when the client leaves it.
-- One row per job, created when someone fills the protocol in for the first time.
CREATE TABLE job_intakes (
  job_id      uuid PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
  mileage     integer CHECK (mileage BETWEEN 0 AND 9999999),        -- km on the odometer
  fuel        smallint CHECK (fuel BETWEEN 0 AND 4),                -- 0 empty, 1 ¼, 2 ½, 3 ¾, 4 full
  damage      text,                                                 -- scratches, dents… seen at intake
  items       text,                                                 -- things the client left in the car
  -- The client's signature drawn on the screen (PNG). After signing, the
  -- protocol can no longer be changed (see 0009_lock_signed_intake.sql).
  signature   bytea,
  signed_at   timestamptz,
  updated_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((signature IS NULL) = (signed_at IS NULL))
);
