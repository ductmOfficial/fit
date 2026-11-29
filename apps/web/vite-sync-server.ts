import type { IncomingMessage, ServerResponse } from "node:http";

import { PGlite } from "@electric-sql/pglite";
import { SERVER_SCHEMA, handleSyncRequest, type SyncServerOptions } from "@fit/sync/server";
import type { Connect, Plugin } from "vite";

/**
 * Serves the sync API from `vite dev` and `vite preview`, with the same handlers as production on
 * an in-memory PGlite database. Data lasts until the server stops. The signup code is
 * SIGNUP_CODE, or "local" when unset. Never part of a build.
 */
export function localSyncServer(): Plugin {
  let options: Promise<SyncServerOptions> | undefined;
  const handle: Connect.NextHandleFunction = (req: IncomingMessage, res: ServerResponse, next) => {
    if (!req.url?.startsWith("/api/")) {
      next();
      return;
    }
    const ready = (options ??= (async () => {
      const db = new PGlite();
      await db.exec(SERVER_SCHEMA);
      return { db, signupCode: process.env.SIGNUP_CODE ?? "local" };
    })());
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      void (async () => {
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (typeof value === "string") headers.set(key, value);
        }
        const method = req.method ?? "GET";
        const request = new Request(`http://localhost${req.url ?? "/"}`, {
          method,
          headers,
          body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
        });
        const response = await handleSyncRequest(request, await ready);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        res.end(Buffer.from(await response.arrayBuffer()));
      })().catch((error: unknown) => {
        res.statusCode = 500;
        res.end(String(error));
      });
    });
  };
  return {
    name: "fit:local-sync-server",
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    },
  };
}
