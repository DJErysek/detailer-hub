// Photos of a job: "before" and "after" galleries, a full-screen viewer
// and the before/after comparison slider.
import { useCallback, useEffect, useState } from "react";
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
          <div className="flex items-center gap-3">
            <h3 className="mr-auto font-medium">
              {t(`photos.${kind}`)} <span className="text-sm text-muted">({byKind(kind).length})</span>
            </h3>
            {canUpload && (
              // A label around a hidden input: tapping it opens the camera / gallery.
              <label className={`btn-ghost cursor-pointer text-sm ${progress ? "pointer-events-none opacity-50" : ""}`}>
                + {t("photos.add")}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    upload(kind, e.target.files);
                    e.target.value = ""; // allow picking the same file again
                  }}
                />
              </label>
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
