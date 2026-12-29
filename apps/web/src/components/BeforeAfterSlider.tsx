// Before/after comparison: the "after" photo lies underneath, the "before"
// photo on top is cut off at the slider position. Dragging moves the cut.
import { useState } from "react";
import { useTranslation } from "react-i18next";

export function BeforeAfterSlider({ beforeSrc, afterSrc }: { beforeSrc: string; afterSrc: string }) {
  const { t } = useTranslation();
  const [position, setPosition] = useState(50); // percent from the left

  return (
    <div className="relative aspect-[4/3] w-full select-none overflow-hidden rounded-xl bg-bg">
      <img src={afterSrc} alt={t("photos.after")} className="absolute inset-0 size-full object-cover" draggable={false} />
      <img
        src={beforeSrc}
        alt={t("photos.before")}
        className="absolute inset-0 size-full object-cover"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        draggable={false}
      />
      {/* The dividing line with a handle */}
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow" style={{ left: `${position}%` }}>
        <div className="absolute top-1/2 left-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-sm text-slate-900 shadow">
          ⇆
        </div>
      </div>
      <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{t("photos.before")}</span>
      <span className="pointer-events-none absolute top-2 right-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{t("photos.after")}</span>
      {/* An invisible range input on top: works with mouse, finger and keyboard. */}
      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label={t("photos.compare")}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
