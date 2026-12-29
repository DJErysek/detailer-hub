-- Employees usually mark jobs as started / ready themselves,
-- so the starter role gets "jobs.edit" (edit jobs and change their status).
-- Only added if it is missing, so running it on a customized role is safe.
UPDATE roles
SET permissions = array_append(permissions, 'jobs.edit')
WHERE name = 'Pracownik'
  AND NOT ('jobs.edit' = ANY (permissions));
