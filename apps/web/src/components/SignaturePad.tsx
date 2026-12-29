// Full-screen field where the client signs with a finger (or mouse / stylus).
//
// Drawing is done on a <canvas> with "pointer events", which work the same for
// touch, mouse and pen. Lines are smoothed: each new point is joined with a
// curve through the middle of the previous segment, so the signature doesn't
// look jagged. The result is a PNG with a transparent background.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

const INK = "#111827";

// Only the part with the signature (plus a small margin), without the empty
// space around it – so it is shown large in the app and in the PDF.
function trimmed(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  let top = height, left = width, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] === 0) continue; // transparent
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return canvas;
  const pad = Math.round(Math.min(width, height) * 0.04);
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  const w = Math.min(width, right + pad) - left;
  const h = Math.min(height, bottom + pad) - top;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  out.getContext("2d")!.drawImage(canvas, left, top, w, h, 0, 0, w, h);
  return out;
}

export function SignaturePad({ onSave, onCancel }: { onSave: (png: string) => Promise<void>; onCancel: () => void }) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [empty, setEmpty] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  // Size the canvas to its box, sharp on phone screens (at most 2× pixels – enough
  // for a signature, and the PNG stays small).
  useEffect(() => {
    const canvas = canvasRef.current!;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(scale, scale);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      setEmpty(true); // resizing clears the canvas
    };
    resize();
    window.addEventListener("resize", resize);
    // No scrolling of the page behind while the field is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onCancel]);

  const last = useRef<{ x: number; y: number } | null>(null);
  const mid = useRef<{ x: number; y: number } | null>(null);

  const point = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    last.current = p;
    mid.current = p;
    // A single tap leaves a dot.
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    setEmpty(false);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!last.current || !mid.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    // Many phones collect several points between frames – draw all of them.
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of events) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const p = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
      const m = { x: (last.current.x + p.x) / 2, y: (last.current.y + p.y) / 2 };
      ctx.beginPath();
      ctx.moveTo(mid.current.x, mid.current.y);
      ctx.quadraticCurveTo(last.current.x, last.current.y, m.x, m.y);
      ctx.stroke();
      last.current = p;
      mid.current = m;
    }
  }

  function up() {
    // The curves end in the middle of the last segment – finish the line to the finger.
    if (last.current && mid.current) {
      const ctx = canvasRef.current!.getContext("2d")!;
      ctx.beginPath();
      ctx.moveTo(mid.current.x, mid.current.y);
      ctx.lineTo(last.current.x, last.current.y);
      ctx.stroke();
    }
    last.current = null;
    mid.current = null;
  }

  function clear() {
    const canvas = canvasRef.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
  }

  async function save() {
    setSaving(true);
    setError(false);
    try {
      await onSave(trimmed(canvasRef.current!).toDataURL("image/png"));
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t("intake.signature")}>
      <div className="flex max-h-full w-full max-w-2xl flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-2xl [animation:dialog-in_180ms_ease-out] sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">{t("intake.signature")}</h2>
          <p className="mt-1 text-sm text-muted">{t("intake.statement")}</p>
          <p className="mt-1 text-sm text-amber-300">{t("intake.signLocks")}</p>
        </div>
        {/* Like a sheet of paper: white, with a line to sign on. */}
        <div className="relative h-[45dvh] max-h-80 min-h-48 overflow-hidden rounded-xl bg-white">
          <div className="pointer-events-none absolute inset-x-6 bottom-12 border-b border-slate-300" />
          <span className="pointer-events-none absolute bottom-5 left-6 text-xs text-slate-400">✕ {t("intake.signHere")}</span>
          <canvas
            ref={canvasRef}
            className="absolute inset-0 size-full cursor-crosshair touch-none"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        </div>
        {error && <p className="text-sm text-red-400">{t("intake.signatureFailed")}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button className="btn-ghost" onClick={onCancel} disabled={saving}>
            {t("common.cancel")}
          </button>
          <button className="btn-ghost" onClick={clear} disabled={empty || saving}>
            {t("intake.clear")}
          </button>
          <button className="btn" onClick={save} disabled={empty || saving}>
            {t("intake.confirmSignature")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
