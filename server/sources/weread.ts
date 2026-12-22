import { DateTime } from "luxon";
import type { WereadWeekDetail } from "../domain/reading";
import { SourceError } from "./errors";

export interface WereadClient {
  fetchWeek(weekStart: string): Promise<WereadWeekDetail>;
}

const DEFAULT_GATEWAY = "https://i.weread.qq.com/api/agent/gateway";
const SKILL_VERSION = "1.0.7";

export function createWereadClient(opts: {
  apiKey: string;
  timeZone: string;
  gatewayUrl?: string;
  fetchImpl?: typeof fetch;
}): WereadClient {
  const gateway = opts.gatewayUrl ?? DEFAULT_GATEWAY;
  const fetchImpl = opts.fetchImpl ?? fetch;

  return {
    async fetchWeek(weekStart: string): Promise<WereadWeekDetail> {
      const start = DateTime.fromISO(weekStart, { zone: opts.timeZone });
      if (!start.isValid) {
        throw new SourceError("weread", "微信读书暂时无法获取，请稍后再试。");
      }
      const baseTime = Math.floor(start.plus({ hours: 12 }).toSeconds());

      let response: Response;
      try {
        response = await fetchImpl(gateway, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${opts.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            api_name: "/readdata/detail",
            mode: "weekly",
            baseTime,
            skill_version: SKILL_VERSION,
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (error) {
        throw new SourceError("weread", "微信读书暂时无法获取，请稍后再试。", { cause: error });
      }

      if (!response.ok) {
        throw new SourceError("weread", "微信读书暂时无法获取，请稍后再试。");
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch (error) {
        throw new SourceError("weread", "微信读书暂时无法获取，请稍后再试。", { cause: error });
      }

      const record = payload as Record<string, unknown>;
      if (record && typeof record.errcode === "number" && record.errcode !== 0) {
        throw new SourceError("weread", "微信读书暂时无法获取，请稍后再试。");
      }

      return payload as WereadWeekDetail;
    },
  };
}
