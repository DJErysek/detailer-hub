// The client's status page: /s/<token>, opened from the link the studio sends.
// No account, no login – the long random token in the address is the key.
// Shows the car, how far the work is, the services and the signed intake
// protocol. Refreshes itself every 30 seconds and when the client comes back
// to the tab, so they can just keep it open.
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { JobStatus } from "../api";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { useFormat } from "../format";

type PublicStatus = {
  status: JobStatus;
  createdAt: string;
  scheduledAt: string | null;
  vehicle: { make: string; model: string; plate: string | null; color: string | null };
  items: { name: string; price: number }[];
  total: number;
  events: { status: JobStatus; at: string }[];
  protocolSigned: boolean;
};

// The road of a job, step by step ("cancelled" is shown separately).
const STEPS = ["new", "in_progress", "done", "picked_up"] as const;
const REFRESH_MS = 30_000;

export function PublicStatusPage({ token }: { token: string }) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const [data, setData] = useState<PublicStatus | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "not_found" | "error">("loading");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/status/${encodeURIComponent(token)}`);
      if (res.status === 404) return setState("not_found");
      if (!res.ok) throw new Error(String(res.status));
      setData(await res.json());
      setState("ok");
    } catch {
      // Keep showing what we have; only a first load that fails shows an error.
      setState((s) => (s === "ok" ? s : "error"));
    }
  }, [token]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    document.title = t("public.title");
  }, [t]);

  const lang = i18n.language.startsWith("en") ? "en" : "pl";
  const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const pdfUrl = `/api/public/status/${encodeURIComponent(token)}/protocol.pdf?lang=${lang}&tz=${tz}`;

  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pt-6 pb-10">
      <header className="mb-6 flex items-center gap-3">
        <img src="/icon.svg" alt="" className="size-8" />
        <span className="mr-auto font-semibold">Detailer Hub</span>
        <LanguageSwitcher />
      </header>

      {state === "loading" && <p className="text-muted">{t("common.loading")}</p>}
      {state === "not_found" && (
        <div className="card space-y-2 text-center">
          <h1 className="text-lg font-semibold">{t("public.notFoundTitle")}</h1>
          <p className="text-sm text-muted">{t("public.notFound")}</p>
        </div>
      )}
      {state === "error" && (
        <div className="card space-y-3 text-center">
          <p className="text-sm text-muted">{t("public.error")}</p>
          <button className="btn" onClick={load}>
            {t("public.retry")}
          </button>
        </div>
      )}

      {state === "ok" && data && (
        <main className="space-y-4">
          <section className="card space-y-1">
            <p className="text-sm text-muted">{t("public.yourCar")}</p>
            <h1 className="text-2xl font-semibold">
              {data.vehicle.make} {data.vehicle.model}
            </h1>
            <p className="text-sm text-muted">{[data.vehicle.plate, data.vehicle.color].filter(Boolean).join(" · ")}</p>
          </section>

          {data.status === "done" && (
            <p className="rounded-2xl border border-emerald-800/60 bg-emerald-950/40 p-4 font-medium text-emerald-300">
              {t("public.readyBanner")}
            </p>
          )}

          <section className="card">
            {data.status === "cancelled" ? (
              <p className="font-medium text-red-400">{t("public.cancelled")}</p>
            ) : (
              <Steps data={data} />
            )}
            {data.scheduledAt && data.status === "new" && (
              <p className="mt-4 border-t border-border pt-3 text-sm text-muted">
                {t("public.scheduled", { date: format.dateTime(data.scheduledAt) })}
              </p>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="font-semibold">{t("public.services")}</h2>
            <ul className="space-y-1.5 text-sm">
              {data.items.map((item, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mr-auto">{item.name}</span>
                  <span className="tabular-nums">{format.money(item.price)}</span>
                </li>
              ))}
            </ul>
            <p className="flex border-t border-border pt-3 font-semibold">
              <span className="mr-auto">{t("public.total")}</span>
              <span className="tabular-nums">{format.money(data.total)}</span>
            </p>
          </section>

          {data.protocolSigned && (
            <section className="card space-y-3">
              <h2 className="font-semibold">{t("public.protocol")}</h2>
              <p className="text-sm text-muted">{t("public.protocolHint")}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <a className="btn" href={`${pdfUrl}&download=1`} download>
                  {t("public.downloadProtocol")}
                </a>
                <a className="btn-ghost text-center" href={pdfUrl} target="_blank" rel="noopener">
                  {t("public.openProtocol")}
                </a>
              </div>
            </section>
          )}

          <p className="text-center text-xs text-muted">{t("public.autoRefresh")}</p>
        </main>
      )}
    </div>
  );
}

// Vertical steps: done ones with a tick and time, the current one highlighted.
function Steps({ data }: { data: PublicStatus }) {
  const { t } = useTranslation();
  const format = useFormat();
  const current = STEPS.indexOf(data.status as (typeof STEPS)[number]);
  // When a step was reached: the last time the job got that status.
  const reachedAt = (step: (typeof STEPS)[number]) =>
    step === "new" ? data.createdAt : [...data.events].reverse().find((e) => e.status === step)?.at;

  return (
    <ol className="space-y-0">
      {STEPS.map((step, i) => {
        const done = i < current;
        const now = i === current;
        const at = i <= current ? reachedAt(step) : undefined;
        return (
          <li key={step} className="relative flex gap-3 pb-5 last:pb-0">
            {i < STEPS.length - 1 && (
              <span className={`absolute top-7 bottom-1 left-[13px] w-0.5 ${done ? "bg-accent" : "bg-border"}`} aria-hidden="true" />
            )}
            <span
              className={`relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                done
                  ? "border-accent bg-accent text-bg"
                  : now
                    ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px] shadow-accent/50"
                    : "border-border text-muted"
              }`}
            >
              {done ? (
                <svg viewBox="0 0 20 20" fill="currentColor" className="size-4" aria-hidden="true">
                  <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
                </svg>
              ) : (
                i + 1
              )}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`font-medium ${now ? "text-accent" : done ? "" : "text-muted"}`}>
                {t(`public.steps.${step}`)}
                {now && <span className="sr-only"> ({t("public.current")})</span>}
              </p>
              {at && <p className="text-xs text-muted">{format.dateTime(at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
