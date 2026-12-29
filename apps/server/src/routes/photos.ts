// Before / after photos of a job.
//   jobs.view     – see the photos
//   photos.upload – add and delete photos
// Photos are private: they are served only through these routes, to logged-in
// people with the right permission – never as public files.
import { asc, eq } from "drizzle-orm";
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

  // Form fields: kind ("before" / "after"), photo (the picture), thumb (small version).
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
    const [deleted] = await db.delete(jobPhotos).where(eq(jobPhotos.id, id)).returning();
    if (!deleted) return reply.code(404).send({ error: "not_found" });
    await deleteFiles([deleted.fileName, deleted.thumbName]);
    publish({ type: "photos", jobId: deleted.jobId });
    return reply.code(204).send();
  });
}

// Used when a whole job is deleted: its photo files must go too.
export async function photoFilesOfJob(jobId: string) {
  const rows = await db.select({ f: jobPhotos.fileName, t: jobPhotos.thumbName }).from(jobPhotos).where(eq(jobPhotos.jobId, jobId));
  return rows.flatMap((r) => [r.f, r.t]);
}
