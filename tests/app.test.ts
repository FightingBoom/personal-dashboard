import { describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { buildConfig } from "../server/config";
import { BadInputError, type BoardService } from "../server/services/board";

function makeApp() {
  const board = {
    today: vi.fn(async () => ({ date: "2026-12-20", from: "today" })),
    review: vi.fn(async () => ({ date: "2026-12-20", from: "review" })),
    weekly: vi.fn(async () => ({ weekStart: "2026-12-14", from: "weekly" })),
  };
  const config = buildConfig({}, { WEREAD_API_KEY: "key", flomo_mcp_token: "token" });
  const app = createApp({ board: board as unknown as BoardService, config });
  return { app, board, config };
}

describe("HTTP API", () => {
  it("serves health with presence-only booleans", async () => {
    const { app } = makeApp();
    const res = await app.request("http://localhost:4317/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      configured: { weread: true, flomo: true, dida: true },
    });
  });

  it("forwards date and refresh query params for today and review", async () => {
    const { app, board } = makeApp();

    const today = await app.request("http://localhost:4317/api/today?date=2026-12-20&refresh=1");
    expect(today.status).toBe(200);
    expect(await today.json()).toEqual({ date: "2026-12-20", from: "today" });
    expect(board.today).toHaveBeenCalledWith({ date: "2026-12-20", refresh: true });

    const review = await app.request("http://localhost:4317/api/review");
    expect(review.status).toBe(200);
    expect(board.review).toHaveBeenCalledWith({ date: undefined, refresh: false });

    const weekly = await app.request("http://localhost:4317/api/weekly?weekStart=2026-12-14");
    expect(weekly.status).toBe(200);
    expect(board.weekly).toHaveBeenCalledWith({ weekStart: "2026-12-14", refresh: false });
  });

  it("returns 400 for invalid date / non-Monday week input from the board", async () => {
    const { app, board } = makeApp();
    board.today.mockRejectedValueOnce(new BadInputError("date 必须是 YYYY-MM-DD"));
    const res = await app.request("http://localhost:4317/api/today?date=bad");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "date 必须是 YYYY-MM-DD" });

    board.weekly.mockRejectedValueOnce(new BadInputError("weekStart 必须是某个周一（YYYY-MM-DD）"));
    const weekly = await app.request("http://localhost:4317/api/weekly?weekStart=2026-12-15");
    expect(weekly.status).toBe(400);
  });

  it("rejects non-loopback and wrong-port Host headers", async () => {
    const { app } = makeApp();
    const evil = await app.request("http://evil.example/api/health");
    expect(evil.status).toBe(403);
    const wrongPort = await app.request("http://localhost:9999/api/health");
    expect(wrongPort.status).toBe(403);
    const ok = await app.request("http://127.0.0.1:4317/api/health");
    expect(ok.status).toBe(200);
  });

  it("returns a JSON 404 for unknown API paths", async () => {
    const { app } = makeApp();
    const res = await app.request("http://localhost:4317/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
