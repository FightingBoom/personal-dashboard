import { describe, expect, it } from "vitest";
import { createDidaSource } from "../server/sources/dida";
import { SourceError } from "../server/sources/errors";

const projects = [{ id: "p1", name: "工作", color: "#123456" }];
const open = [
  {
    id: "t1",
    title: "整理周报",
    projectId: "p1",
    priority: 5,
    status: 0,
    dueDate: "2026-12-19T16:00:00.000+0000",
    completedTime: null,
    isAllDay: true,
  },
  {
    id: "t2",
    title: "没有清单",
    priority: 1,
    status: 0,
    dueDate: null,
    isAllDay: false,
  },
];
const completed = [
  {
    id: "c1",
    title: "完成的任务",
    projectId: "missing",
    priority: 3,
    status: 2,
    dueDate: "2026-12-20T04:00:00.000+0000",
    completedTime: "2026-12-20T02:00:00.000+0000",
    isAllDay: false,
  },
];

describe("dida source", () => {
  it("maps tasks and caches the project list", async () => {
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      if (args[0] === "project") return JSON.stringify(projects);
      if (args[1] === "filter") return JSON.stringify(open);
      return JSON.stringify(completed);
    };
    const source = createDidaSource({ bin: "dida", timeZone: "Asia/Shanghai", run });

    const tasks = await source.listOpen();
    expect(tasks[0]).toMatchObject({
      id: "t1",
      title: "整理周报",
      project: { id: "p1", name: "工作", color: "#123456" },
      priority: 5,
      status: 0,
      dueAt: "2026-12-19T16:00:00.000Z",
      isAllDay: true,
    });
    expect(tasks[1].project).toBeNull();

    const done = await source.listCompleted("2026-12-20", "2026-12-20");
    expect(done[0].completedAt).toBe("2026-12-20T02:00:00.000Z");
    expect(done[0].project).toBeNull();

    expect(calls.filter((args) => args[0] === "project")).toHaveLength(1);
    const completedCall = calls.find((args) => args[1] === "completed");
    expect(completedCall).toContain("2026-12-19T16:00:00+0000");
    expect(completedCall).toContain("2026-12-20T15:59:59+0000");
  });

  it("uses local-day boundaries for multi-day completion ranges", async () => {
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      return JSON.stringify(args[0] === "project" ? projects : []);
    };
    const source = createDidaSource({ bin: "dida", timeZone: "Asia/Shanghai", run });
    await source.listCompleted("2026-12-14", "2026-12-20");
    const call = calls.find((args) => args[1] === "completed");
    expect(call).toContain("2026-12-13T16:00:00+0000");
    expect(call).toContain("2026-12-20T15:59:59+0000");
  });

  it("turns runner failures and bad JSON into a SourceError", async () => {
    const failing = createDidaSource({
      bin: "dida",
      timeZone: "Asia/Shanghai",
      run: async () => {
        throw new Error("boom");
      },
    });
    await expect(failing.listOpen()).rejects.toBeInstanceOf(SourceError);
    await expect(failing.listOpen()).rejects.toThrow("滴答清单暂时无法获取");

    const bad = createDidaSource({
      bin: "dida",
      timeZone: "Asia/Shanghai",
      run: async () => "not json",
    });
    await expect(bad.listOpen()).rejects.toBeInstanceOf(SourceError);
  });
});
