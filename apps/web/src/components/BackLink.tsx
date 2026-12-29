// "Back to the list" button shown at the top of detail pages
// (e.g. "← All clients"). One component, so every page looks the same.
import type { ReactNode } from "react";
import { Link } from "react-router";

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      // min-h-10 = 40px: big enough to hit with a thumb on a phone.
      className="group inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-surface py-1.5 pr-4 pl-2.5 text-sm font-medium text-muted transition-colors hover:border-accent/50 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <svg
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        // The arrow nudges left on hover, hinting "go back".
        className="size-5 transition-transform group-hover:-translate-x-0.5"
      >
        <path
          fillRule="evenodd"
          d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.83 10l3.94 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z"
          clipRule="evenodd"
        />
      </svg>
      {children}
    </Link>
  );
}
