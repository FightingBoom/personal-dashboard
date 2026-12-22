import { describe, expect, it } from "vitest";
import { createFlomoSource, type FlomoToolCaller } from "../server/sources/flomo";
import { SourceError } from "../server/sources/errors";

function toolResult(payload: unknown): unknown {
  return { content: [{ type: "text", text: JSON.stringify(payload) }] };
}

function makeCaller(handler: (name: string, args: Record<string, unknown>) => unknown) {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const caller: FlomoToolCaller = {
    async callTool(name, args = {}) {
      calls.push({ name, args });
      return handler(name, args);
    },
    async close() {},
  };
  return { caller, calls };
}

describe("flomo source", () => {
  it("hydrates truncated daily-review memos before returning them", async () => {
    const { caller, calls } = makeCaller((name) => {
      if (name === "get_daily_review") {
        return toolResult({
          memos: [
            { id: "a", content: "**粗**", created_at: "2026-12-20T01:00:00+08:00", tags: ["x"], word_count: 2 },
            { id: "b", content: "truncated…", created_at: "2026-12-19T01:00:00+08:00", content_truncated: true },
          ],
        });
      }
      if (name === "memo_batch_get") {
        return toolResult({
          memos: [
            { id: "b", content: "补齐的 **全文**", created_at: "2026-12-19T01:00:00+08:00", tags: ["y"], word_count: 20 },
          ],
        });
      }
      throw new Error("unexpected tool");
    });

    const source = createFlomoSource(caller);
    const memos = await source.getDailyReview();

    expect(calls.map((c) => c.name)).toEqual(["get_daily_review", "memo_batch_get"]);
    expect(calls[1].args).toEqual({ ids: ["b"] });
    expect(memos).toHaveLength(2);
    expect(memos[0].contentHtml).toContain("<strong>粗</strong>");
    expect(memos[1].contentHtml).toContain("补齐的 <strong>全文</strong>");
    expect(memos[1].tags).toEqual(["y"]);
    expect(memos[1].wordCount).toBe(20);
  });

  it("queries memos by plain date and sorts newest first", async () => {
    const { caller, calls } = makeCaller((name) => {
      if (name === "memo_search") {
        return toolResult({
          memos: [
            { id: "old", content: "旧", created_at: "2026-12-14T09:00:00+08:00" },
            { id: "new", content: "新", created_at: "2026-12-20T09:00:00+08:00" },
          ],
        });
      }
      throw new Error("unexpected tool");
    });

    const memos = await createFlomoSource(caller).getMemosBetween("2026-12-14", "2026-12-20");
    expect(calls[0]).toEqual({
      name: "memo_search",
      args: { start_date: "2026-12-14", end_date: "2026-12-20", limit: 50 },
    });
    expect(memos.map((m) => m.id)).toEqual(["new", "old"]);
  });

  it("turns caller failures into a safe SourceError", async () => {
    const { caller } = makeCaller(() => {
      throw new Error("MCP down");
    });
    await expect(createFlomoSource(caller).getDailyReview()).rejects.toBeInstanceOf(SourceError);
  });

  it("rejects malformed payloads instead of locking in an empty review", async () => {
    const notJson = makeCaller(() => ({ content: [{ type: "text", text: "this is not json" }] })).caller;
    await expect(createFlomoSource(notJson).getDailyReview()).rejects.toBeInstanceOf(SourceError);

    const badShape = makeCaller(() => toolResult({ unexpected: true })).caller;
    await expect(createFlomoSource(badShape).getMemosBetween("2026-12-14", "2026-12-20"))
      .rejects.toBeInstanceOf(SourceError);
  });

  it("falls back to structuredContent when the text block is unusable", async () => {
    const caller = makeCaller(() => ({
      content: [{ type: "text", text: "not json" }],
      structuredContent: {
        memos: [{ id: "a", content: "valid", created_at: "2026-12-20T01:00:00+08:00" }],
      },
    })).caller;
    const memos = await createFlomoSource(caller).getDailyReview();
    expect(memos.map((m) => m.id)).toEqual(["a"]);
  });
});
