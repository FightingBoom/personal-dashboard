import type {
  CompletedTasks,
  Priority,
  ProjectCount,
  Task,
  TodayTasks,
  WeeklyTasks,
} from "../../shared/types";
import { localDateOf, weekDates } from "./time";

function priorityRank(p: Priority): number {
  if (p === 5) return 0;
  if (p === 3) return 1;
  if (p === 1) return 2;
  return 3;
}

function byPriority(a: Task, b: Task): number {
  return priorityRank(a.priority) - priorityRank(b.priority);
}

export function classifyTodayTasks(tasks: Task[], date: string, timeZone: string): TodayTasks {
  const today: Task[] = [];
  const overdue: Task[] = [];
  let completedCount = 0;

  for (const task of tasks) {
    if (task.status === 2) {
      if (task.completedAt && localDateOf(task.completedAt, timeZone) === date) completedCount += 1;
      continue;
    }
    if (task.status !== 0 || !task.dueAt) continue;
    const dueDate = localDateOf(task.dueAt, timeZone);
    if (dueDate === date) today.push(task);
    else if (dueDate < date) overdue.push(task);
  }

  today.sort(byPriority);
  overdue.sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? "") || byPriority(a, b));

  return { today, overdue, completedCount };
}

export function completedTasksOn(tasks: Task[], date: string, timeZone: string): CompletedTasks {
  const list = tasks
    .filter(
      (task) =>
        task.status === 2 &&
        task.completedAt !== null &&
        localDateOf(task.completedAt, timeZone) === date,
    )
    .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
  return { count: list.length, tasks: list };
}

function projectKey(task: Task): string {
  return task.project?.id ?? "__none__";
}

export function weeklyTaskSummary(
  completed: Task[],
  weekStart: string,
  timeZone: string,
  previousCount: number | null,
): WeeklyTasks {
  const dates = weekDates(weekStart);
  const byDay = dates.map(() => 0);
  const projectMap = new Map<string, ProjectCount>();
  const tasks = completed
    .filter(
      (task) =>
        task.status === 2 &&
        task.completedAt !== null &&
        dates.includes(localDateOf(task.completedAt, timeZone)),
    )
    .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));

  for (const task of tasks) {
    const date = localDateOf(task.completedAt as string, timeZone);
    const dayIndex = dates.indexOf(date);
    if (dayIndex >= 0) byDay[dayIndex] += 1;

    const key = projectKey(task);
    const existing = projectMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      projectMap.set(key, {
        id: task.project?.id ?? null,
        name: task.project?.name ?? "未分类",
        color: task.project?.color ?? "#888888",
        count: 1,
      });
    }
  }

  const byProject = Array.from(projectMap.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );

  return { count: tasks.length, byDay, byProject, previousCount, tasks };
}
