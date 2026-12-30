-- A link for the client: /s/<token> shows the job's status without logging in.
-- The token is long and random (192 bits), so it cannot be guessed. NULL means
-- there is no link (never made, or turned off – then the old link stops working).
ALTER TABLE jobs ADD COLUMN share_token text UNIQUE;
