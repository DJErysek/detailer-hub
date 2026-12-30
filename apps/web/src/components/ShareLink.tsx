// "Link for the client" on the job page: make the link, copy it, send it by
// text message, or turn it off. The client opens it and sees the status of
// their car without logging in (pages/PublicStatusPage.tsx).
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type Job } from "../api";
import { useDialog } from "./Dialog";

export function ShareLink({ job, canEdit, onChange }: { job: Job; canEdit: boolean; onChange: () => void }) {
  const { t } = useTranslation();
  const dialog = useDialog();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Nobody may make a link and there is none → nothing to show.
  if (!job.shareToken && !canEdit) return null;

  const url = job.shareToken ? `${window.location.origin}/s/${job.shareToken}` : null;
  const tel = job.client.phone?.replace(/[^\d+]/g, "");
  const smsLink =
    url && tel
      ? `sms:${tel}${/iPhone|iPad|iPod/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(
          t("share.sms", { car: `${job.vehicle.make} ${job.vehicle.model}`, link: url }),
        )}`
      : null;

  async function create() {
    setBusy(true);
    try {
      await api(`/jobs/${job.id}/share`, { method: "POST" });
      onChange();
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    const ok = await dialog.confirm({ message: t("share.confirmDisable"), confirmLabel: t("share.disable") });
    if (!ok) return;
    await api(`/jobs/${job.id}/share`, { method: "DELETE" });
    onChange();
  }

  // The clipboard API works only on https (or localhost). On a phone opened
  // over the local network it is missing – then the old way: select and copy.
  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      input.current?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto font-medium">{t("share.title")}</h2>
        {url && canEdit && (
          <button className="text-sm text-muted hover:text-red-400" onClick={disable}>
            {t("share.disable")}
          </button>
        )}
      </div>
      {url ? (
        <>
          <p className="text-sm text-muted">{t("share.hint")}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input ref={input} className="field min-w-0 flex-1 text-sm text-muted" readOnly value={url} onFocus={(e) => e.target.select()} />
            <div className="flex gap-2">
              <button className="btn-ghost flex-1 sm:flex-none" onClick={copy}>
                {copied ? t("share.copied") : t("share.copy")}
              </button>
              {smsLink && (
                <a className="btn-ghost flex-1 text-center sm:flex-none" href={smsLink}>
                  {t("share.sendSms")}
                </a>
              )}
              <a className="btn-ghost flex-1 text-center sm:flex-none" href={url} target="_blank" rel="noopener">
                {t("share.preview")}
              </a>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">{t("share.none")}</p>
          <button className="btn-ghost w-full sm:w-auto" disabled={busy} onClick={create}>
            {t("share.create")}
          </button>
        </>
      )}
    </div>
  );
}
