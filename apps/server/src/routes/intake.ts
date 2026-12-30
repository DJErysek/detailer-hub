// Vehicle intake protocol: mileage, fuel, damage, items left in the car,
// the client's signature and the protocol as a PDF.
//   jobs.view – see the protocol and download the PDF
//   jobs.edit – fill it in and sign it
//
// A signed protocol is final: the client signed exactly what they saw, so
// after signing nothing can be changed – it can only be printed or saved as
// a PDF. The database enforces this too (0009_lock_signed_intake.sql).
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { clients, jobIntakes, jobItems, jobPhotos, jobs, users, vehicles } from "../db/schema.js";
import { publish } from "../live.js";
import { buildProtocol } from "../protocol.js";
import { detectImageType, readFileBuffer } from "../storage.js";

const idParams = z.object({ id: z.uuid() });

const optionalText = z
  .string()
  .trim()
  .max(2000)
  .nullish()
  .transform((v) => v || null);
const intakeBody = z.object({
  mileage: z.number().int().min(0).max(9_999_999).nullish().transform((v) => v ?? null),
  fuel: z.number().int().min(0).max(4).nullish().transform((v) => v ?? null),
  damage: optionalText,
  items: optionalText,
});
// The signature comes as a PNG "data URL" from a <canvas>: data:image/png;base64,…
const signatureBody = z.object({ image: z.string().startsWith("data:image/png;base64,").max(700_000) });
export const pdfQuery = z.object({
  lang: z.enum(["pl", "en"]).default("pl"),
  tz: z.string().max(64).default("Europe/Warsaw"),
  download: z.enum(["0", "1"]).default("0"), // 1 = save as a file instead of opening
});

const canView = requirePermission("jobs.view");
const canEdit = requirePermission("jobs.edit");
const MAX_PHOTOS = 12;

async function jobExists(id: string) {
  const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, id));
  return Boolean(job);
}


async function loadIntake(jobId: string) {
  const [row] = await db
    .select({
      mileage: jobIntakes.mileage,
      fuel: jobIntakes.fuel,
      damage: jobIntakes.damage,
      items: jobIntakes.items,
      signedAt: jobIntakes.signedAt,
      updatedAt: jobIntakes.updatedAt,
    })
    .from(jobIntakes)
    .where(eq(jobIntakes.jobId, jobId));
  return row ?? { mileage: null, fuel: null, damage: null, items: null, signedAt: null, updatedAt: null };
}

// A time zone the computer knows, otherwise Poland's.
function safeTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "Europe/Warsaw";
  }
}

export async function intakeRoutes(app: FastifyInstance) {
  app.get("/api/jobs/:id/intake", { preHandler: canView }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    if (!(await jobExists(id))) return reply.code(404).send({ error: "not_found" });
    return loadIntake(id);
  });

  app.put("/api/jobs/:id/intake", { preHandler: canEdit }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const body = intakeBody.parse(request.body);
    if (!(await jobExists(id))) return reply.code(404).send({ error: "not_found" });

    const [old] = await db.select().from(jobIntakes).where(eq(jobIntakes.jobId, id));
    if (old?.signedAt) return reply.code(409).send({ error: "protocol_signed" });
    const changed =
      !old || old.mileage !== body.mileage || old.fuel !== body.fuel || old.damage !== body.damage || old.items !== body.items;
    if (!changed) return loadIntake(id);

    const values = { ...body, updatedBy: request.currentUser!.id, updatedAt: new Date() };
    await db
      .insert(jobIntakes)
      .values({ jobId: id, ...values })
      .onConflictDoUpdate({ target: jobIntakes.jobId, set: values });
    publish({ type: "job", id });
    return loadIntake(id);
  });

  app.put("/api/jobs/:id/intake/signature", { preHandler: canEdit }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { image } = signatureBody.parse(request.body);
    if (!(await jobExists(id))) return reply.code(404).send({ error: "not_found" });
    const png = Buffer.from(image.slice("data:image/png;base64,".length), "base64");
    if (detectImageType(png)?.type !== "image/png") return reply.code(400).send({ error: "not_an_image" });
    const [saved] = await db
      .select({ signedAt: jobIntakes.signedAt, mileage: jobIntakes.mileage, fuel: jobIntakes.fuel })
      .from(jobIntakes)
      .where(eq(jobIntakes.jobId, id));
    if (saved?.signedAt) return reply.code(409).send({ error: "protocol_signed" });
    // The client can only sign a protocol with the mileage and fuel level filled in.
    if (saved?.mileage == null || saved.fuel == null) return reply.code(400).send({ error: "intake_incomplete" });

    const values = { signature: png, signedAt: new Date(), updatedBy: request.currentUser!.id, updatedAt: new Date() };
    await db
      .insert(jobIntakes)
      .values({ jobId: id, ...values })
      .onConflictDoUpdate({ target: jobIntakes.jobId, set: values });
    publish({ type: "job", id });
    return loadIntake(id);
  });

  app.get("/api/jobs/:id/intake/signature.png", { preHandler: canView }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [row] = await db.select({ signature: jobIntakes.signature }).from(jobIntakes).where(eq(jobIntakes.jobId, id));
    if (!row?.signature) return reply.code(404).send({ error: "not_found" });
    return reply.type("image/png").header("Cache-Control", "private, no-store").send(row.signature);
  });

  // The protocol as a PDF: opened in the browser (to print) or, with
  // ?download=1, saved as a file.
  app.get("/api/jobs/:id/protocol.pdf", { preHandler: canView }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { lang, tz, download } = pdfQuery.parse(request.query);
    const me = request.currentUser!;
    const result = await protocolPdf(id, lang, tz, `${me.firstName} ${me.lastName}`);
    if (!result) return reply.code(404).send({ error: "not_found" });
    return sendPdf(reply, result, download === "1");
  });
}

