// Photos of a job: "before" and "after" galleries, a full-screen viewer
// and the before/after comparison slider.
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "../api";
import { useDialog } from "./Dialog";
import { useFormat } from "../format";
import { useLiveEvents } from "../live";
import { photoUrl, uploadPhoto, type Photo, type PhotoKind } from "../photos";
import { BeforeAfterSlider } from "./BeforeAfterSlider";

const KINDS: PhotoKind[] = ["before", "after"];

export function JobPhotos({ jobId, canUpload }: { jobId: string; canUpload: boolean }) {
  const { t } = useTranslation();
  const dialog = useDialog();
  const format = useFormat();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null); // index in `ordered`
  const [compare, setCompare] = useState<{ before?: string; after?: string }>({});

  const load = useCallback(() => api<Photo[]>(`/jobs/${jobId}/photos`).then(setPhotos), [jobId]);
  // A photo added or removed on another device → reload the gallery.
  useLiveEvents((e) => {
    if ((e.type === "photos" && e.jobId === jobId) || e.type === "reconnected") load();
  });
  useEffect(() => {
    load();
  }, [load]);

  const byKind = (kind: PhotoKind) => photos.filter((p) => p.kind === kind);
  const ordered = [...byKind("before"), ...byKind("after")];
  // The pair shown in the slider: chosen by the user, or the first of each kind.
  const beforeId = byKind("before").find((p) => p.id === compare.before)?.id ?? byKind("before")[0]?.id;
  const afterId = byKind("after").find((p) => p.id === compare.after)?.id ?? byKind("after")[0]?.id;

  function pick(kind: PhotoKind, e: ChangeEvent<HTMLInputElement>) {
    upload(kind, e.target.files);
    e.target.value = ""; // allow picking the same file again
  }

  async function upload(kind: PhotoKind, files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    setError(null);
    let failed = 0;
    let lastError = "";
    // One after another, so a weak connection is not flooded.
    for (let i = 0; i < list.length; i++) {
      setProgress({ done: i, total: list.length });
      try {
        await uploadPhoto(jobId, kind, list[i]);
      } catch (err) {
        failed++;
        lastError = err instanceof ApiError ? err.code : "unknown";
      }
    }
    setProgress(null);
    if (failed) {
      setError(lastError === "unreadable" ? t("photos.unreadable") : t("photos.failed", { count: failed }));
    }
    load();
  }

  async function remove(photo: Photo) {
    if (!(await dialog.confirm({ message: t("photos.confirmDelete"), confirmLabel: t("common.delete") }))) return;
    await api(`/photos/${photo.id}`, { method: "DELETE" });
    setOpen(null);
    load();
  }

  const current = open === null ? null : ordered[open];

  return (
    <section className="card space-y-5">
      <h2 className="text-lg font-semibold">{t("photos.title")}</h2>

      {beforeId && afterId && (
        <div className="space-y-2">
          <BeforeAfterSlider beforeSrc={photoUrl(beforeId, "full")} afterSrc={photoUrl(afterId, "full")} />
          <p className="text-xs text-muted">{t("photos.compareHint")}</p>
        </div>
      )}

      {KINDS.map((kind) => (
        <div key={kind} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-auto font-medium">
              {t(`photos.${kind}`)} <span className="text-sm text-muted">({byKind(kind).length})</span>
            </h3>
            {canUpload && (
              // Labels around hidden file inputs: tapping one opens the camera or the gallery.
              // Phone: a full-width row of two equal buttons under the title.
              <div className={`flex w-full gap-2 sm:w-auto ${progress ? "pointer-events-none opacity-50" : ""}`}>
                {/* Camera: `capture` opens the phone's camera straight away (the back
                    one – "environment"). Shown only on touch screens; a computer
                    has no camera worth using for this. */}
                <label className="btn-ghost hidden flex-1 cursor-pointer gap-1.5 py-2.5 text-sm pointer-coarse:inline-flex sm:flex-none sm:py-2">
                  <CameraIcon />
                  {t("photos.takePhoto")}
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pick(kind, e)} />
                </label>
                {/* Gallery / files: several photos at once. */}
                <label className="btn-ghost flex-1 cursor-pointer gap-1.5 text-sm pointer-coarse:py-2.5 sm:flex-none sm:pointer-coarse:py-2">
                  <GalleryIcon />
                  <span className="pointer-coarse:hidden">{t("photos.add")}</span>
                  <span className="hidden pointer-coarse:inline">{t("photos.fromGallery")}</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => pick(kind, e)} />
                </label>
              </div>
            )}
          </div>
          {byKind(kind).length === 0 ? (
            <p className="text-sm text-muted">{t("photos.empty")}</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {byKind(kind).map((p) => (
                <button key={p.id} className="overflow-hidden rounded-lg bg-bg" onClick={() => setOpen(ordered.indexOf(p))}>
                  <img
                    src={photoUrl(p.id, "thumb")}
                    alt={t(`photos.${kind}`)}
                    loading="lazy"
                    className={`aspect-square w-full object-cover ${p.id === beforeId || p.id === afterId ? "" : "opacity-80"}`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {progress && <p className="text-sm text-accent">{t("photos.uploading", { done: progress.done + 1, total: progress.total })}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {/* Full-screen viewer */}
      {current && open !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black outline-none"
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          ref={(el) => el?.focus()}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(null);
            if (e.key === "ArrowLeft" && open > 0) setOpen(open - 1);
            if (e.key === "ArrowRight" && open < ordered.length - 1) setOpen(open + 1);
          }}
        >
          <div className="flex flex-wrap items-center gap-2 p-3 text-sm text-white">
            <span className="mr-auto">
              {t(`photos.${current.kind}`)} · {format.dateTime(current.createdAt)}
              {current.uploadedByFirstName && ` · ${current.uploadedByFirstName} ${current.uploadedByLastName}`}
            </span>
            <button className="btn-ghost" onClick={() => setCompare({ ...compare, [current.kind]: current.id })}>
              {t("photos.useForCompare")}
            </button>
            {canUpload && (
              <button className="btn-ghost hover:border-red-800 hover:text-red-400" onClick={() => remove(current)}>
                {t("common.delete")}
              </button>
            )}
            <button className="btn-ghost" onClick={() => setOpen(null)}>
              {t("photos.close")}
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <img src={photoUrl(current.id, "full")} alt={t(`photos.${current.kind}`)} className="max-h-full max-w-full object-contain" />
            {open > 0 && (
              <button
                className="absolute left-2 rounded-full bg-black/60 px-3 py-2 text-2xl text-white"
                aria-label={t("photos.previous")}
                onClick={() => setOpen(open - 1)}
              >
                ‹
              </button>
            )}
            {open < ordered.length - 1 && (
              <button
                className="absolute right-2 rounded-full bg-black/60 px-3 py-2 text-2xl text-white"
                aria-label={t("photos.next")}
                onClick={() => setOpen(open + 1)}
              >
                ›
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4">
      <path
        fillRule="evenodd"
        d="M1 8a2 2 0 0 1 2-2h.93a2 2 0 0 0 1.66-.89l.82-1.22A2 2 0 0 1 8.07 3h3.86a2 2 0 0 1 1.66.89l.82 1.22A2 2 0 0 0 16.07 6H17a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8Zm13.5 3a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM10 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function GalleryIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4">
      <path
        fillRule="evenodd"
        d="M1 5.25A2.25 2.25 0 0 1 3.25 3h13.5A2.25 2.25 0 0 1 19 5.25v9.5A2.25 2.25 0 0 1 16.75 17H3.25A2.25 2.25 0 0 1 1 14.75v-9.5Zm1.5 5.81v3.69c0 .41.34.75.75.75h13.5c.41 0 .75-.34.75-.75v-2.69l-2.22-2.22a.75.75 0 0 0-1.06 0l-1.91 1.9.47.47a.75.75 0 1 1-1.06 1.06L6.53 8.84a.75.75 0 0 0-1.06 0L2.5 11.06Zm10-3.56a1 1 0 1 0 2 0 1 1 0 0 0-2 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
