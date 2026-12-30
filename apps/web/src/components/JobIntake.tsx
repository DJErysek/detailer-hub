// Vehicle intake protocol on the job page: mileage, fuel, damage, items left
// in the car, the client's signature, and buttons to print it or save the PDF.
//
// The client can sign in two ways:
// - on the screen, with a finger (SignaturePad) – the signature goes into the PDF,
// - on paper – the PDF always has lines for both signatures.
// After signing on the screen the protocol is locked (the server and the
// database refuse changes too): it can only be printed or saved as a PDF.
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api";
import { useFormat } from "../format";
import { useLiveEvents } from "../live";
import { useDialog } from "./Dialog";
import { SignaturePad } from "./SignaturePad";

type Intake = {
  mileage: number | null;
  fuel: number | null;
  damage: string | null;
  items: string | null;
  signedAt: string | null;
  updatedAt: string | null;
};
type Draft = { mileage: string; fuel: number | null; damage: string; items: string };

const FUEL_LEVELS = [0, 1, 2, 3, 4] as const;

const toDraft = (i: Intake): Draft => ({
  mileage: i.mileage?.toString() ?? "",
  fuel: i.fuel,
  damage: i.damage ?? "",
  items: i.items ?? "",
});
const sameDraft = (a: Draft, b: Draft) =>
  a.mileage === b.mileage && a.fuel === b.fuel && a.damage.trim() === b.damage.trim() && a.items.trim() === b.items.trim();

