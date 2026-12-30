// Shared setup for the API tests.
//
// The tests run against a SEPARATE database (detailer_hub_test by default),
// which is wiped and rebuilt from the migrations at the start of every test
// file. To protect real data, they refuse to run on a database whose name
// does not end with "_test".
//
// Requests go through app.inject(): Fastify handles them in memory, so no
// port is opened and the dev server can keep running next to the tests.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

process.env.DATABASE_URL ??= "postgres://detailer:detailer@localhost:5432/detailer_hub_test";
process.env.JWT_SECRET ??= "test-secret-only-for-automated-tests";
process.env.UPLOAD_DIR = await mkdtemp(path.join(tmpdir(), "detailer-hub-test-"));

const url = new URL(process.env.DATABASE_URL);
const dbName = url.pathname.slice(1);
if (!dbName.endsWith("_test")) {
  throw new Error(`Tests wipe the database, so its name must end with "_test" (got "${dbName}").`);
}

// Creates the test database on the first run.
async function ensureDatabase() {
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (!rowCount) await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }
}
await ensureDatabase();

// Imported only now: these modules read the settings above when loaded.
const { buildApp } = await import("../src/app.js");
const { ensureDefaultOwner } = await import("../src/auth.js");
const { db, pool } = await import("../src/db/index.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { ensureUploadDir } = await import("../src/storage.js");
const schema = await import("../src/db/schema.js");
export { db, pool, schema };

export type TestApp = Awaited<ReturnType<typeof buildApp>>;

// A fresh, empty database with only the default "admin" account – exactly
// what a new installation starts with – and the app ready for requests.
export async function startApp(): Promise<TestApp> {
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await runMigrations(() => {});
  await ensureDefaultOwner(() => {});
  await ensureUploadDir();
  const app = await buildApp({ logger: false });
  await app.ready();
  return app;
}

export async function stopApp(app: TestApp) {
  await app.close();
  await pool.end();
}

// Adds an account straight to the database and returns a cookie that logs
// it in, so tests about permissions don't have to go through the login
// screen (the login itself is tested in auth.test.ts).
export async function createUser(
  app: TestApp,
  { username, isOwner = false, permissions = [] }: { username: string; isOwner?: boolean; permissions?: string[] },
) {
  let roleId: string | null = null;
  if (!isOwner) {
    const [role] = await db
      .insert(schema.roles)
      .values({ name: `role-${username}`, permissions })
      .returning();
    roleId = role.id;
  }
  const [user] = await db
    .insert(schema.users)
    .values({ firstName: username, lastName: "Test", username, passwordHash: "-", isOwner, roleId })
    .returning();
  return { id: user.id, cookie: { session: app.jwt.sign({ sub: user.id }) } };
}

// A client with a car and a job with two services, created through the API.
export async function createJob(app: TestApp, cookies: Record<string, string>) {
  const client = await app.inject({
    method: "POST",
    url: "/api/clients",
    cookies,
    payload: { name: "Anna Testowa", phone: "+48 500 600 700" },
  });
  const vehicle = await app.inject({
    method: "POST",
    url: `/api/clients/${client.json().id}/vehicles`,
    cookies,
    payload: { make: "Skoda", model: "Octavia", plate: "TE 12345" },
  });
  const job = await app.inject({
    method: "POST",
    url: "/api/jobs",
    cookies,
    payload: {
      vehicleId: vehicle.json().id,
      items: [
        { name: "Mycie", price: 15000 },
        { name: "Woskowanie", price: 30000 },
      ],
      notes: "Notatka tylko dla warsztatu",
    },
  });
  if (job.statusCode !== 201) throw new Error(`Could not create a job: ${job.body}`);
  return job.json() as { id: string; number: number };
}

// The smallest valid PNG (1×1 pixel) – stands in for a signature.
export const SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
