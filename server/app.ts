import path from "node:path";
import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import type { AppConfig } from "./config";
import { BadInputError, type BoardService } from "./services/board";

function hostAllowed(host: string | undefined, port: number): boolean {
  if (!host) return false;
  const [hostname, portPart] = host.toLowerCase().split(":");
  if (hostname !== "localhost" && hostname !== "127.0.0.1") return false;
  return portPart === undefined || Number(portPart) === port;
}

export function createApp(opts: {
  board: BoardService;
  config: AppConfig;
  staticDir?: string;
}): Hono {
  const app = new Hono();
  const { board, config, staticDir } = opts;

  app.use("*", async (c, next) => {
    // In node-server `host` is always available on c.req.header. With Hono's
    // in-process app.request() (used by tests) it is undefined, so fall back
    // to the URL the request was constructed with.
    const host = c.req.header("host") ?? new URL(c.req.url).host;
    if (!hostAllowed(host, config.port)) {
      return c.json({ error: "Forbidden" }, 403);
    }
    await next();
  });

  app.get("/api/health", (c) =>
    c.json({
      ok: true,
      configured: {
        weread: Boolean(config.wereadKey),
        flomo: Boolean(config.flomoToken),
        dida: true,
      },
    }),
  );

  app.get("/api/today", async (c) => {
    try {
      return c.json(
        await board.today({
          date: c.req.query("date") || undefined,
          refresh: c.req.query("refresh") === "1",
        }),
      );
    } catch (error) {
      if (error instanceof BadInputError) return c.json({ error: error.message }, 400);
      return c.json({ error: "服务器内部错误" }, 500);
    }
  });

  app.get("/api/review", async (c) => {
    try {
      return c.json(
        await board.review({
          date: c.req.query("date") || undefined,
          refresh: c.req.query("refresh") === "1",
        }),
      );
    } catch (error) {
      if (error instanceof BadInputError) return c.json({ error: error.message }, 400);
      return c.json({ error: "服务器内部错误" }, 500);
    }
  });

  app.get("/api/weekly", async (c) => {
    try {
      return c.json(
        await board.weekly({
          weekStart: c.req.query("weekStart") || undefined,
          refresh: c.req.query("refresh") === "1",
        }),
      );
    } catch (error) {
      if (error instanceof BadInputError) return c.json({ error: error.message }, 400);
      return c.json({ error: "服务器内部错误" }, 500);
    }
  });

  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  if (staticDir) {
    app.use("/assets/*", serveStatic({ root: staticDir }));
    app.get("*", serveStatic({ path: path.join(staticDir, "index.html") }));
  }

  return app;
}
