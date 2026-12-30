// Live updates from the server (see apps/server/src/live.ts).
//
// One connection (EventSource) is shared by the whole app; pages subscribe
// with useLiveEvents() and reload their data when something they show has
// changed on another device:
//
//   useLiveEvents((e) => { if (e.type === "job" && e.id === jobId) reload(); });
//
// The connection is opened when the first page subscribes and closed when
// the last one goes away.
import { useEffect, useRef } from "react";
import { onBackOnline, reportNetworkError } from "./connection";

export type LiveEvent =
  | { type: "job"; id: string }
  | { type: "photos"; jobId: string }
  // Sent by this file after the connection came back (e.g. the phone lost
  // signal for a while): events from that time were missed, reload all.
  | { type: "reconnected" };

type Listener = (event: LiveEvent) => void;

const listeners = new Set<Listener>();
let source: EventSource | null = null;
let wasConnected = false;

function connect() {
  source = new EventSource("/api/events"); // the session cookie goes along automatically
  source.onopen = () => {
    if (wasConnected) emit({ type: "reconnected" });
    wasConnected = true;
  };
  source.onmessage = (message) => emit(JSON.parse(message.data) as LiveEvent);
  // On errors the browser reconnects by itself. If the server refused us
  // (e.g. logged out → 401) it gives up, which is what we want.
  // A lost connection is also the quickest sign that we are offline.
  source.onerror = () => reportNetworkError();
}

function emit(event: LiveEvent) {
  for (const listener of listeners) listener(event);
}

// The app was blocked without a connection and is back: changes made on other
// devices meanwhile were missed, and requests may have failed – reload all.
onBackOnline(() => emit({ type: "reconnected" }));

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (!source || source.readyState === EventSource.CLOSED) connect();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      source?.close();
      source = null;
      wasConnected = false;
    }
  };
}

export function useLiveEvents(onEvent: Listener) {
  // Always call the newest version of the callback without reconnecting.
  const latest = useRef(onEvent);
  latest.current = onEvent;
  useEffect(() => subscribe((e) => latest.current(e)), []);
}