// Builds the protocol of a job. `employee` is the name under the employee's
// signature line; null = the person who took the client's signature.
// Also used by the client's status page (routes/share.ts).
export async function protocolPdf(jobId: string, lang: "pl" | "en", tz: string, employee: string | null) {
  const [job] = await db
    .select({
      createdAt: jobs.createdAt,
      scheduledAt: jobs.scheduledAt,
      notes: jobs.notes,
      client: { name: clients.name, phone: clients.phone, email: clients.email },
      vehicle: { make: vehicles.make, model: vehicles.model, plate: vehicles.plate, year: vehicles.year, color: vehicles.color },
    })
    .from(jobs)
    .innerJoin(vehicles, eq(jobs.vehicleId, vehicles.id))
    .innerJoin(clients, eq(vehicles.clientId, clients.id))
    .where(eq(jobs.id, jobId));
  if (!job) return null;

  const [items, [intake], photoRows] = await Promise.all([
    db
      .select({ name: jobItems.name, price: jobItems.price })
      .from(jobItems)
      .where(eq(jobItems.jobId, jobId))
      .orderBy(asc(jobItems.position)),
    db
      .select({ intake: jobIntakes, firstName: users.firstName, lastName: users.lastName })
      .from(jobIntakes)
      .leftJoin(users, eq(jobIntakes.updatedBy, users.id))
      .where(eq(jobIntakes.jobId, jobId)),
    db
      .select({ thumbName: jobPhotos.thumbName })
      .from(jobPhotos)
      .where(and(eq(jobPhotos.jobId, jobId), eq(jobPhotos.kind, "before")))
      .orderBy(asc(jobPhotos.createdAt))
      .limit(MAX_PHOTOS),
  ]);
  // A missing file must not stop the protocol – that photo is just left out.
  const photos: Buffer[] = [];
  for (const file of await Promise.all(photoRows.map((p) => readFileBuffer(p.thumbName).catch(() => null)))) {
    if (file && ["image/jpeg", "image/png"].includes(detectImageType(file)?.type ?? "")) photos.push(file);
  }

  const signer = intake?.firstName ? `${intake.firstName} ${intake.lastName}` : "";
  const timeZone = safeTimeZone(tz);
  const pdf = await buildProtocol(
    { ...job, items, intake: intake?.intake ?? null, photos, employee: employee ?? signer },
    lang,
    timeZone,
  );
  // No job number in the name (the file goes to the client): plate + intake date,
  // e.g. protokol-DW4792P-2026-12-29.pdf. Only safe characters in the name.
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(job.createdAt); // YYYY-MM-DD
  const plate = (job.vehicle.plate ?? "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "");
  const fileName = [lang === "pl" ? "protokol" : "intake-protocol", plate, day].filter(Boolean).join("-") + ".pdf";
  return { pdf, fileName };
}

export function sendPdf(reply: FastifyReply, { pdf, fileName }: { pdf: Buffer; fileName: string }, download: boolean) {
  return reply
    .type("application/pdf")
    .header("Content-Disposition", `${download ? "attachment" : "inline"}; filename="${fileName}"`)
    .header("Cache-Control", "private, no-store")
    .send(pdf);
}
