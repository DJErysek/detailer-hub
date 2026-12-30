// Shown only in the public demo: a strip that says the data is not kept,
// and a message when a visitor tries something the demo does not allow
// (changing accounts, roles or passwords – the server answers "demo_readonly").
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useAppConfig } from "../config";
import { useDialog } from "./Dialog";

export const DEMO_READONLY_EVENT = "demo-readonly";

export function DemoNotice() {
  const { t } = useTranslation();
  const config = useAppConfig();
  const dialog = useDialog();

  useEffect(() => {
    const show = () => dialog.alert(t("demo.readonly"));
    window.addEventListener(DEMO_READONLY_EVENT, show);
    return () => window.removeEventListener(DEMO_READONLY_EVENT, show);
  }, [dialog, t]);

  if (!config?.demo) return null;
  return (
    <div className="border-b border-amber-400/30 bg-amber-400/10 px-4 py-2 text-center text-xs text-amber-200">
      {t("demo.banner")}
    </div>
  );
}
