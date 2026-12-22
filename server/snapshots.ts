import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { ReviewSnapshot } from "../shared/types";

export interface ReviewSnapshotStore {
  read(date: string): Promise<ReviewSnapshot | null>;
  write(snapshot: ReviewSnapshot): Promise<void>;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(date: string): void {
  if (!DATE_ONLY.test(date)) throw new Error(`Invalid snapshot date: ${date}`);
}

function isSnapshot(value: unknown, date: string): value is ReviewSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.date === date &&
    typeof v.fetchedAt === "string" &&
    Array.isArray(v.memos)
  );
}

export function createReviewSnapshotStore(dataDir: string): ReviewSnapshotStore {
  function fileFor(date: string): string {
    return path.join(dataDir, "snapshots", date, "review.json");
  }

  return {
    async read(date: string): Promise<ReviewSnapshot | null> {
      if (!DATE_ONLY.test(date)) return null;
      try {
        const text = await fs.readFile(fileFor(date), "utf8");
        const parsed: unknown = JSON.parse(text);
        return isSnapshot(parsed, date) ? parsed : null;
      } catch {
        return null;
      }
    },

    async write(snapshot: ReviewSnapshot): Promise<void> {
      assertDate(snapshot.date);
      const file = fileFor(snapshot.date);
      const dir = path.dirname(file);
      await fs.mkdir(dir, { recursive: true });
      const tmp = path.join(
        dir,
        `.review.json.${process.pid}.${randomBytes(6).toString("hex")}.tmp`,
      );
      try {
        await fs.writeFile(tmp, JSON.stringify(snapshot, null, 2), { mode: 0o600 });
        await fs.rename(tmp, file);
        await fs.chmod(file, 0o600).catch(() => undefined);
      } catch (error) {
        await fs.rm(tmp, { force: true }).catch(() => undefined);
        throw error;
      }
    },
  };
}