export function JobIntake({ jobId, canEdit }: { jobId: string; canEdit: boolean }) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const dialog = useDialog();
  const [intake, setIntake] = useState<Intake | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [signing, setSigning] = useState(false);
  // Set after a try to sign with mileage or fuel missing – then those fields turn red.
  const [showMissing, setShowMissing] = useState(false);

  const show = useCallback((data: Intake) => {
    setIntake(data);
    setDraft(toDraft(data));
  }, []);
  const load = useCallback(() => api<Intake>(`/jobs/${jobId}/intake`).then(show), [jobId, show]);
  useEffect(() => {
    load();
  }, [load]);
  // Changed on another device → show the new version, unless we are in the middle of typing.
  useLiveEvents((e) => {
    if ((e.type === "job" && e.id === jobId) || e.type === "reconnected") {
      api<Intake>(`/jobs/${jobId}/intake`).then((data) => {
        setIntake(data);
        setDraft((d) => (d && intake && !sameDraft(d, toDraft(intake)) ? d : toDraft(data)));
      });
    }
  });

  if (!intake || !draft) return null;

  const dirty = !sameDraft(draft, toDraft(intake));
  const mileage = draft.mileage.replace(/\s/g, "");
  const mileageOk = mileage === "" || (/^\d{1,7}$/.test(mileage));
  // Mileage and fuel level are required before the client can sign.
  const missingMileage = showMissing && mileage === "";
  const missingFuel = showMissing && draft.fuel === null;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pdfUrl = `/api/jobs/${jobId}/protocol.pdf?lang=${i18n.language.startsWith("en") ? "en" : "pl"}&tz=${encodeURIComponent(timeZone)}`;
  const locked = Boolean(intake.signedAt);

  // Print: the PDF is loaded into an invisible frame and the browser's print
  // window opens. Phones can't print from a frame – there the PDF opens in a
  // new tab, where the phone's viewer has Print / Share.
  function print() {
    if (window.matchMedia("(pointer: coarse)").matches) {
      window.open(pdfUrl, "_blank", "noopener");
      return;
    }
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    frame.src = pdfUrl;
    frame.onload = () => {
      try {
        frame.contentWindow!.focus();
        frame.contentWindow!.print();
      } catch {
        window.open(pdfUrl, "_blank", "noopener");
      }
      setTimeout(() => frame.remove(), 60_000);
    };
    document.body.appendChild(frame);
  }

  async function save() {
    if (!draft || !mileageOk) return false;
    setSaving(true);
    try {
      show(
        await api<Intake>(`/jobs/${jobId}/intake`, {
          method: "PUT",
          body: {
            mileage: mileage === "" ? null : Number(mileage),
            fuel: draft.fuel,
            damage: draft.damage,
            items: draft.items,
          },
        }),
      );
      return true;
    } finally {
      setSaving(false);
    }
  }

  // The client signs what is saved – so unsaved changes are saved first.
  // Signing locks the protocol, so we ask once more.
  async function startSigning() {
    if (mileage === "" || draft!.fuel === null) {
      setShowMissing(true);
      document.getElementById(`intake-${mileage === "" ? "mileage" : "fuel"}-${jobId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const ok = await dialog.confirm({
      message: t("intake.confirmSign"),
      confirmLabel: t("intake.signOnScreen"),
      danger: false,
    });
    if (!ok) return;
    if (dirty && !(await save())) return;
    setSigning(true);
  }

  async function saveSignature(image: string) {
    show(await api<Intake>(`/jobs/${jobId}/intake/signature`, { method: "PUT", body: { image } }));
    setSigning(false);
  }


  const fuelLabel = (level: number) => t(`intake.fuelLevels.${level}`);

  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold">{t("intake.title")}</h2>
        <div className="flex gap-2">
          <button className="btn-ghost inline-flex items-center gap-2" onClick={print}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
              <path d="M7 14h10v7H7z" />
            </svg>
            {t("intake.print")}
          </button>
          <a className="btn-ghost inline-flex items-center gap-2" href={`${pdfUrl}&download=1`} download>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5M12 12v6M9 15l3 3 3-3" />
            </svg>
            {t("intake.savePdf")}
          </a>
        </div>
      </div>

      {locked && (
        <p className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {t("intake.locked")}
        </p>
      )}

      {canEdit && !locked ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm text-muted">
                {t("intake.mileage")} <span className="text-red-400" title={t("intake.requiredToSign")}>*</span>
              </span>
              <div className="relative">
                <input
                  id={`intake-mileage-${jobId}`}
                  aria-invalid={!mileageOk || missingMileage}
                  className={`field pr-12 ${mileageOk && !missingMileage ? "" : "border-red-500"}`}
                  inputMode="numeric"
                  placeholder="0"
                  value={draft.mileage}
                  onChange={(e) => setDraft({ ...draft, mileage: e.target.value })}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">km</span>
              </div>
              {missingMileage && <span className="block text-sm text-red-400">{t("intake.mileageRequired")}</span>}
            </label>
            <div className="space-y-1.5" id={`intake-fuel-${jobId}`}>
              <span className="text-sm text-muted">
                {t("intake.fuel")} <span className="text-red-400" title={t("intake.requiredToSign")}>*</span>
              </span>
              {/* Tapping the chosen level again clears it. */}
              <div
                className={`grid grid-cols-5 gap-1.5 rounded-lg ${missingFuel ? "outline outline-offset-2 outline-red-500" : ""}`}
                role="radiogroup"
                aria-label={t("intake.fuel")}
                aria-invalid={missingFuel}
              >
                {FUEL_LEVELS.map((level) => {
                  const active = draft.fuel !== null && level <= draft.fuel;
                  return (
                    <button
                      key={level}
                      type="button"
                      role="radio"
                      aria-checked={draft.fuel === level}
                      onClick={() => setDraft({ ...draft, fuel: draft.fuel === level ? null : level })}
                      className={`rounded-lg border px-0.5 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                        active ? "border-accent bg-accent/15 text-accent" : "border-border text-muted hover:text-slate-100"
                      } ${draft.fuel === level ? "ring-1 ring-accent" : ""}`}
                    >
                      {fuelLabel(level)}
                    </button>
                  );
                })}
              </div>
              {missingFuel && <span className="block text-sm text-red-400">{t("intake.fuelRequired")}</span>}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm text-muted">{t("intake.damage")}</span>
            <textarea
              className="field min-h-20"
              placeholder={t("intake.damageHint")}
              maxLength={2000}
              value={draft.damage}
              onChange={(e) => setDraft({ ...draft, damage: e.target.value })}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm text-muted">{t("intake.items")}</span>
            <textarea
              className="field min-h-16"
              placeholder={t("intake.itemsHint")}
              maxLength={2000}
              value={draft.items}
              onChange={(e) => setDraft({ ...draft, items: e.target.value })}
            />
          </label>
          {dirty && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button className="btn w-full sm:w-auto" disabled={saving || !mileageOk} onClick={save}>
                {t("common.save")}
              </button>
              <button className="btn-ghost w-full sm:w-auto" disabled={saving} onClick={() => setDraft(toDraft(intake))}>
                {t("common.cancel")}
              </button>

            </div>
          )}
        </div>
      ) : (
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <ReadOnly label={t("intake.mileage")} value={intake.mileage != null ? `${intake.mileage.toLocaleString(i18n.language)} km` : null} />
          <ReadOnly label={t("intake.fuel")} value={intake.fuel != null ? fuelLabel(intake.fuel) : null} />
          <ReadOnly label={t("intake.damage")} value={intake.damage} wide />
          <ReadOnly label={t("intake.items")} value={intake.items} wide />
        </dl>
      )}

      {/* The client's signature */}
      <div className="space-y-3 border-t border-border pt-4">
        <h3 className="font-medium">{t("intake.signature")}</h3>
        {intake.signedAt ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            {/* White background: the signature is dark ink, like on paper. */}
            <img
              src={`/api/jobs/${jobId}/intake/signature.png?v=${encodeURIComponent(intake.signedAt)}`}
              alt={t("intake.signature")}
              className="h-28 w-full max-w-sm rounded-xl bg-white object-contain p-2"
            />
            <p className="text-sm text-muted">{t("intake.signedAt", { date: format.dateTime(intake.signedAt) })}</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">{t("intake.notSigned")}</p>
            {canEdit && <p className="text-sm text-muted">{t("intake.requiredToSign")}</p>}
            {canEdit && (
              <button className="btn w-full sm:w-auto" disabled={saving || !mileageOk} onClick={startSigning}>
                {t("intake.signOnScreen")}
              </button>
            )}
          </>
        )}
      </div>

      {signing && <SignaturePad onCancel={() => setSigning(false)} onSave={saveSignature} />}
    </section>
  );
}

function ReadOnly({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-muted">{label}</dt>
      <dd className={`whitespace-pre-line ${value ? "" : "text-muted"}`}>{value || t("intake.notGiven")}</dd>
    </div>
  );
}
