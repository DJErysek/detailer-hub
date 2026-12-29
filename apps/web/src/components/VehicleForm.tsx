// Form for adding or editing a client's vehicle.
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Vehicle } from "../api";

export type VehicleInput = {
  make: string;
  model: string;
  plate: string;
  color: string;
  year: number | null;
  notes: string;
};

export function VehicleForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Vehicle;
  submitLabel: string;
  onSubmit: (data: VehicleInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    make: initial?.make ?? "",
    model: initial?.model ?? "",
    plate: initial?.plate ?? "",
    color: initial?.color ?? "",
    year: initial?.year ? String(initial.year) : "",
    notes: initial?.notes ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...form, year: form.year ? Number(form.year) : null });
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const maxYear = new Date().getFullYear() + 1;

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <input className="field min-w-0" required maxLength={60} placeholder={t("vehicles.make")} value={form.make} onChange={set("make")} />
        <input className="field min-w-0" required maxLength={60} placeholder={t("vehicles.model")} value={form.model} onChange={set("model")} />
        <input className="field min-w-0 uppercase" maxLength={20} placeholder={t("vehicles.plate")} value={form.plate} onChange={set("plate")} />
        <input className="field min-w-0" maxLength={40} placeholder={t("vehicles.color")} value={form.color} onChange={set("color")} />
        <input className="field min-w-0" type="number" min={1900} max={maxYear} placeholder={t("vehicles.year")} value={form.year} onChange={set("year")} />
      </div>
      <input className="field" maxLength={2000} placeholder={t("vehicles.notes")} value={form.notes} onChange={set("notes")} />
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button className="btn" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}

// "BMW 330i · WA 12345"
export function vehicleLabel(v: Pick<Vehicle, "make" | "model" | "plate">) {
  return [`${v.make} ${v.model}`, v.plate].filter(Boolean).join(" · ");
}
