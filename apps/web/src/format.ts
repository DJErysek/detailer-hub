// Formatting money and dates in the user's language.
import { useTranslation } from "react-i18next";

// Currency of the studio. Change it here if you are not in Poland.
export const CURRENCY = "PLN";

const locale = (lang: string) => (lang === "pl" ? "pl-PL" : "en-GB");

export function useFormat() {
  const { i18n } = useTranslation();
  const loc = locale(i18n.language);
  return {
    // 14999 -> "149,99 zł"
    money: (cents: number) => new Intl.NumberFormat(loc, { style: "currency", currency: CURRENCY }).format(cents / 100),
    dateTime: (iso: string) => new Intl.DateTimeFormat(loc, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)),
    date: (iso: string) => new Intl.DateTimeFormat(loc, { dateStyle: "medium" }).format(new Date(iso)),
  };
}

// What the user typed in a price field -> grosze. "149,99" / "149.99" / "150" -> 14999 / 15000.
// Returns null when it is not a valid amount.
export function parseMoney(text: string): number | null {
  const normalized = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

// Grosze -> text for a price field: 15000 -> "150", 14999 -> "149,99".
export function moneyInput(cents: number, lang: string) {
  const text = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
  return lang === "pl" ? text.replace(".", ",") : text;
}

// ISO date from the server <-> value of <input type="datetime-local"> (local time).
export function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(value: string) {
  return value ? new Date(value).toISOString() : null;
}
