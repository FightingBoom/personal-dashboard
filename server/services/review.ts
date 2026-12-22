import type { Memo, ReviewSnapshot } from "../../shared/types";
import type { ReviewSnapshotStore } from "../snapshots";

export interface ReviewDeps {
  date: string;
  store: ReviewSnapshotStore;
  fetchMemos: () => Promise<Memo[]>;
  now?: () => Date;
}

const inFlight = new WeakMap<ReviewSnapshotStore, Map<string, Promise<ReviewSnapshot>>>();

/**
 * Return the day's review snapshot if it exists; otherwise fetch it once and
 * atomically persist it. Callers never reach the live get_daily_review source
 * after the first successful capture of a date.
 */
export async function loadOrCaptureReview(deps: ReviewDeps): Promise<ReviewSnapshot> {
  const existing = await deps.store.read(deps.date);
  if (existing) return existing;

  let pendingForStore = inFlight.get(deps.store);
  if (!pendingForStore) {
    pendingForStore = new Map<string, Promise<ReviewSnapshot>>();
    inFlight.set(deps.store, pendingForStore);
  }
  const running = pendingForStore.get(deps.date);
  if (running) return running;

  const capture = (async () => {
    // Re-check after acquiring the in-flight slot: another request or process
    // may have persisted the first capture in the meantime.
    const again = await deps.store.read(deps.date);
    if (again) return again;

    const memos = await deps.fetchMemos();
    const snapshot: ReviewSnapshot = {
      date: deps.date,
      fetchedAt: (deps.now ?? (() => new Date()))().toISOString(),
      memos,
    };
    await deps.store.write(snapshot);
    return snapshot;
  })();

  pendingForStore.set(deps.date, capture);
  try {
    return await capture;
  } finally {
    if (pendingForStore.get(deps.date) === capture) pendingForStore.delete(deps.date);
  }
}
