// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../web/src/App";
import { makeReviewData, makeTodayData, makeWeeklyData } from "./fixtures";

const fetchMock = vi.hoisted(() => {
  const fn = vi.fn();
  // createApiClient() captures fetch at module evaluation time, so the mock
  // must already be installed before the App import runs.
  globalThis.fetch = fn as unknown as typeof fetch;
  return fn;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function routeOk(input: RequestInfo | URL): Response {
  const url = String(input);
  if (url.startsWith("/api/today")) return jsonResponse(makeTodayData());
  if (url.startsWith("/api/review")) return jsonResponse(makeReviewData());
  if (url.startsWith("/api/weekly")) return jsonResponse(makeWeeklyData());
  throw new Error(`unexpected fetch: ${url}`);
}

beforeEach(() => {
  fetchMock.mockReset();
  window.history.replaceState(null, "", "/#today");
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(cleanup);

describe("App shell", () => {
  it("switches tabs, keeps the hash in sync, and loads the new view", async () => {
    fetchMock.mockImplementation(async (input) => routeOk(input));
    render(<App />);
    await screen.findByRole("heading", { name: "今天。" });

    fireEvent.click(screen.getByRole("tab", { name: "回顾" }));
    await screen.findByRole("heading", { name: "今天完成" });
    expect(window.location.hash).toBe("#review");
    expect(screen.getByRole("tab", { name: "回顾" }).getAttribute("aria-selected")).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: "周报" }));
    await screen.findByRole("heading", { name: "这一周，读了多久" });
    expect(window.location.hash).toBe("#weekly");
  });

  it("does not lose the current view when the skip link is used", async () => {
    window.history.replaceState(null, "", "/#weekly");
    fetchMock.mockImplementation(async (input) => routeOk(input));
    render(<App />);
    await screen.findByRole("heading", { name: "这一周，读了多久" });

    fireEvent.click(screen.getByRole("link", { name: "跳到内容" }));

    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("main")));
    expect(window.location.hash).toBe("#weekly");
    expect(document.getElementById("view-weekly")).toBeTruthy();
    expect(document.getElementById("view-today")).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/today"))).toBe(false);
  });

  it("keeps existing data and shows an inline error when a refresh fails", async () => {
    let calls = 0;
    fetchMock.mockImplementation(async (input) => {
      calls += 1;
      if (calls === 1) return routeOk(input);
      return jsonResponse({ error: "上游暂时不可用" }, 502);
    });

    render(<App />);
    await screen.findByRole("heading", { name: "今天要做" });
    expect(calls).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "刷新看板" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("刷新失败：上游暂时不可用");
    expect(screen.getByRole("heading", { name: "今天要做" })).toBeTruthy();
    expect(calls).toBe(2);
  });
});
