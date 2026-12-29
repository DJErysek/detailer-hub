// Photos: shrinking them on the phone and sending them to the server.
//
// A phone photo is often 4000×3000 px and 5–10 MB. In a garage with poor signal
// that takes ages to send, so we make it smaller first (max 1920 px, ~300 KB)
// plus a tiny version for lists. Drawing the photo on a canvas also drops
// its hidden metadata (EXIF), e.g. the GPS location where it was taken.
import { ApiError } from "./api";

export type PhotoKind = "before" | "after";

export type Photo = {
  id: string;
  kind: PhotoKind;
  createdAt: string;
  uploadedByFirstName: string | null;
  uploadedByLastName: string | null;
};

export const photoUrl = (id: string, size: "full" | "thumb") => `/api/photos/${id}/${size}`;

async function shrink(file: Blob, maxSize: number, quality: number): Promise<Blob> {
  // "from-image" turns the photo the right way up (phones store rotation separately).
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode_failed"))), "image/jpeg", quality),
  );
}

export async function uploadPhoto(jobId: string, kind: PhotoKind, file: File) {
  let photo: Blob, thumb: Blob;
  try {
    photo = await shrink(file, 1920, 0.85);
    thumb = await shrink(file, 480, 0.75);
  } catch {
    throw new ApiError(0, "unreadable"); // e.g. a file the browser cannot open
  }
  const form = new FormData();
  form.append("kind", kind); // text fields first, then files
  form.append("photo", photo, "photo.jpg");
  form.append("thumb", thumb, "thumb.jpg");
  const res = await fetch(`/api/jobs/${jobId}/photos`, { method: "POST", body: form });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error ?? "unknown");
  }
}
