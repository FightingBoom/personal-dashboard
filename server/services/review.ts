import type { Memo, ReviewSnapshot } from "../../shared/types";
import type { ReviewSnapshotStore } from "../snapshots";

export interface ReviewDeps {
  date: string;
  store: ReviewSnapshotStore;
  fetchMemos: () => Promise<Memo[]>;
  now?: () => Date;
}

/**
 * Return the day's review snapshot if it exists; otherwise fetch it once and
 * atomically persist it. Callers never reach the live get_daily_review source
 * after the first successful capture of a date.
 */
export async function loadOrCaptureReview(deps: ReviewDeps): Promise<ReviewSnapshot> {
  const existing = await deps.store.read(deps.date);
  if (existing) return existing;

  const memos = await deps.fetchMemos();
  const snapshot: ReviewSnapshot = {
    date: deps.date,
    fetchedAt: (deps.now ?? (() => new Date()))().toISOString(),
    memos,
  };
  await deps.store.write(snapshot);
  return snapshot;
}
