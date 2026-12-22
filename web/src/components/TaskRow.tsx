import { useState, type CSSProperties } from "react";
import type { Priority, Task } from "../../../shared/types";
import { localHm, monthDay } from "../lib/presentation";

export type TaskRowVariant = "today" | "overdue" | "done";

const PRIORITY_TEXT: Record<Priority, string> = { 0: "无", 1: "低", 3: "中", 5: "高" };
const PRIORITY_CLASS: Record<Priority, string> = {
  0: "priority-low",
  1: "priority-low",
  3: "priority-mid",
  5: "priority-high",
};

function ProjectTag({ task }: { task: Task }) {
  return (
    <span
      className="project"
      style={task.project ? ({ "--p-dot": task.project.color } as CSSProperties) : undefined}
    >
      {task.project?.name ?? "未分类"}
    </span>
  );
}

function PriorityTag({ priority }: { priority: Priority }) {
  return (
    <span className={`priority ${PRIORITY_CLASS[priority]}`}>
      {PRIORITY_TEXT[priority]}
    </span>
  );
}

function openTime(task: Task, variant: TaskRowVariant): string {
  if (!task.dueAt) return "";
  if (variant === "overdue") return monthDay(task.dueAt);
  return task.isAllDay ? "全天" : localHm(task.dueAt);
}

export function TaskRow({ task, variant }: { task: Task; variant: TaskRowVariant }) {
  if (variant === "done") {
    return (
      <li className="done-item">
        <span className="done-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="m5 12.5 4.2 4L19 6.8"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span>
          <span className="done-title">{task.title}</span>
          <span className="done-meta">
            <ProjectTag task={task} />
            <PriorityTag priority={task.priority} />
          </span>
        </span>
        <span className="done-time">{localHm(task.completedAt)}</span>
      </li>
    );
  }

  return (
    <li className={`task-item${variant === "overdue" ? " is-overdue" : ""}`}>
      <span className="task-check" aria-hidden="true" />
      <span className="task-body">
        <span className="task-title">{task.title}</span>
        <span className="task-meta">
          <ProjectTag task={task} />
          <PriorityTag priority={task.priority} />
        </span>
      </span>
      <span className="task-time">{openTime(task, variant)}</span>
    </li>
  );
}

const DEFAULT_CAP = 5;

export function CappedTaskList({
  tasks,
  variant,
  cap = DEFAULT_CAP,
}: {
  tasks: Task[];
  variant: TaskRowVariant;
  cap?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? tasks : tasks.slice(0, cap);
  const hidden = tasks.length - shown.length;

  return (
    <>
      <ul className={variant === "done" ? "done-list" : "task-list"}>
        {shown.map((task) => (
          <TaskRow key={task.id} task={task} variant={variant} />
        ))}
      </ul>
      {tasks.length > cap && (
        <button
          className="list-more"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "收起" : `还有 ${hidden} 件 · 展开`}
        </button>
      )}
    </>
  );
}
