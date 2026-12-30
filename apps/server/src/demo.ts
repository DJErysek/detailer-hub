// The public demo (DEMO_MODE=1): anyone can try the app without an account.
//
// - Every start rebuilds the database from the demo data (demo-data.ts),
//   and so does a timer once a day. Whatever visitors typed is gone.
//   On free hosting the app sleeps after a while without visitors, so in
//   practice every new visitor starts from clean data.
// - The login screen offers one-click logins (owner, shift lead, employee).
// - Accounts, roles and passwords are read-only, so one visitor cannot lock
//   the others out.
//
// Safety: the rebuild refuses to touch a database that has accounts but was
// not created by the demo – so turning DEMO_MODE on by mistake for a real
// studio stops the server instead of wiping its data.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashPassword, startSession } from "./auth.js";
import { db, pool } from "./db/index.js";
import { runMigrations } from "./db/migrate.js";
import { jobIntakes, jobPhotos, jobs, users, vehicles } from "./db/schema.js";
import { addDemoData } from "./demo-data.js";
import { clearUploads, ensureUploadDir, saveFile } from "./storage.js";

const DEMO_OWNER = { firstName: "Adam", lastName: "Nowak", username: "wlasciciel" };
// Who the one-click buttons log in as (logins from demo-data.ts).
const DEMO_LOGINS = { owner: DEMO_OWNER.username, lead: "kwojcik", employee: "pzielinski" } as const;
// A fixed client status link, so the README can link to it. The demo data
// is public anyway; real links are random (routes/share.ts).
export const DEMO_SHARE_TOKEN = "demo-detailer-hub-client-status1";
const DEMO_JOB_PLATE = "PO 5T912";
const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../demo-assets");
const DAY = 24 * 60 * 60 * 1000;

async function assertSafeToWipe() {
  const { rows } = await pool.query<{ demo: string | null; users: string | null }>(
    "SELECT to_regclass('public._demo') AS demo, to_regclass('public.users') AS users",
  );
  if (rows[0].demo || !rows[0].users) return;
  const { rows: count } = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM users");
  if (count[0].n > 0) {
    throw new Error("DEMO_MODE=1, but this database has accounts and was not made by the demo. Refusing to wipe it.");
  }
}

// Throws away everything and builds the demo studio again.
export async function resetDemo(log: (msg: string) => void = () => {}) {
  await assertSafeToWipe();
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await runMigrations(() => {});
  await pool.query("CREATE TABLE _demo (reset_at timestamptz NOT NULL DEFAULT now()); INSERT INTO _demo DEFAULT VALUES;");
  await ensureUploadDir();
  await clearUploads();

  // The owner gets a random password nobody knows: the demo is entered
  // with the one-click buttons only.
  await db.insert(users).values({ ...DEMO_OWNER, passwordHash: await hashPassword(randomBytes(24).toString("hex")), isOwner: true });
  await addDemoData({ mustChangePassword: false });
  await pool.query("UPDATE users SET password_hash = $1 WHERE NOT is_owner", [await hashPassword(randomBytes(24).toString("hex"))]);
  await addShowcase();
  log("Demo data rebuilt.");
}

// One job that shows everything: before/after photos, a signed intake
// protocol and the client status link.
async function addShowcase() {
  const [job] = await db
    .select({ id: jobs.id })
    .from(jobs)
    .innerJoin(vehicles, eq(vehicles.id, jobs.vehicleId))
    .where(eq(vehicles.plate, DEMO_JOB_PLATE));
  const [lead] = await db.select({ id: users.id }).from(users).where(eq(users.username, DEMO_LOGINS.lead));
  if (!job) return;

  const photo = async (file: string, kind: "before" | "after", beforeId: string | null = null) => {
    const data = await readFile(path.join(assets, file));
    const name = await saveFile(data, "jpg");
    const [row] = await db
      .insert(jobPhotos)
      .values({ jobId: job.id, kind, beforeId, fileName: name, thumbName: name, contentType: "image/jpeg", size: data.length, uploadedBy: lead?.id ?? null })
      .returning({ id: jobPhotos.id });
    return row.id;
  };
  const before = await photo("before.jpg", "before");
  await photo("after.jpg", "after", before);
  await photo("before-2.jpg", "before");

  await db.insert(jobIntakes).values({
    jobId: job.id,
    mileage: 48210,
    fuel: 3,
    damage: "Rysa na tylnym zderzaku (lewa strona), odprysk na masce.",
    items: "Fotelik dziecięcy, parasol w bagażniku.",
    signature: await readFile(path.join(assets, "signature.png")),
    signedAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
    updatedBy: lead?.id ?? null,
  });
  await db.update(jobs).set({ shareToken: DEMO_SHARE_TOKEN }).where(and(eq(jobs.id, job.id), isNull(jobs.shareToken)));
}

// Rebuilds at start, then once a day while the server is awake.
export async function startDemo(log: (msg: string) => void) {
  await resetDemo(log);
  setInterval(() => resetDemo(log).catch((err) => log(`Demo reset failed: ${err}`)), DAY).unref();
}

// Routes and limits that exist only in the demo.
// Called on the root app (not through app.register), so the hook below
// guards every route, not only the ones in this file.
export async function demoRoutes(app: FastifyInstance) {
  // Changing accounts, roles or passwords would spoil the demo for others.
  app.addHook("preHandler", async (request, reply) => {
    if (request.method === "GET") return;
    const url = request.url.split("?")[0];
    if (/^\/api\/(users|roles)(\/|$)/.test(url) || url === "/api/auth/change-password" || url === "/api/auth/complete-profile") {
      return reply.code(403).send({ error: "demo_readonly" });
    }
  });

  const body = z.object({ as: z.enum(["owner", "lead", "employee"]) });
  app.post("/api/auth/demo", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (request, reply) => {
    const { as } = body.parse(request.body);
    const [user] = await db.select().from(users).where(eq(users.username, DEMO_LOGINS[as]));
    if (!user) return reply.code(503).send({ error: "demo_not_ready" });
    await startSession(reply, user);
    return { ok: true };
  });
}
