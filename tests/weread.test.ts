import { describe, expect, it } from "vitest";
import { createWereadClient } from "../server/sources/weread";
import { SourceError } from "../server/sources/errors";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("WeRead client", () => {
  it("posts the documented weekly request with a week-noon baseTime", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return jsonResponse({ totalReadTime: 60, readDays: 1, dayAverageReadTime: 10, readTimes: {}, readLongest: [] });
    }) as typeof fetch;

    const client = createWereadClient({ apiKey: "test-key", timeZone: "Asia/Shanghai", fetchImpl });
    const raw = await client.fetchWeek("2026-12-14");

    expect(raw.totalReadTime).toBe(60);
    expect(capturedUrl).toBe("https://i.weread.qq.com/api/agent/gateway");
    expect(capturedInit?.method).toBe("POST");
    expect(new Headers(capturedInit?.headers).get("Authorization")).toBe("Bearer test-key");
    expect(new Headers(capturedInit?.headers).get("Content-Type")).toBe("application/json");

    const body = JSON.parse(String(capturedInit?.body)) as Record<string, unknown>;
    expect(body.api_name).toBe("/readdata/detail");
    expect(body.mode).toBe("weekly");
    expect(body.skill_version).toBe("1.0.7");
    expect(body.baseTime).toBe(1797220800); // 2026-12-14 12:00 Asia/Shanghai in unix seconds
  });

  it("throws a safe SourceError for errcode, HTTP failures and rejected fetches", async () => {
    const errcodeClient = createWereadClient({
      apiKey: "k",
      timeZone: "Asia/Shanghai",
      fetchImpl: (async () => jsonResponse({ errcode: 1 })) as typeof fetch,
    });
    await expect(errcodeClient.fetchWeek("2026-12-14")).rejects.toBeInstanceOf(SourceError);

    const httpClient = createWereadClient({
      apiKey: "k",
      timeZone: "Asia/Shanghai",
      fetchImpl: (async () => jsonResponse({}, 500)) as typeof fetch,
    });
    await expect(httpClient.fetchWeek("2026-12-14")).rejects.toThrow("微信读书暂时无法获取");

    const rejectClient = createWereadClient({
      apiKey: "k",
      timeZone: "Asia/Shanghai",
      fetchImpl: (async () => {
        throw new Error("network down");
      }) as typeof fetch,
    });
    await expect(rejectClient.fetchWeek("2026-12-14")).rejects.toBeInstanceOf(SourceError);
  });
});
