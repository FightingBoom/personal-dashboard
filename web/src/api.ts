import type { ReviewData, TodayData, WeeklyData } from "../../shared/types";

export interface ApiClient {
  today(opts?: { refresh?: boolean; date?: string }): Promise<TodayData>;
  review(opts?: { refresh?: boolean; date?: string }): Promise<ReviewData>;
  weekly(opts?: { weekStart?: string; refresh?: boolean }): Promise<WeeklyData>;
}

function query(path: string, params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") sp.set(key, value);
  }
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = "请求失败";
    try {
      const body = (await response.json()) as { error?: string };
      if (body && body.error) message = body.error;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function createApiClient(fetchImpl: typeof fetch = fetch): ApiClient {
  const request = (path: string, init?: RequestInit) => fetchImpl(path, init);

  return {
    async today(opts = {}) {
      const path = query("/api/today", {
        date: opts.date,
        refresh: opts.refresh ? "1" : undefined,
      });
      return readJson<TodayData>(await request(path));
    },
    async review(opts = {}) {
      const path = query("/api/review", {
        date: opts.date,
        refresh: opts.refresh ? "1" : undefined,
      });
      return readJson<ReviewData>(await request(path));
    },
    async weekly(opts = {}) {
      const path = query("/api/weekly", {
        weekStart: opts.weekStart,
        refresh: opts.refresh ? "1" : undefined,
      });
      return readJson<WeeklyData>(await request(path));
    },
  };
}
