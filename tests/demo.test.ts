import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { buildConfig } from "../server/config";
import { createDemoBoardService } from "../server/demo";

describe("demo mode", () => {
  it("serves synthetic data without touching data sources", async () => {
    const board = createDemoBoardService();
    const today = await board.today();
    expect(today.date).toBe("2026-12-20");
    expect(today.tasks.status).toBe("ok");
    expect(today.review.status).toBe("ok");
    const review = await board.review();
    expect(review.completedTasks.status).toBe("ok");
    const week = await board.weekly();
    expect(week.isCurrent).toBe(true);
    expect(week.isComplete).toBe(false);

    const prev = await board.weekly({ weekStart: "2026-12-07" });
    expect(prev.isComplete).toBe(true);
    await expect(board.weekly({ weekStart: "2026-11-30" })).rejects.toThrow("演示模式");

    const app = createApp({ board, config: buildConfig({}, {}) });
    const res = await app.request("http://localhost:4317/api/today");
    expect(res.status).toBe(200);
    expect((await res.json()).date).toBe("2026-12-20");
  });
});
