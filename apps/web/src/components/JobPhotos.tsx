// Photos of a job, as before/after comparisons.
//
// Every "before" photo starts a new comparison (its own section). Later, when
// the car is done, an "after" photo is added to that section – and the section
// turns into a slider comparing the two. Plus a full-screen viewer.
import { useCallback, useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "../api";
import { useDialog } from "./Dialog";
import { useFormat } from "../format";
import { useLiveEvents } from "../live";
import { photoUrl, uploadPhoto, type Photo } from "../photos";
import { BeforeAfterSlider } from "./BeforeAfterSlider";

// One comparison. `before` is missing only for old unpaired "after" photos.
type Pair = { before: Photo | null; after: Photo | null };

// Builds the comparisons from the flat list the server sends.
function toPairs(photos: Photo[]): Pair[] {
  const befores = photos.filter((p) => p.kind === "before");
  const pairs: Pair[] = befores.map((b) => ({ before: b, after: photos.find((p) => p.beforeId === b.id) ?? null }));
  const paired = new Set(pairs.map((p) => p.after?.id));
  const unpaired = photos.filter((p) => p.kind === "after" && !paired.has(p.id));
  return [...pairs, ...unpaired.map((after) => ({ before: null, after }))];
}

export function JobPhotos({ jobId, canUpload }: { jobId: string; canUpload: boolean }) {
  const { t } = useTranslation();
  const dialog = useDialog();
  const format = useFormat();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null); // index in `ordered`

  const load = useCallback(() => api<Photo[]>(`/jobs/${jobId}/photos`).then(setPhotos), [jobId]);
  // A photo added or removed on another device → reload.
  useLiveEvents((e) => {
    if ((e.type === "photos" && e.jobId === jobId) || e.type === "reconnected") load();
  });
  useEffect(() => {
    load();
  }, [load]);

  const pairs = toPairs(photos);
  // The viewer goes through the photos pair by pair: before, after, before, after…
  const ordered = pairs.flatMap((p) => [p.before, p.after].filter((x): x is Photo => x !== null));
  const pairNumber = (photo: Photo) => pairs.findIndex((p) => p.before?.id === photo.id || p.after?.id === photo.id) + 1;

  // Each "before" file becomes its own comparison; an "after" file goes into the given one.
  async function upload(files: File[], beforeId?: string) {
    if (!files.length) return;
    setError(null);
    let failed = 0;
    let lastError = "";
    // One after another, so a weak connection is not flooded.
    for (let i = 0; i < files.length; i++) {
      setProgress({ done: i, total: files.length });
      try {
        await uploadPhoto(jobId, files[i], beforeId ? { kind: "after", beforeId } : { kind: "before" });
      } catch (err) {
        failed++;
        lastError = err instanceof ApiError ? err.code : "unknown";
      }
    }
    setProgress(null);
    if (failed) {
      setError(
        lastError === "unreadable"
          ? t("photos.unreadable")
          : lastError === "already_has_after"
            ? t("photos.alreadyHasAfter")
            : t("photos.failed", { count: failed }),
      );
    }
    load();
  }

  // Deleting a "before" photo deletes the whole comparison (the server removes its "after" too).
  async function remove(photo: Photo) {
    const wholePair = photo.kind === "before" && photos.some((p) => p.beforeId === photo.id);
    const ok = await dialog.confirm({
      message: wholePair ? t("photos.confirmDeletePair") : t("photos.confirmDelete"),
      confirmLabel: t("common.delete"),
    });
    if (!ok) return;
    await api(`/photos/${photo.id}`, { method: "DELETE" });
    setOpen(null);
    load();
  }

  const show = (photo: Photo) => setOpen(ordered.indexOf(photo));
  const current = open === null ? null : ordered[open];
  const busy = progress !== null;

  return (
    // id="photos": the job page scrolls here when "after" photos are missing.
    <section id="photos" className="card scroll-mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">
          {t("photos.title")} {pairs.length > 0 && <span className="text-sm font-normal text-muted">({pairs.length})</span>}
        </h2>
        {canUpload && (
          <UploadButtons
            multiple
            disabled={busy}
            cameraLabel={t("photos.takeBefore")}
            fileLabel={t("photos.addBefore")}
            onFiles={(files) => upload(files)}
            className="w-full sm:w-auto"
          />
        )}
      </div>

      {progress && <p className="text-sm text-accent">{t("photos.uploading", { done: progress.done + 1, total: progress.total })}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {pairs.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-border px-4 py-8 text-center text-sm text-muted">
          {canUpload ? t("photos.emptyHint") : t("photos.empty")}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {pairs.map((pair, i) => {
            const { before, after } = pair;
            const main = before ?? after!;
            return (
              <li key={main.id} className="space-y-3 rounded-xl border border-border bg-bg/40 p-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{t("photos.pairTitle", { n: i + 1 })}</h3>
                  <span className={`mr-auto rounded-full px-2 py-0.5 text-xs ${before && after ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>
                    {before && after ? t("photos.pairDone") : t("photos.waitingAfter")}
                  </span>
                  {canUpload && (
                    <button
                      className="rounded-lg p-1.5 text-muted transition-colors hover:bg-red-500/10 hover:text-red-400"
                      title={t("photos.deletePair")}
                      aria-label={t("photos.deletePair")}
                      onClick={() => remove(main)}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>

                {before && after ? (
                  // Both photos → the comparison slider, plus small buttons to see each one big.
                  <>
                    <BeforeAfterSlider beforeSrc={photoUrl(before.id, "full")} afterSrc={photoUrl(after.id, "full")} />
                    <div className="flex items-center gap-2">
                      {[before, after].map((p) => (
                        <button
                          key={p.id}
                          className="flex items-center gap-2 rounded-lg border border-border py-1 pr-2.5 pl-1 text-xs text-muted transition-colors hover:text-slate-100"
                          onClick={() => show(p)}
                        >
                          <img src={photoUrl(p.id, "thumb")} alt="" loading="lazy" className="size-8 rounded object-cover" />
                          {t(`photos.${p.kind}`)}
                        </button>
                      ))}
                      <span className="ml-auto hidden text-xs text-muted sm:inline">{t("photos.compareHint")}</span>
                    </div>
                  </>
                ) : (
                  // One photo so far → the photo and an empty spot for the other one.
                  <div className="grid grid-cols-2 gap-2">
                    {before ? (
                      <PhotoTile photo={before} label={t("photos.before")} onClick={() => show(before)} />
                    ) : (
                      <EmptyTile label={t("photos.before")}>{t("photos.noBefore")}</EmptyTile>
                    )}
                    {after ? (
                      <PhotoTile photo={after} label={t("photos.after")} onClick={() => show(after)} />
                    ) : (
                      <EmptyTile label={t("photos.after")}>
                        {canUpload && before ? (
                          <UploadButtons
                            stacked
                            disabled={busy}
                            cameraLabel={t("photos.takePhoto")}
                            fileLabel={t("photos.addAfter")}
                            onFiles={(files) => upload(files.slice(0, 1), before.id)}
                            className="w-full"
                          />
                        ) : (
                          t("photos.noAfter")
                        )}
                      </EmptyTile>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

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
              {t("photos.pairTitle", { n: pairNumber(current) })} · {t(`photos.${current.kind}`)} · {format.dateTime(current.createdAt)}
              {current.uploadedByFirstName && ` · ${current.uploadedByFirstName} ${current.uploadedByLastName}`}
            </span>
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

// A square with a photo and its label ("Before" / "After"); tap to see it big.
function PhotoTile({ photo, label, onClick }: { photo: Photo; label: string; onClick: () => void }) {
  return (
    <button className="relative aspect-square overflow-hidden rounded-lg bg-bg" onClick={onClick}>
      <img src={photoUrl(photo.id, "thumb")} alt={label} loading="lazy" className="size-full object-cover" />
      <span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{label}</span>
    </button>
  );
}

// An empty square with a dashed border, waiting for a photo.
function EmptyTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-2 text-center text-xs text-muted">
      <span className="text-sm font-medium text-slate-300">{label}</span>
      {children}
    </div>
  );
}

// Labels around hidden file inputs: tapping one opens the camera or the gallery.
// Camera: `capture` opens the phone's back camera ("environment") straight away;
// shown only on touch screens. Gallery / files: on a computer this is the only button.
function UploadButtons({
  onFiles,
  cameraLabel,
  fileLabel,
  multiple = false,
  stacked = false,
  disabled = false,
  className = "",
}: {
  onFiles: (files: File[]) => void;
  cameraLabel: string;
  fileLabel: string;
  multiple?: boolean;
  stacked?: boolean; // one under the other (in the small empty square)
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  function pick(e: ChangeEvent<HTMLInputElement>) {
    onFiles([...(e.target.files ?? [])]);
    e.target.value = ""; // allow picking the same file again
  }
  const size = stacked ? "px-2 py-2 text-xs" : "py-2.5 text-sm sm:py-2";
  return (
    <div className={`flex gap-2 ${stacked ? "flex-col" : ""} ${disabled ? "pointer-events-none opacity-50" : ""} ${className}`}>
      <label className={`btn-ghost hidden flex-1 cursor-pointer gap-1.5 pointer-coarse:inline-flex ${stacked ? "" : "sm:flex-none"} ${size}`}>
        <CameraIcon />
        {cameraLabel}
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
      </label>
      <label className={`btn-ghost flex-1 cursor-pointer gap-1.5 ${stacked ? "" : "sm:flex-none"} ${size}`}>
        <GalleryIcon />
        <span className="pointer-coarse:hidden">{fileLabel}</span>
        <span className="hidden pointer-coarse:inline">{t("photos.fromGallery")}</span>
        <input type="file" accept="image/*" multiple={multiple} className="hidden" onChange={pick} />
      </label>
    </div>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4 shrink-0">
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
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4 shrink-0">
      <path
        fillRule="evenodd"
        d="M1 5.25A2.25 2.25 0 0 1 3.25 3h13.5A2.25 2.25 0 0 1 19 5.25v9.5A2.25 2.25 0 0 1 16.75 17H3.25A2.25 2.25 0 0 1 1 14.75v-9.5Zm1.5 5.81v3.69c0 .41.34.75.75.75h13.5c.41 0 .75-.34.75-.75v-2.69l-2.22-2.22a.75.75 0 0 0-1.06 0l-1.91 1.9.47.47a.75.75 0 1 1-1.06 1.06L6.53 8.84a.75.75 0 0 0-1.06 0L2.5 11.06Zm10-3.56a1 1 0 1 0 2 0 1 1 0 0 0-2 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4">
      <path
        fillRule="evenodd"
        d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.44c-.8.08-1.58.18-2.36.3a.75.75 0 1 0 .23 1.49l.15-.02.84 10.52A2.75 2.75 0 0 0 7.6 19h4.8a2.75 2.75 0 0 0 2.74-2.52l.84-10.52.15.02a.75.75 0 0 0 .23-1.49c-.78-.12-1.57-.22-2.36-.3v-.44A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.67.03 2.5.08v-.33c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.33C8.33 4.03 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
