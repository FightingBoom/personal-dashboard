import { execFile } from "node:child_process";
import type { Priority, ProjectRef, Task, TaskStatus } from "../../shared/types";
import { dayBounds, toDidaTime } from "../domain/time";
import { SourceError } from "./errors";

export type DidaRunner = (args: string[]) => Promise<string>;

export interface DidaSource {
  listOpen(): Promise<Task[]>;
  /** Both ends are local YYYY-MM-DD dates, inclusive. */
  listCompleted(startDate: string, endDateInclusive: string): Promise<Task[]>;
}

interface RawDidaProject {
  id: string;
  name: string;
  color?: string;
}

interface RawDidaTask {
  id: string;
  title?: string;
  projectId?: string;
  priority?: number;
  status?: number;
  dueDate?: string | null;
  completedTime?: string | null;
  isAllDay?: boolean;
}

function defaultRunner(bin: string): DidaRunner {
  return (args) =>
    new Promise((resolve, reject) => {
      execFile(
        bin,
        args,
        { timeout: 15_000, maxBuffer: 10 * 1024 * 1024, encoding: "utf8" },
        (error, stdout) => {
          if (error) {
            reject(
              new SourceError("dida", "滴答清单暂时无法获取，请稍后再试。", {
                cause: error,
              }),
            );
            return;
          }
          resolve(stdout);
        },
      );
    });
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new SourceError("dida", "滴答清单暂时无法获取，请稍后再试。", {
      cause: error,
    });
  }
}

function normalizeDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function normalizePriority(value: number | undefined): Priority {
  if (value === 5 || value === 3 || value === 1) return value;
  return 0;
}

function normalizeStatus(value: number | undefined): TaskStatus {
  if (value === 2) return 2;
  if (value === -1) return -1;
  return 0;
}

function normalizeTask(raw: RawDidaTask, projects: Map<string, ProjectRef>): Task {
  return {
    id: raw.id,
    title: raw.title ?? "",
    project: raw.projectId ? projects.get(raw.projectId) ?? null : null,
    priority: normalizePriority(raw.priority),
    status: normalizeStatus(raw.status),
    dueAt: normalizeDate(raw.dueDate),
    completedAt: normalizeDate(raw.completedTime),
    isAllDay: Boolean(raw.isAllDay),
  };
}

export function createDidaSource(opts: {
  bin: string;
  timeZone: string;
  run?: DidaRunner;
}): DidaSource {
  const rawRun = opts.run ?? defaultRunner(opts.bin);
  const run: DidaRunner = (args) =>
    rawRun(args).catch((error: unknown) => {
      if (error instanceof SourceError) throw error;
      throw new SourceError("dida", "滴答清单暂时无法获取，请稍后再试。", { cause: error });
    });
  let projectCache: Promise<Map<string, ProjectRef>> | null = null;

  async function loadProjects(): Promise<Map<string, ProjectRef>> {
    const raw = parseJson(await run(["project", "list", "--json"]));
    if (!Array.isArray(raw)) {
      throw new SourceError("dida", "滴答清单暂时无法获取，请稍后再试。");
    }
    const map = new Map<string, ProjectRef>();
    for (const item of raw as RawDidaProject[]) {
      if (item && typeof item.id === "string") {
        map.set(item.id, {
          id: item.id,
          name: item.name ?? "未分类",
          color: item.color ?? "#999999",
        });
      }
    }
    return map;
  }

  function projects(): Promise<Map<string, ProjectRef>> {
    if (!projectCache) {
      projectCache = loadProjects().catch((error) => {
        projectCache = null;
        throw error;
      });
    }
    return projectCache;
  }

  async function listTasks(args: string[]): Promise<Task[]> {
    const [projectMap, rawText] = await Promise.all([projects(), run(args)]);
    const raw = parseJson(rawText);
    if (!Array.isArray(raw)) {
      throw new SourceError("dida", "滴答清单暂时无法获取，请稍后再试。");
    }
    return (raw as RawDidaTask[])
      .filter((item) => item && typeof item.id === "string")
      .map((item) => normalizeTask(item, projectMap));
  }

  return {
    async listOpen(): Promise<Task[]> {
      return listTasks(["task", "filter", "--status", "0", "--json"]);
    },

    async listCompleted(startDate: string, endDateInclusive: string): Promise<Task[]> {
      const start = dayBounds(startDate, opts.timeZone).start;
      const endExclusive = dayBounds(endDateInclusive, opts.timeZone).endExclusive;
      const end = new Date(Date.parse(endExclusive) - 1).toISOString();
      return listTasks([
        "task",
        "completed",
        "--start-date",
        toDidaTime(start),
        "--end-date",
        toDidaTime(end),
        "--json",
      ]);
    },
  };
}
