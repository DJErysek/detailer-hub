// Centered card used by the login and setup screens.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function AuthLayout({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <img src="/icon.svg" alt="" className="mb-4 size-14" />
        <h1 className="text-2xl font-semibold">Detailer Hub</h1>
        <p className="mt-1 text-sm text-muted">{t("app.tagline")}</p>
      </div>
      <div className="card w-full max-w-sm">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
          </div>
          <LanguageSwitcher />
        </div>
        {children}
      </div>
    </div>
  );
}
