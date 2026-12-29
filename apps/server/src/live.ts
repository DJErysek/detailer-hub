// Live updates: when someone changes a job, every other open device learns
// about it right away and reloads it – no need to refresh the page.
//
// It uses Server-Sent Events (SSE): the browser opens GET /api/events once
// and keeps the connection open; the server writes a short line into it
// whenever something changes. Simpler than WebSockets, because data only
// needs to go one way (server → browser), and the browser reconnects by
// itself if the connection drops.
//
// Events say only WHAT changed (e.g. "job 123"), never the data itself:
// each device then asks for the data with its own session, so permissions
// are checked as usual and nobody sees more than they may.
//
// Note: the list of listeners lives in this server's memory, so it works
// with one server process. Running several would need a shared channel
// between them (e.g. PostgreSQL LISTEN/NOTIFY or Redis).
import { EventEmitter } from "node:events";
import type { FastifyInstance } from "fastify";
import { requirePermission } from "./auth.js";

export type LiveEvent =
  | { type: "job"; id: string } // created, edited, status changed or deleted
  | { type: "photos"; jobId: string }; // a photo was added or removed

const bus = new EventEmitter();
bus.setMaxListeners(0); // one listener per open device – no artificial limit

/** Tell every open device that something changed. */
export function publish(event: LiveEvent) {
  bus.emit("event", event);
}

export async function liveRoutes(app: FastifyInstance) {
  app.get("/api/events", { preHandler: requirePermission("jobs.view") }, (request, reply) => {
    // We write to the connection ourselves instead of sending one reply.
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // tell proxies (nginx) not to hold the data back
    });
    // If the connection drops, the browser tries again after 3 seconds.
    res.write("retry: 3000\n\n");

    const send = (event: LiveEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`);
    bus.on("event", send);

    // A comment line every 25 s keeps the connection from being closed as idle.
    const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000);

    request.raw.on("close", () => {
      clearInterval(heartbeat);
      bus.off("event", send);
    });
  });
}
