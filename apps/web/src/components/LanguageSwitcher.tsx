import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../i18n";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  return (
    // shrink-0: never let a long title next to it squeeze the buttons.
    <div className="flex shrink-0 overflow-hidden rounded-lg border border-border text-xs font-medium">
      {LANGUAGES.map((lng) => (
        <button
          key={lng}
          type="button"
          onClick={() => i18n.changeLanguage(lng)}
          className={`px-2.5 py-1.5 uppercase ${
            i18n.language === lng ? "bg-accent text-bg" : "text-muted hover:text-slate-100"
          }`}
        >
          {lng}
        </button>
      ))}
    </div>
  );
}
