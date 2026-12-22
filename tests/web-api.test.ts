import { describe, expect, it } from "vitest";
import { createApiClient } from "../web/src/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("web API client", () => {
  it("adds refresh and weekStart query params", async () => {
    const urls: string[] = [];
    const fakeFetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return jsonResponse({ date: "2026-12-20" });
    }) as typeof fetch;

    const client = createApiClient(fakeFetch);
    await client.today({ refresh: true });
    await client.review({ date: "2026-12-20" });
    await client.weekly({ weekStart: "2026-12-14", refresh: true });

    expect(urls).toEqual([
      "/api/today?refresh=1",
      "/api/review?date=2026-12-20",
      "/api/weekly?weekStart=2026-12-14&refresh=1",
    ]);
  });

  it("throws an Error carrying the API error message on non-2xx", async () => {
    const fakeFetch = (async () =>
      jsonResponse({ error: "date 必须是 YYYY-MM-DD" }, 400)) as typeof fetch;
    const client = createApiClient(fakeFetch);
    await expect(client.today({ date: "bad" })).rejects.toThrow("date 必须是 YYYY-MM-DD");
  });
});
