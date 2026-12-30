// Top bar + page content for logged-in users.
//
// The menu is shown in two ways from one list of tabs:
// - computer: tabs in the top bar – icons only on medium screens (md),
//   icons with names on wide ones (lg),
// - phone: a bar with icons fixed to the bottom of the screen, within reach
//   of the thumb – like in phone apps. All tabs fit, nothing to scroll.
import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth, useCan } from "../auth";
import { DemoNotice } from "./DemoNotice";
import { animateChange } from "../viewTransition";
import { LanguageSwitcher } from "./LanguageSwitcher";

type Tab = { to: string; label: string; icon: ReactNode; end?: boolean };

export function AppLayout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const can = useCan();

  // Only the tabs this person may open – the same rules as on the server.
  const tabs: Tab[] = [
    { to: "/", end: true, label: t("nav.home"), icon: <HomeIcon /> },
    ...(can("jobs.view") ? [{ to: "/jobs", label: t("nav.jobs"), icon: <JobsIcon /> }] : []),
    ...(can("clients.view") ? [{ to: "/clients", label: t("nav.clients"), icon: <ClientsIcon /> }] : []),
    ...(can("services.manage") ? [{ to: "/services", label: t("nav.services"), icon: <PriceIcon /> }] : []),
    ...(user?.isOwner
      ? [
          { to: "/team", label: t("nav.team"), icon: <TeamIcon /> },
          { to: "/roles", label: t("nav.roles"), icon: <RolesIcon /> },
        ]
      : []),
  ];

  // Tab change with a slide: to the left when the new tab is further right
  // in the menu, to the right when it is further left.
  const location = useLocation();
  const navigate = useNavigate();
  const pageShown = useRef<(() => void) | null>(null);
  // The tab clicked last. Fast clicks start new animations that cut off older
  // ones; whichever change runs, it opens this tab, so the last click wins.
  const target = useRef(location.pathname);
  const tabIndex = (path: string) => tabs.findIndex((tab) => (tab.end ? path === tab.to : path === tab.to || path.startsWith(tab.to + "/")));

  // The new page is on screen → let the animation take its "after" picture.
  useLayoutEffect(() => {
    target.current = location.pathname;
    pageShown.current?.();
    pageShown.current = null;
  }, [location.pathname]);

  function openTab(e: MouseEvent, index: number) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab etc.: leave it to the browser
    // Compare with the last click, not with `location` – during fast clicks it is not updated yet.
    if (target.current === tabs[index].to) {
      e.preventDefault();
      return;
    }
    const current = tabIndex(target.current);
    e.preventDefault();
    target.current = tabs[index].to;
    animateChange(
      "tab",
      () =>
        new Promise<void>((resolve) => {
          pageShown.current = resolve;
          navigate(target.current);
          setTimeout(resolve, 500); // never wait forever
        }),
      index >= current ? "forward" : "back",
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <img src="/icon.svg" alt="" className="size-8" />

          {/* Computer: tabs in the top bar. */}
          <nav className="hidden gap-1 md:flex">
            {tabs.map((tab, i) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                onClick={(e) => openTab(e, i)}
                title={tab.label}
                aria-label={tab.label}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-2.5 py-2 lg:px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive ? "bg-accent/15 text-accent" : "text-muted hover:bg-surface hover:text-slate-100"
                  }`
                }
              >
                <span className="size-5">{tab.icon}</span>
                <span className="hidden lg:inline">{tab.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <button className="btn-ghost" onClick={logout}>
              {t("common.logout")}
            </button>
          </div>
        </div>
      </header>
      <DemoNotice />

      {/* pb-28 on phones: the last bit of a page must not hide behind the bottom bar. */}
      <main className="mx-auto max-w-5xl px-4 pt-8 pb-28 md:pb-8">
        <Outlet />
      </main>

      {/* Phone: bar at the bottom. pb-[env(…)] keeps it above the iPhone home line. */}
      <nav className="vt-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-lg">
          {tabs.map((tab, i) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              onClick={(e) => openTab(e, i)}
              className={({ isActive }) =>
                `relative flex min-w-0 flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors ${
                  isActive ? "text-accent" : "text-muted active:text-slate-100"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {/* Small glowing line above the active tab. */}
                  {isActive && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-accent shadow-[0_0_12px] shadow-accent" />}
                  <span className={`size-6 transition-transform ${isActive ? "scale-110" : ""}`}>{tab.icon}</span>
                  <span className="max-w-full truncate px-0.5">{tab.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

// Outline icons, 24×24, drawn with the text colour (currentColor).
function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-full">
      <path d={d} />
    </svg>
  );
}

const HomeIcon = () => <Icon d="m3 11.5 8.3-7.4a1 1 0 0 1 1.4 0l8.3 7.4M5 10v9a1 1 0 0 0 1 1h4v-5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5h4a1 1 0 0 0 1-1v-9" />;
const JobsIcon = () => <Icon d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />;
const ClientsIcon = () => <Icon d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 14a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z" />;
const PriceIcon = () => (
  <Icon d="M7 7h.01M7 3h5c.51 0 1.02.2 1.41.59l7 7a2 2 0 0 1 0 2.82l-7 7a2 2 0 0 1-2.82 0l-7-7A2 2 0 0 1 3 12V7a4 4 0 0 1 4-4Z" />
);
const TeamIcon = () => (
  <Icon d="M17 20h5v-2a3 3 0 0 0-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.28-.36-1.86M7 20H2v-2a3 3 0 0 1 5.36-1.86M7 20v-2c0-.66.13-1.28.36-1.86m0 0a5 5 0 0 1 9.28 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM7 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
);
const RolesIcon = () => (
  <Icon d="m9 12 2 2 4-4m5.62-4.02A11.96 11.96 0 0 1 12 2.94a11.96 11.96 0 0 1-8.62 3.04A12 12 0 0 0 3 9c0 5.59 3.82 10.29 9 11.62 5.18-1.33 9-6.03 9-11.62 0-1.04-.13-2.05-.38-3.02Z" />
);
