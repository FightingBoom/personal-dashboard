export type Priority = 0 | 1 | 3 | 5;
export type TaskStatus = 0 | 2 | -1;

export interface ProjectRef {
  id: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  project: ProjectRef | null;
  priority: Priority;
  status: TaskStatus;
  /** ISO 8601 UTC. For all-day tasks this is local midnight, stored as the previous day's 16:00Z. */
  dueAt: string | null;
  completedAt: string | null;
  isAllDay: boolean;
}

export interface ReadingDay {
  date: string;
  seconds: number;
}

export interface BookReading {
  title: string;
  author: string;
  seconds: number;
  readerLink: string | null;
}

export interface ReadingSummary {
  weekStart: string;
  weekEnd: string;
  totalSeconds: number;
  readDays: number;
  dayAverageSeconds: number;
  todaySeconds: number;
  /** Seven entries, Monday through Sunday. */
  daily: ReadingDay[];
  /** WeRead's own "daily average vs previous period" value (e.g. 0.24 = +24%). Not a total-time comparison. */
  compare: number | null;
  topBooks: BookReading[];
  notesCount: number;
  /** Only filled for a completed week report; otherwise null. */
  previousTotalSeconds: number | null;
}

export interface Memo {
  id: string;
  contentHtml: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  url: string | null;
  wordCount: number | null;
}

export interface ReviewSnapshot {
  date: string;
  fetchedAt: string;
  memos: Memo[];
}

export type Module<T> =
  | { status: "ok"; data: T; fetchedAt: string }
  | { status: "error"; message: string; retryable: boolean };

export interface TodayTasks {
  today: Task[];
  overdue: Task[];
  completedCount: number;
}

export interface CompletedTasks {
  count: number;
  tasks: Task[];
}

export interface ProjectCount {
  id: string | null;
  name: string;
  color: string;
  count: number;
}

export interface WeeklyTasks {
  count: number;
  byDay: number[];
  byProject: ProjectCount[];
  previousCount: number | null;
  tasks: Task[];
}

export interface TodayData {
  date: string;
  tasks: Module<TodayTasks>;
  reading: Module<ReadingSummary>;
  review: Module<ReviewSnapshot>;
}

export interface ReviewData {
  date: string;
  completedTasks: Module<CompletedTasks>;
  readingToday: Module<ReadingSummary>;
  notesToday: Module<Memo[]>;
  review: Module<ReviewSnapshot>;
}

export interface WeeklyData {
  weekStart: string;
  weekEnd: string;
  /** The local "today" used for "截至" labels and isCurrent / isComplete. */
  todayDate: string;
  isComplete: boolean;
  isCurrent: boolean;
  tasks: Module<WeeklyTasks>;
  reading: Module<ReadingSummary>;
  notes: Module<{ count: number; memos: Memo[] }>;
}

export interface HealthData {
  ok: true;
  configured: { weread: boolean; flomo: boolean; dida: boolean };
}
