// Top bar + page content for logged-in users.
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router";
import { useAuth, useCan } from "../auth";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function AppLayout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const can = useCan();

  const link = ({ isActive }: { isActive: boolean }) =>
    `shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${isActive ? "bg-surface text-slate-100" : "text-muted hover:text-slate-100"}`;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <img src="/icon.svg" alt="" className="size-8" />
          {/* On phones the menu drops to its own row below the logo. */}
          <nav className="order-last flex w-full gap-1 overflow-x-auto [scrollbar-width:none] sm:order-none sm:w-auto">
            <NavLink to="/" end className={link}>
              {t("nav.home")}
            </NavLink>
            {can("jobs.view") && (
              <NavLink to="/jobs" className={link}>
                {t("nav.jobs")}
              </NavLink>
            )}
            {can("clients.view") && (
              <NavLink to="/clients" className={link}>
                {t("nav.clients")}
              </NavLink>
            )}
            {can("services.manage") && (
              <NavLink to="/services" className={link}>
                {t("nav.services")}
              </NavLink>
            )}
            {user?.isOwner && (
              <>
                <NavLink to="/team" className={link}>
                  {t("nav.team")}
                </NavLink>
                <NavLink to="/roles" className={link}>
                  {t("nav.roles")}
                </NavLink>
              </>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <button className="btn-ghost" onClick={logout}>
              {t("common.logout")}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
