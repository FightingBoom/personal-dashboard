// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TodayView } from "../web/src/views/TodayView";
import { makeReading, makeTask, makeTodayData } from "./fixtures";

afterEach(cleanup);

function props(data = makeTodayData()) {
  return {
    data,
    loading: false,
    error: null,
    onRetry: vi.fn(),
    onNavigate: vi.fn(),
  };
}

describe("TodayView", () => {
  it("renders today's tasks, reading and review sections", () => {
    const { container } = render(<TodayView {...props()} />);
    expect(screen.getAllByRole("heading", { name: "今天要做" }).length).toBe(1);
    expect(screen.getByText("整理本周的读书摘录")).toBeTruthy();
    expect(screen.getByText("这周读了")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "每日回顾" })).toBeTruthy();
    expect(container.textContent).toContain("微信读书 · 日均较上期");
    expect(container.textContent).not.toContain("较上周");
    expect(screen.getByRole("heading", { name: "今天。" })).toBeTruthy();
    expect(screen.queryByText("早上好。")).toBeNull();
  });

  it("caps the overdue list at five and expands it on click", () => {
    const data = makeTodayData();
    if (data.tasks.status !== "ok") throw new Error("fixture expected ok");
    data.tasks = {
      ...data.tasks,
      data: {
        ...data.tasks.data,
        overdue: Array.from({ length: 7 }, (_, i) =>
          makeTask(`overdue-${i}`, {
            title: `逾期任务 ${i}`,
            dueAt: "2026-12-18T00:00:00.000Z",
          }),
        ),
      },
    };

    const { container } = render(<TodayView {...props(data)} />);
    expect(container.querySelectorAll(".task-item.is-overdue")).toHaveLength(5);
    expect(screen.queryByText("逾期任务 5")).toBeNull();
    const more = screen.getByRole("button", { name: "还有 2 件 · 展开" });
    fireEvent.click(more);
    expect(container.querySelectorAll(".task-item.is-overdue")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "收起" })).toBeTruthy();
  });

  it("isolates a tasks module error while reading and review still render", () => {
    const data = makeTodayData();
    data.tasks = {
      status: "error",
      message: "滴答清单暂时无法获取，请稍后再试。",
      retryable: true,
    };
    const p = props(data);
    const { container } = render(<TodayView {...p} />);
    expect(screen.getByText("暂时无法获取")).toBeTruthy();
    expect(screen.getByText("滴答清单暂时无法获取，请稍后再试。")).toBeTruthy();
    expect(screen.getByText("这周读了")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "每日回顾" })).toBeTruthy();
    expect(container.textContent).not.toContain("undefined");
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(p.onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows a dedicated zero-reading state instead of 0-day stats", () => {
    const data = makeTodayData();
    const reading = makeReading({
      totalSeconds: 0,
      readDays: 0,
      dayAverageSeconds: 0,
      todaySeconds: 0,
      compare: null,
      topBooks: [],
      daily: makeReading().daily.map((day) => ({ ...day, seconds: 0 })),
    });
    data.reading = { status: "ok", fetchedAt: "2026-12-20T00:05:00.000Z", data: reading };
    const { container } = render(<TodayView {...props(data)} />);
    expect(screen.getByRole("heading", { name: "本周还没开始读" })).toBeTruthy();
    expect(container.textContent).not.toContain("读过 0 天");
    expect(container.textContent).not.toContain("NaN");
  });

  it("shows an empty state when no task is due today", () => {
    const data = makeTodayData();
    if (data.tasks.status !== "ok") throw new Error("fixture expected ok");
    data.tasks = {
      ...data.tasks,
      data: { ...data.tasks.data, today: [], overdue: [] },
    };
    render(<TodayView {...props(data)} />);
    expect(screen.getByText("今天没有到期任务")).toBeTruthy();
  });

  it("shows 未分类 when a task has no project", () => {
    const data = makeTodayData();
    if (data.tasks.status !== "ok") throw new Error("fixture expected ok");
    data.tasks = {
      ...data.tasks,
      data: {
        ...data.tasks.data,
        today: [makeTask("no-project", { title: "无项目任务", project: null })],
        overdue: [],
      },
    };
    render(<TodayView {...props(data)} />);
    expect(screen.getByText("未分类")).toBeTruthy();
  });
});
