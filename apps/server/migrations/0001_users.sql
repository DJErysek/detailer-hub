-- Roles are created by the owner. Permissions belong to a role,
-- never to a single person: everyone with the role gets the same ones.
CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL UNIQUE,
  permissions text[] NOT NULL DEFAULT '{}', -- e.g. {jobs.view, jobs.create}
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- A starter role so the owner can add people right away.
INSERT INTO roles (name, permissions)
VALUES ('Pracownik', '{clients.view, jobs.view, jobs.create, photos.upload}');

-- Accounts for the studio owner(s) and employees.
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name    text NOT NULL,
  last_name     text NOT NULL,
  username      text NOT NULL UNIQUE, -- login, always stored lowercase
  password_hash text NOT NULL,
  -- Owners can do everything and are the only ones managing accounts
  -- and roles. Everyone else must have a role.
  is_owner      boolean NOT NULL DEFAULT false,
  role_id       uuid REFERENCES roles(id) ON DELETE RESTRICT,
  active        boolean NOT NULL DEFAULT true,
  -- true only for the default "admin" account: the owner must set
  -- their own name, login and password before using the app.
  must_complete_profile boolean NOT NULL DEFAULT false,
  -- true for new accounts and after a password reset: the user still
  -- has the starter password and must choose their own.
  must_change_password  boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_has_role CHECK (is_owner OR role_id IS NOT NULL)
);
