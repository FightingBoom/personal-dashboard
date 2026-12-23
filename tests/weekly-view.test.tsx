// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WeeklyView } from "../web/src/views/WeeklyView";
import { makeWeeklyData } from "./fixtures";

afterEach(cleanup);

function props(data = makeWeeklyData()) {
  return {
    data,
    loading: false,
    error: null,
    onRetry: vi.fn(),
    onNavigate: vi.fn(),
    onWeekChange: vi.fn(),
  };
}

describe("WeeklyView", () => {
  it("renders the current, not-yet-complete week with correct comparison labels", () => {
    const { container } = render(<WeeklyView {...props()} />);
    expect(screen.getByRole("heading", { name: "这一周，读了多久" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "读得最多的三本" })).toBeTruthy();
    expect(container.textContent).toContain("198 分钟");
    expect(container.textContent).toContain("人类简史");
    expect(container.textContent).toContain("截至");
    expect(container.textContent).toContain("微信读书 · 日均较上期");
    expect(container.textContent).not.toContain("较上一完整周");
    expect(container.textContent).not.toContain("较上周");
  });

  it("renders a 7-column task-by-day chart and disables next week for the current week", () => {
    const { container } = render(<WeeklyView {...props()} />);
    expect(container.querySelectorAll(".task-bars .tb-col")).toHaveLength(7);
    expect(screen.getByRole("img", { name: /每天完成任务数/ })).toBeTruthy();
    expect(container.querySelector(".book-progress")).toBeNull();
    const next = screen.getByRole("button", { name: /下一周/ }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
  });

  it("asks for the previous week when clicking 上一周", () => {
    const p = props();
    render(<WeeklyView {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /上一周/ }));
    expect(p.onWeekChange).toHaveBeenCalledWith("2026-12-07");
  });

  it("labels an older week by how many weeks ago it is, not always 上一周", () => {
    const previous = makeWeeklyData({
      weekStart: "2026-12-07",
      weekEnd: "2026-12-13",
      isComplete: true,
      isCurrent: false,
    });
    const first = render(<WeeklyView {...props(previous)} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("上一周。");
    expect(screen.getByRole("heading", { name: "上一周，读了多久" })).toBeTruthy();
    first.unmount();

    const older = makeWeeklyData({
      weekStart: "2026-11-30",
      weekEnd: "2026-12-06",
      isComplete: true,
      isCurrent: false,
    });
    render(<WeeklyView {...props(older)} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("2 周前。");
    expect(screen.getByRole("heading", { name: "2 周前，读了多久" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "2 周前，记下的" })).toBeTruthy();
  });

  it("shows local comparisons only for a completed week", () => {
    const data = makeWeeklyData({ isComplete: true, isCurrent: false });
    if (data.tasks.status !== "ok") throw new Error("fixture expected ok");
    data.tasks.data.previousCount = 5;
    if (data.reading.status !== "ok") throw new Error("fixture expected ok");
    data.reading.data.previousTotalSeconds = 145 * 60;

    const { container } = render(<WeeklyView {...props(data)} />);
    expect(container.textContent).toContain("完整周");
    expect(container.textContent).toContain("较上一完整周");
    expect(container.textContent).toContain("总时长较上一完整周");
    expect(container.textContent).toContain("↑ 37%");
    expect(container.textContent).toContain("微信读书 · 日均较上期");
    const next = screen.getByRole("button", { name: /下一周/ }) as HTMLButtonElement;
    expect(next.disabled).toBe(false);
  });

  it("never divides by zero when the previous week has no reading data", () => {
    const data = makeWeeklyData({ isComplete: true, isCurrent: false });
    if (data.tasks.status !== "ok") throw new Error("fixture expected ok");
    data.tasks.data.previousCount = 0;
    if (data.reading.status !== "ok") throw new Error("fixture expected ok");
    data.reading.data.compare = null;
    data.reading.data.previousTotalSeconds = 0;
    const { container } = render(<WeeklyView {...props(data)} />);
    expect(container.textContent).not.toContain("NaN");
    expect(container.textContent).not.toContain("Infinity");
    expect(container.textContent).toContain("总时长较上一完整周 —");
  });
});
