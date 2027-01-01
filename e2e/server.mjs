// Starts the built app (npm run build first) for the end-to-end tests.
//
// It runs in demo mode on its OWN database (detailer_hub_e2e by default):
// every start rebuilds the same made-up studio, so the tests always see the
// same clients and jobs, and log in with one click. To protect real data it
// refuses any database whose name does not end with "_e2e" – and demo mode
// itself refuses to wipe a database with accounts it did not create.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

const databaseUrl = process.env.E2E_DATABASE_URL ?? "postgres://detailer:detailer@localhost:5432/detailer_hub_e2e";
const url = new URL(databaseUrl);
const dbName = url.pathname.slice(1);
if (!dbName.endsWith("_e2e")) {
  throw new Error(`The e2e tests wipe the database, so its name must end with "_e2e" (got "${dbName}").`);
}

// Creates the database on the first run.
const adminUrl = new URL(url);
adminUrl.pathname = "/postgres";
const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
try {
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (!rowCount) await admin.query(`CREATE DATABASE "${dbName}"`);
} finally {
  await admin.end();
}

Object.assign(process.env, {
  DATABASE_URL: databaseUrl,
  JWT_SECRET: "e2e-secret-only-for-automated-tests",
  DEMO_MODE: "1",
  WEB_DIR: path.resolve("apps/web/dist"),
  UPLOAD_DIR: await mkdtemp(path.join(tmpdir(), "detailer-hub-e2e-")),
  PORT: process.env.E2E_PORT ?? "3100",
});

await import("../apps/server/dist/index.js");
