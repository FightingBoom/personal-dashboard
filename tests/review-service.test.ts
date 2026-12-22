import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadOrCaptureReview } from "../server/services/review";
import { createReviewSnapshotStore } from "../server/snapshots";
import type { Memo, ReviewSnapshot } from "../shared/types";

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "pd-review-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

const memo: Memo = {
  id: "m1",
  contentHtml: "<p>hello</p>",
  tags: [],
  createdAt: "2026-12-20T01:00:00.000Z",
  updatedAt: "2026-12-20T01:00:00.000Z",
  url: null,
  wordCount: 1,
};

const oldSnapshot: ReviewSnapshot = {
  date: "2026-12-20",
  fetchedAt: "2026-12-20T00:00:00.000Z",
  memos: [memo],
};

describe("loadOrCaptureReview", () => {
  it("returns an existing snapshot without calling the fetcher", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    await store.write(oldSnapshot);
    const fetchMemos = vi.fn(async () => [memo]);

    const result = await loadOrCaptureReview({ date: "2026-12-20", store, fetchMemos });
    expect(result).toEqual(oldSnapshot);
    expect(fetchMemos).not.toHaveBeenCalled();
  });

  it("fetches once, writes the snapshot, and reuses it afterwards", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    const now = () => new Date("2026-12-20T02:00:00.000Z");
    const fetchMemos = vi.fn(async () => [memo]);

    const first = await loadOrCaptureReview({
      date: "2026-12-20",
      store,
      fetchMemos,
      now,
    });
    expect(first.fetchedAt).toBe("2026-12-20T02:00:00.000Z");
    expect(first.memos).toEqual([memo]);
    expect(fetchMemos).toHaveBeenCalledTimes(1);
    expect(await store.read("2026-12-20")).toEqual(first);

    await loadOrCaptureReview({ date: "2026-12-20", store, fetchMemos, now });
    expect(fetchMemos).toHaveBeenCalledTimes(1);
  });

  it("does not write a snapshot when fetching fails", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    const fetchMemos = vi.fn(async () => {
      throw new Error("flomo unavailable");
    });

    await expect(
      loadOrCaptureReview({ date: "2026-12-20", store, fetchMemos }),
    ).rejects.toThrow("flomo unavailable");
    expect(await store.read("2026-12-20")).toBeNull();
  });

  it("shares one in-flight capture across concurrent first loads", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchMemos = vi.fn(async () => {
      await gate;
      return [memo];
    });
    const now = () => new Date("2026-12-20T02:00:00.000Z");

    const first = loadOrCaptureReview({ date: "2026-12-20", store, fetchMemos, now });
    const second = loadOrCaptureReview({ date: "2026-12-20", store, fetchMemos, now });
    await vi.waitFor(() => expect(fetchMemos).toHaveBeenCalledTimes(1));
    release();

    const [a, b] = await Promise.all([first, second]);
    expect(a).toEqual(b);
    expect(fetchMemos).toHaveBeenCalledTimes(1);
    expect(await store.read("2026-12-20")).toEqual(a);
  });
});
