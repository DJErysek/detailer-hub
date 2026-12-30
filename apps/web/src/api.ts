import { reportNetworkError } from "./connection";
// Small wrapper around fetch for talking to the backend.
// The session cookie is sent automatically by the browser.

export type User = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  isOwner: boolean;
  roleId: string | null;
  active: boolean;
  mustCompleteProfile: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

// The logged-in person, with what they are allowed to do.
export type SessionUser = User & {
  roleName: string | null;
  permissions: string[];
};

export type Vehicle = {
  id: string;
  clientId: string;
  make: string;
  model: string;
  plate: string | null;
  color: string | null;
  year: number | null;
  notes: string | null;
};

export type Client = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  createdAt: string;
  vehicles: Vehicle[];
};

// Prices are whole grosze / cents (149.99 zł = 14999), like in the database.
export type Service = { id: string; name: string; price: number };

export const JOB_STATUSES = ["new", "in_progress", "done", "picked_up", "cancelled"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type Person = { id: string; firstName: string; lastName: string };

export type JobItem = { id?: string; serviceId: string | null; name: string; price: number };

export type JobSummary = {
  id: string;
  number: number;
  status: JobStatus;
  scheduledAt: string | null;
  notes: string | null;
  createdAt: string;
  total: number;
  vehicle: { id: string; make: string; model: string; plate: string | null; color: string | null };
  client: { id: string; name: string; phone: string | null };
  assignee: Person | null;
};

// One line of a job's history: created, or status changed – by whom and when.
export type JobEvent = {
  id: string;
  type: "created" | "status";
  status: JobStatus | null;
  createdAt: string;
  user: { firstName: string; lastName: string } | null; // null: account deleted
};

// history is null without the jobs.history permission.
export type Job = JobSummary & {
  items: JobItem[];
  history: JobEvent[] | null;
  shareToken: string | null; // the client's status link, null = none
};

export type Role = {
  id: string;
  name: string;
  permissions: string[];
  userCount: number;
};

// Same rules as the server: 3–32 letters, digits, dot, dash, underscore.
export const USERNAME_PATTERN = "[A-Za-z0-9._\\-]{3,32}";

// Password given to new accounts and after a reset (must be changed at first login).
export const STARTER_PASSWORD = "a1234567890";

// The request got no answer – different from ApiError, where the server said no.
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super("network", { cause });
  }
}

// Requests that got no answer are already handled by the offline screen –
// don't also report them as unhandled errors in the console.
window.addEventListener("unhandledrejection", (e) => {
  if (e.reason instanceof NetworkError) e.preventDefault();
});

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

// Called when the server says we are no longer logged in (session expired,
// logged out in another tab, account deactivated). Set by AuthProvider.
let onSessionLost: (() => void) | null = null;
export function setSessionLostHandler(handler: (() => void) | null) {
  onSessionLost = handler;
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: "same-origin",
    });
  } catch (error) {
    // No answer at all (no internet, server down) → the app gets blocked
    // until the connection is back (connection.ts).
    reportNetworkError();
    throw new NetworkError(error);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The owner reset this user's password while they were using the app:
    // reload, so the "set your password" screen appears.
    if (data.error === "password_change_required" || data.error === "profile_incomplete") {
      window.location.reload();
    }
    // Session gone: show the login screen. The page that asked is about to
    // disappear, so its request just never finishes instead of failing loudly.
    // Public demo: accounts, roles and passwords cannot be changed (DemoNotice explains why).
    if (data.error === "demo_readonly") window.dispatchEvent(new Event("demo-readonly"));
    if (data.error === "unauthorized" && path !== "/auth/me" && onSessionLost) {
      onSessionLost();
      return new Promise<T>(() => {});
    }
    throw new ApiError(res.status, data.error ?? "unknown");
  }
  return data as T;
}
