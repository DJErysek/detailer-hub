// Blocks the whole app while there is no connection (see connection.ts).
// The app stays underneath, untouched: what was typed in a form is still
// there when the connection comes back. `inert` makes it unclickable and
// invisible to the keyboard and screen readers while blocked.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { checkNow, useOnline } from "../connection";

export function OfflineGuard({ children }: { children: ReactNode }) {
  const online = useOnline();
  return (
    <>
      <div inert={!online}>{children}</div>
      {!online && <OfflineScreen />}
    </>
  );
}

function OfflineScreen() {
  const { t } = useTranslation();
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-bg/95 p-6 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="offline-title"
      aria-describedby="offline-text"
    >
      <div className="w-full max-w-sm space-y-4 text-center [animation:dialog-in_180ms_ease-out]">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-border bg-surface text-muted">
          {/* Wi-Fi with a slash */}
          <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 5-2.4M16.7 11.4A10 10 0 0 1 19 12.5M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
          </svg>
        </div>
        <h1 id="offline-title" className="text-xl font-semibold">
          {t("offline.title")}
        </h1>
        <p id="offline-text" className="text-sm text-muted">
          {t("offline.text")}
        </p>
        <p className="flex items-center justify-center gap-2 text-sm text-muted" aria-live="polite">
          <span className="size-3 animate-spin rounded-full border-2 border-muted border-t-transparent" aria-hidden="true" />
          {t("offline.retrying")}
        </p>
        <button className="btn" onClick={checkNow}>
          {t("offline.tryNow")}
        </button>
      </div>
    </div>
  );
}
