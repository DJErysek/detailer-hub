// Before / after photos of a job.
//   jobs.view     – see the photos
//   photos.upload – add and delete photos
// Photos are private: they are served only through these routes, to logged-in
// people with the right permission – never as public files.
//
// Photos come in pairs: a "before" photo starts a comparison, and one "after"
// photo can be added to it (its beforeId points at the "before" photo).
import { and, asc, eq, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requirePermission } from "../auth.js";
import { db } from "../db/index.js";
import { jobPhotos, jobs, PHOTO_KINDS, users } from "../db/schema.js";
import { publish } from "../live.js";
import { deleteFiles, detectImageType, readFile, saveFile } from "../storage.js";

const idParams = z.object({ id: z.uuid() });
const photoParams = z.object({ id: z.uuid(), size: z.enum(["full", "thumb"]) });
const kindSchema = z.enum(PHOTO_KINDS);

const canView = requirePermission("jobs.view");
const canUpload = requirePermission("photos.upload");

function listPhotos(jobId: string) {
  return db
    .select({
      id: jobPhotos.id,
      kind: jobPhotos.kind,
      beforeId: jobPhotos.beforeId,
      createdAt: jobPhotos.createdAt,
      uploadedByFirstName: users.firstName,
      uploadedByLastName: users.lastName,
    })
    .from(jobPhotos)
    .leftJoin(users, eq(jobPhotos.uploadedBy, users.id))
    .where(eq(jobPhotos.jobId, jobId))
    .orderBy(asc(jobPhotos.createdAt));
}

export async function photoRoutes(app: FastifyInstance) {
  app.get("/api/jobs/:id/photos", { preHandler: canView }, async (request) => {
    const { id } = idParams.parse(request.params);
    return listPhotos(id);
  });

  // Form fields: kind ("before" / "after"), beforeId (only for "after": the photo
  // it is compared with), photo (the picture), thumb (small version).
  // The phone already shrinks the photo before sending, so uploads are small.
  app.post("/api/jobs/:id/photos", { preHandler: canUpload }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, id));
    if (!job) return reply.code(404).send({ error: "not_found" });

    const fields: Record<string, string> = {};
    const files: Record<string, Buffer> = {};
    for await (const part of request.parts()) {
      if (part.type === "file") files[part.fieldname] = await part.toBuffer();
      else fields[part.fieldname] = String(part.value);
    }

    const kind = kindSchema.parse(fields.kind);
    // An "after" photo must belong to a "before" photo of this same job
    // that has no "after" photo yet.
    let beforeId: string | null = null;
    if (kind === "after") {
      beforeId = z.uuid().parse(fields.beforeId);
      const [before] = await db
        .select({ id: jobPhotos.id })
        .from(jobPhotos)
        .where(and(eq(jobPhotos.id, beforeId), eq(jobPhotos.jobId, id), eq(jobPhotos.kind, "before")));
      if (!before) return reply.code(400).send({ error: "no_before_photo" });
      const [taken] = await db.select({ id: jobPhotos.id }).from(jobPhotos).where(eq(jobPhotos.beforeId, beforeId));
      if (taken) return reply.code(409).send({ error: "already_has_after" });
    }
    const photo = files.photo;
    const thumb = files.thumb ?? photo;
    const photoType = photo && detectImageType(photo);
    const thumbType = thumb && detectImageType(thumb);
    if (!photoType || !thumbType) return reply.code(400).send({ error: "not_an_image" });

    const fileName = await saveFile(photo, photoType.ext);
    const thumbName = thumb === photo ? fileName : await saveFile(thumb, thumbType.ext);
    try {
      const [saved] = await db
        .insert(jobPhotos)
        .values({
          jobId: id,
          kind,
          beforeId,
          fileName,
          thumbName,
          contentType: photoType.type,
          size: photo.length,
          uploadedBy: request.currentUser!.id,
        })
        .returning({ id: jobPhotos.id });
      publish({ type: "photos", jobId: id });
      return reply.code(201).send({ id: saved.id, kind });
    } catch (err) {
      // E.g. the job was deleted meanwhile – do not leave files nobody points to.
      await deleteFiles([fileName, thumbName]);
      // Two people added an "after" photo to the same pair at once: the unique
      // index let only one in (23505 = PostgreSQL "unique violation"; Drizzle
      // wraps the database error, so it may sit in `cause`).
      const e = err as { code?: string; cause?: { code?: string } };
      if (e.code === "23505" || e.cause?.code === "23505") return reply.code(409).send({ error: "already_has_after" });
      throw err;
    }
  });

  // /api/photos/<id>/full or /api/photos/<id>/thumb
  app.get("/api/photos/:id/:size", { preHandler: canView }, async (request, reply) => {
    const { id, size } = photoParams.parse(request.params);
    const [photo] = await db.select().from(jobPhotos).where(eq(jobPhotos.id, id));
    if (!photo) return reply.code(404).send({ error: "not_found" });
    const name = size === "full" ? photo.fileName : photo.thumbName;
    const type = name.endsWith(".png") ? "image/png" : name.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return (
      reply
        .header("Content-Type", type)
        .header("X-Content-Type-Options", "nosniff")
        // A photo never changes (a new one gets a new id), so the browser may keep it.
        .header("Cache-Control", "private, max-age=31536000, immutable")
        .send(readFile(name))
    );
  });

  app.delete("/api/photos/:id", { preHandler: canUpload }, async (request, reply) => {
    const { id } = idParams.parse(request.params);
    // Deleting a "before" photo removes its whole comparison, so its "after"
    // photo goes too – in the same query, so we get both sets of file names.
    const deleted = await db
      .delete(jobPhotos)
      .where(or(eq(jobPhotos.id, id), eq(jobPhotos.beforeId, id)))
      .returning();
    if (!deleted.some((p) => p.id === id)) return reply.code(404).send({ error: "not_found" });
    await deleteFiles(deleted.flatMap((p) => [p.fileName, p.thumbName]));
    publish({ type: "photos", jobId: deleted[0].jobId });
    return reply.code(204).send();
  });
}

// Used when a whole job is deleted: its photo files must go too.
export async function photoFilesOfJob(jobId: string) {
  const rows = await db.select({ f: jobPhotos.fileName, t: jobPhotos.thumbName }).from(jobPhotos).where(eq(jobPhotos.jobId, jobId));
  return rows.flatMap((r) => [r.f, r.t]);
}
