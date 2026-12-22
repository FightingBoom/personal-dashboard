// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ReviewView } from "../web/src/views/ReviewView";
import { makeReading, makeReviewData } from "./fixtures";

afterEach(cleanup);

function props(data = makeReviewData()) {
  return {
    data,
    loading: false,
    error: null,
    onRetry: vi.fn(),
    onNavigate: vi.fn(),
  };
}

describe("ReviewView", () => {
  it("renders today's completed tasks, reading and flomo notes", () => {
    const { container } = render(<ReviewView {...props()} />);
    expect(screen.getByRole("heading", { name: "今天完成" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "今天读了" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "今天记了" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "早上翻到的那几段，再看一眼" })).toBeTruthy();
    expect(container.textContent).toContain("本周读得最多");
    expect(container.textContent).toContain("高");
    expect(container.textContent).toContain("本周 3 小时 18 分钟");
  });

  it("shows five of six completed tasks and expands the rest on click", () => {
    const { container } = render(<ReviewView {...props()} />);
    expect(container.querySelectorAll(".done-item")).toHaveLength(5);
    expect(screen.queryByText("读《人类简史》第三章")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "还有 1 件 · 展开" }));
    expect(container.querySelectorAll(".done-item")).toHaveLength(6);
    expect(screen.getByText("读《人类简史》第三章")).toBeTruthy();
  });

  it("shows the no-notes empty state", () => {
    const data = makeReviewData();
    data.notesToday = { status: "ok", fetchedAt: "2026-12-20T13:40:00.000Z", data: [] };
    render(<ReviewView {...props(data)} />);
    expect(screen.getByText("今天没有记 flomo")).toBeTruthy();
  });

  it("isolates a completedTasks error to that card", () => {
    const data = makeReviewData();
    data.completedTasks = {
      status: "error",
      message: "滴答清单暂时无法获取，请稍后再试。",
      retryable: true,
    };
    const { container } = render(<ReviewView {...props(data)} />);
    expect(screen.getByText("暂时无法获取")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "今天读了" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "今天记了" })).toBeTruthy();
    expect(container.textContent).not.toContain("undefined");
  });

  it("uses the shared zero-reading rule", () => {
    const data = makeReviewData();
    data.readingToday = {
      status: "ok",
      fetchedAt: "2026-12-20T13:40:00.000Z",
      data: makeReading({
        totalSeconds: 0,
        readDays: 0,
        dayAverageSeconds: 0,
        todaySeconds: 0,
        compare: null,
        topBooks: [],
        daily: makeReading().daily.map((day) => ({ ...day, seconds: 0 })),
      }),
    };
    const { container } = render(<ReviewView {...props(data)} />);
    expect(container.textContent).toContain("本周还没开始读");
    expect(container.textContent).not.toContain("已读 0 天");
    expect(container.textContent).not.toContain("NaN");
  });

  it("shows 今天还没读 without a 0-minute stat when the week has reading but today has none", () => {
    const data = makeReviewData();
    if (data.readingToday.status !== "ok") throw new Error("fixture expected ok");
    data.readingToday.data.todaySeconds = 0;
    const { container } = render(<ReviewView {...props(data)} />);
    expect(container.querySelector(".today-read-number")).toBeNull();
    expect(screen.getAllByText("今天还没读").length).toBeGreaterThan(0);
    expect(container.textContent).toContain("本周 3 小时 18 分钟 · 已读 6 天");
  });
});
