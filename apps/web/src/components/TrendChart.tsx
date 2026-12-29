// Line chart of jobs over time: created, open, finished and cancelled.
// Plain SVG, no chart library. Hover (or arrow keys) shows the values of one
// hour / day / month; a table under the chart holds every number as text.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export type TrendPoint = { start: string; created: number; open: number; finished: number; cancelled: number };
export type TrendUnit = "hour" | "day" | "month";

// Fixed order and colours (checked for colour-blind readers on the app's dark background).
const SERIES = [
  { key: "created", color: "#338ced" },
  { key: "open", color: "#e76624" },
  { key: "finished", color: "#00a888" },
  { key: "cancelled", color: "#d28e05" },
] as const;

const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 32 };

// "2026-12-29T14:00" (local studio time, no zone) → Date for formatting only.
function parseStart(s: string) {
  const [d, t] = s.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, min] = t.split(":").map(Number);
  return new Date(y, m - 1, day, h, min);
}

// Round the top of the scale up to a clean number with whole steps.
function niceScale(max: number) {
  if (max <= 4) return { top: Math.max(max, 1), step: 1 };
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * pow).find((n) => n >= rough)!;
  return { top: Math.ceil(max / step) * step, step };
}

export function TrendChart({ points, unit }: { points: TrendPoint[]; unit: TrendUnit }) {
  const { t, i18n } = useTranslation();
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState<number | null>(null);

  // The SVG is drawn in real pixels, so we follow the box's width.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  const loc = i18n.language === "pl" ? "pl-PL" : "en-GB";
  const fmt =
    unit === "hour"
      ? new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit" })
      : unit === "day"
        ? new Intl.DateTimeFormat(loc, { day: "numeric", month: "short" })
        : new Intl.DateTimeFormat(loc, { month: "short", year: "2-digit" });
  const longFmt =
    unit === "hour"
      ? new Intl.DateTimeFormat(loc, { weekday: "short", hour: "2-digit", minute: "2-digit" })
      : unit === "day"
        ? new Intl.DateTimeFormat(loc, { weekday: "short", day: "numeric", month: "long" })
        : new Intl.DateTimeFormat(loc, { month: "long", year: "numeric" });
  const label = (p: TrendPoint) => fmt.format(parseStart(p.start));

  const n = points.length;
  const innerW = Math.max(width - PAD.left - PAD.right, 10);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const max = Math.max(...points.flatMap((p) => SERIES.map((s) => p[s.key])), 0);
  const { top, step } = niceScale(max);
  const x = (i: number) => PAD.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  // At most ~6 dates under the chart, evenly spread, always including the last one.
  const every = Math.ceil(n / Math.max(2, Math.floor(innerW / 70)));
  const xLabels = points.map((_, i) => i).filter((i) => (n - 1 - i) % every === 0);

  // Mouse / finger position → nearest slot.
  function pick(clientX: number) {
    const rect = boxRef.current!.getBoundingClientRect();
    const rel = (clientX - rect.left - PAD.left) / innerW;
    setActive(Math.min(n - 1, Math.max(0, Math.round(rel * (n - 1)))));
  }

  const a = active === null ? null : points[active];
  // The tooltip sits beside the hover line, on the side with more room, so it never covers the hovered values.
  const TIP_W = 160;
  const tipLeft = active === null ? 0 : x(active) > width / 2 ? Math.max(0, x(active) - 12 - TIP_W) : Math.min(width - TIP_W, x(active) + 12);

  return (
    <div className="space-y-3">
      {/* Legend: colour + name, so the series never depend on colour alone. */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
            {t(`dashboard.series.${s.key}`)}
          </li>
        ))}
      </ul>

      <div
        ref={boxRef}
        className="relative touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        tabIndex={0}
        role="img"
        aria-label={t("dashboard.chartLabel")}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setActive((i) => Math.min(n - 1, (i ?? -1) + 1));
          if (e.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? n) - 1));
        }}
      >
        <svg width={width} height={HEIGHT} className="block">
          {/* Hairline grid and the y scale */}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#3a4659" : "#1f2836"} strokeWidth={1} />
              <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                {v}
              </text>
            </g>
          ))}
          {xLabels.map((i) => (
            <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor={i === n - 1 ? "end" : i === 0 ? "start" : "middle"} className="fill-muted text-[11px]">
              {label(points[i])}
            </text>
          ))}

          {/* Hover line */}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + innerH} stroke="#4b5a70" strokeWidth={1} />}

          {/* The four lines */}
          {SERIES.map((s) => (
            <polyline
              key={s.key}
              points={points.map((p, i) => `${x(i)},${y(p[s.key])}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* Dots on the hovered slot, with a ring in the background colour */}
          {a &&
            SERIES.map((s) => (
              <circle key={s.key} cx={x(active!)} cy={y(a[s.key])} r={4.5} fill={s.color} stroke="#131a26" strokeWidth={2} />
            ))}
        </svg>

        {/* Tooltip */}
        {a && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-40 rounded-lg border border-border bg-bg/95 p-2.5 text-xs shadow-xl"
            style={{ left: tipLeft }}
          >
            <p className="mb-1.5 font-medium text-slate-100">{longFmt.format(parseStart(a.start))}</p>
            {SERIES.map((s) => (
              <p key={s.key} className="flex items-center gap-2 text-muted">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                <span className="mr-auto">{t(`dashboard.series.${s.key}`)}</span>
                <span className="font-medium text-slate-100 tabular-nums">{a[s.key]}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Every number as a table – for screen readers and for anyone who prefers it. */}
      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted hover:text-slate-100">{t("dashboard.showTable")}</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-surface text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">{t("dashboard.when")}</th>
                {SERIES.map((s) => (
                  <th key={s.key} className="px-3 py-2 text-right font-medium">
                    {t(`dashboard.series.${s.key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {points.map((p) => (
                <tr key={p.start}>
                  <td className="px-3 py-1.5">{longFmt.format(parseStart(p.start))}</td>
                  {SERIES.map((s) => (
                    <td key={s.key} className="px-3 py-1.5 text-right tabular-nums">
                      {p[s.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
