// Is the server reachable? The app works only with a connection, so when it
// is gone the whole app is blocked (components/OfflineScreen.tsx) until it
// comes back – instead of buttons that fail one by one.
//
// We know the connection is gone when:
// - the browser says so (the "offline" event – Wi-Fi off, no signal), or
// - a request to the server fails without an answer (server down, bad signal).
// Then we ask the server every few seconds (/api/health) until it answers.
import { useSyncExternalStore } from "react";

const RETRY_MS = 3000;
const TIMEOUT_MS = 5000;

let online = navigator.onLine;
let checking = false;
let wakeUp: (() => void) | null = null; // ends the wait between tries early
const listeners = new Set<() => void>();

// Called when the connection comes back – live.ts uses it to make every page
// reload its data (what failed while offline is fetched again).
const backOnline = new Set<() => void>();
export function onBackOnline(callback: () => void) {
  backOnline.add(callback);
}

function set(value: boolean) {
  if (online === value) return;
  online = value;
  for (const listener of listeners) listener();
  if (value) for (const callback of backOnline) callback();
}

async function check() {
  if (checking) return;
  checking = true;
  try {
    while (true) {
      try {
        const res = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (res.ok) {
          set(true);
          return;
        }
      } catch {
        // no answer – still offline
      }
      set(false);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, RETRY_MS);
        wakeUp = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wakeUp = null;
    }
  } finally {
    checking = false;
  }
}

// Called by api() and the live connection when the server didn't answer.
export function reportNetworkError() {
  void check();
}

// "Try now" on the offline screen, or the browser says the network is back:
// ask right away instead of waiting for the next try.
export function checkNow() {
  if (wakeUp) wakeUp();
  else void check();
}

window.addEventListener("offline", () => {
  set(false);
  void check();
});
window.addEventListener("online", checkNow);
if (!online) void check();

export function useOnline() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => online,
  );
}
