import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createReviewSnapshotStore } from "../server/snapshots";
import type { Memo, ReviewSnapshot } from "../shared/types";

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "pd-snap-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

const memo: Memo = {
  id: "m1",
  contentHtml: "<p>hello</p>",
  tags: ["t"],
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  url: null,
  wordCount: 1,
};

const snapshot: ReviewSnapshot = {
  date: "2026-12-20",
  fetchedAt: "2026-12-20T01:00:00.000Z",
  memos: [memo],
};

describe("review snapshot store", () => {
  it("writes atomically, reads back, and uses 0600 permissions", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    await store.write(snapshot);
    expect(await store.read("2026-12-20")).toEqual(snapshot);

    const file = path.join(dir, "snapshots", "2026-12-20", "review.json");
    expect((await fs.stat(file)).mode & 0o777).toBe(0o600);
    expect(await fs.readdir(path.dirname(file))).toEqual(["review.json"]);
  });

  it("treats corrupt or malformed snapshots as missing", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    const snapshotDir = path.join(dir, "snapshots", "2026-12-20");
    await fs.mkdir(snapshotDir, { recursive: true });
    const file = path.join(snapshotDir, "review.json");

    await fs.writeFile(file, "{not json", "utf8");
    expect(await store.read("2026-12-20")).toBeNull();

    await fs.writeFile(file, JSON.stringify({ date: "2026-12-20", fetchedAt: "x" }), "utf8");
    expect(await store.read("2026-12-20")).toBeNull();
  });

  it("rejects path-like dates", async () => {
    const dir = await tempDir();
    const store = createReviewSnapshotStore(dir);
    expect(await store.read("../x")).toBeNull();
    await expect(store.write({ ...snapshot, date: "../x" })).rejects.toThrow("Invalid snapshot date");
  });
});
