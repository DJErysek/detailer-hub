// Saving and reading photo files on disk.
// File names are always random UUIDs chosen by the server – never the name
// sent by the browser – so nobody can write outside the upload folder.
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile as readWhole, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env.js";

const root = path.resolve(env.uploadDir);

export async function ensureUploadDir() {
  await mkdir(root, { recursive: true });
}

// Recognise the image type from its first bytes instead of trusting the browser.
export function detectImageType(data: Buffer): { type: string; ext: string } | null {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (data.length > 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { type: "image/png", ext: "png" };
  if (data.length > 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP")
    return { type: "image/webp", ext: "webp" };
  return null;
}

export async function saveFile(data: Buffer, ext: string) {
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(root, name), data);
  return name;
}

// Only names we created ourselves are accepted: uuid + extension.
const SAFE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function readFile(name: string) {
  if (!SAFE_NAME.test(name)) throw new Error("unsafe file name");
  return createReadStream(path.join(root, name));
}

// The whole file at once (small files only, e.g. thumbnails for a PDF).
export function readFileBuffer(name: string) {
  if (!SAFE_NAME.test(name)) throw new Error("unsafe file name");
  return readWhole(path.join(root, name));
}

// Every photo at once – used by the demo when it starts over.
export async function clearUploads() {
  await deleteFiles(await readdir(root));
}

export async function deleteFiles(names: string[]) {
  await Promise.all(names.filter((n) => SAFE_NAME.test(n)).map((n) => rm(path.join(root, n), { force: true })));
}
