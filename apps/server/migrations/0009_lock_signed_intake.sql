-- A signed intake protocol is final: nothing in it can be changed any more
-- (not even the signature). The app checks this too; the database makes sure
-- it holds even if some code forgets to check.
CREATE FUNCTION job_intakes_locked() RETURNS trigger AS $$
BEGIN
  IF OLD.signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'intake protocol of job % is signed and cannot be changed', OLD.job_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER job_intakes_lock_signed
  BEFORE UPDATE ON job_intakes
  FOR EACH ROW EXECUTE FUNCTION job_intakes_locked();
