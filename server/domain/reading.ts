import type { BookReading, ReadingDay, ReadingSummary } from "../../shared/types";
import { localDateOf, weekDates } from "./time";

export interface WereadLongestItem {
  readTime: number;
  book?: { title: string; author: string; readerLink?: string; deepLink?: string };
  albumInfo?: { title: string; author?: string };
}

/** The small subset of /readdata/detail?mode=weekly that the dashboard uses. */
export interface WereadWeekDetail {
  totalReadTime: number;
  readDays: number;
  dayAverageReadTime: number;
  readTimes: Record<string, number>;
  readLongest: WereadLongestItem[];
  shareInfo?: { notesCount?: number };
  compare?: number;
}

function toBookReading(item: WereadLongestItem): BookReading | null {
  if (item.book) {
    return {
      title: item.book.title,
      author: item.book.author,
      seconds: item.readTime,
      readerLink: item.book.readerLink ?? item.book.deepLink ?? null,
    };
  }
  if (item.albumInfo) {
    return {
      title: item.albumInfo.title,
      author: item.albumInfo.author ?? "",
      seconds: item.readTime,
      readerLink: null,
    };
  }
  return null;
}

export function buildReadingSummary(
  raw: WereadWeekDetail,
  opts: { weekStart: string; today: string; timeZone: string },
): ReadingSummary {
  const dates = weekDates(opts.weekStart);
  const byDate = new Map<string, number>(dates.map((date) => [date, 0]));

  for (const [epochKey, seconds] of Object.entries(raw.readTimes ?? {})) {
    const epoch = Number(epochKey);
    if (!Number.isFinite(epoch)) continue;
    const date = localDateOf(new Date(epoch * 1000).toISOString(), opts.timeZone);
    if (byDate.has(date)) byDate.set(date, seconds);
  }

  const daily: ReadingDay[] = dates.map((date) => ({ date, seconds: byDate.get(date) ?? 0 }));
  const topBooks = (raw.readLongest ?? [])
    .map(toBookReading)
    .filter((book): book is BookReading => book !== null)
    .slice(0, 3);

  return {
    weekStart: dates[0],
    weekEnd: dates[6],
    totalSeconds: raw.totalReadTime ?? 0,
    readDays: raw.readDays ?? 0,
    dayAverageSeconds: raw.dayAverageReadTime ?? 0,
    todaySeconds: byDate.get(opts.today) ?? 0,
    daily,
    compare: raw.compare ?? null,
    topBooks,
    notesCount: raw.shareInfo?.notesCount ?? 0,
    previousTotalSeconds: null,
  };
}
