// The client's status link: /s/<token> shows how the work on their car is
// going – without an account or logging in.
//   jobs.edit – make the link or turn it off
//   anyone with the link – see the status page (public routes below)
//
// Security: the token is 24 random bytes (192 bits), so it cannot be guessed.
// The public page shows only what the client already knows: their car, the
// services and prices, the status and when it changed, and the signed intake
// protocol. No internal job number, no employee names, no other clients.
// Turning the link off (or making a new one) makes the old link stop working.
import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { jobEvents, jobIntakes, jobItems, jobs, vehicles } from "../db/schema.js";
import { publish } from "../live.js";
import { pdfQuery, protocolPdf, sendPdf } from "./intake.js";

const idParams = z.object({ id: z.uuid() });
// base64url of 24 bytes = 32 characters
const tokenParams = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32}$/) });

const canEdit = requirePermission("jobs.edit");

export async function shareRoutes(app: FastifyInstance) {
  // Make the link (or return the one that already exists).
  app.post("/api/jobs/:id/share", { preHandler: canEdit }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [job] = await db.select({ token: jobs.shareToken }).from(jobs).where(eq(jobs.id, id));
    if (!job) return reply.code(404).send({ error: "not_found" });
    if (job.token) return { token: job.token };
    const token = randomBytes(24).toString("base64url");
    await db.update(jobs).set({ shareToken: token }).where(eq(jobs.id, id));
    publish({ type: "job", id });
    return { token };
  });

  // Turn the link off – whoever has it sees "link not active" from now on.
  app.delete("/api/jobs/:id/share", { preHandler: canEdit }, async (request) => {
    const { id } = idParams.parse(request.params);
    await db.update(jobs).set({ shareToken: null }).where(eq(jobs.id, id));
    publish({ type: "job", id });
    return { ok: true };
  });

  // ── Public: no login ────────────────────────────────────────────────
  app.get("/api/public/status/:token", async (request, reply) => {
    const parsed = tokenParams.safeParse(request.params);
    if (!parsed.success) return reply.code(404).send({ error: "not_found" });
    const [job] = await db
      .select({
        id: jobs.id,
        status: jobs.status,
        createdAt: jobs.createdAt,
        scheduledAt: jobs.scheduledAt,
        vehicle: { make: vehicles.make, model: vehicles.model, plate: vehicles.plate, color: vehicles.color },
      })
      .from(jobs)
      .innerJoin(vehicles, eq(jobs.vehicleId, vehicles.id))
      .where(eq(jobs.shareToken, parsed.data.token));
    // Same answer for "never existed" and "turned off" – nothing to learn by guessing.
    if (!job) return reply.code(404).send({ error: "not_found" });

    const [items, events, [intake]] = await Promise.all([
      db
        .select({ name: jobItems.name, price: jobItems.price })
        .from(jobItems)
        .where(eq(jobItems.jobId, job.id))
        .orderBy(asc(jobItems.position)),
      // When each status was reached – without who did it.
      db
        .select({ status: jobEvents.status, at: jobEvents.createdAt })
        .from(jobEvents)
        .where(and(eq(jobEvents.jobId, job.id), eq(jobEvents.type, "status")))
        .orderBy(asc(jobEvents.createdAt)),
      db.select({ signedAt: jobIntakes.signedAt }).from(jobIntakes).where(eq(jobIntakes.jobId, job.id)),
    ]);

    reply.header("Cache-Control", "no-store");
    const { id: _id, ...rest } = job;
    return {
      ...rest,
      items,
      total: items.reduce((sum, i) => sum + i.price, 0),
      events,
      protocolSigned: Boolean(intake?.signedAt),
    };
  });

  // The signed intake protocol, for the client to keep.
  app.get("/api/public/status/:token/protocol.pdf", async (request, reply) => {
    const parsed = tokenParams.safeParse(request.params);
    if (!parsed.success) return reply.code(404).send({ error: "not_found" });
    const { lang, tz, download } = pdfQuery.parse(request.query);
    const [row] = await db
      .select({ id: jobs.id, signedAt: jobIntakes.signedAt })
      .from(jobs)
      .innerJoin(jobIntakes, eq(jobIntakes.jobId, jobs.id))
      .where(eq(jobs.shareToken, parsed.data.token));
    // Only a signed protocol is final – a draft is not shown to the client.
    if (!row?.signedAt) return reply.code(404).send({ error: "not_found" });
    const result = await protocolPdf(row.id, lang, tz, null);
    if (!result) return reply.code(404).send({ error: "not_found" });
    return sendPdf(reply, result, download === "1");
  });
}
