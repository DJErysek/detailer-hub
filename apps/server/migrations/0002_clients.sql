-- Clients of the studio and their vehicles.
CREATE TABLE clients (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,            -- person or company name
  phone      text,
  email      text,
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE vehicles (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Deleting a client deletes their vehicles too.
  client_id  uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  make       text NOT NULL,            -- e.g. BMW
  model      text NOT NULL,            -- e.g. 330i
  plate      text,                     -- registration number, stored uppercase
  color      text,
  year       integer,
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX vehicles_client_id_idx ON vehicles(client_id);
