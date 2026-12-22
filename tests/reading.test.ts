import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { formatDuration } from "../shared/format";
import { buildReadingSummary, type WereadWeekDetail } from "../server/domain/reading";

const TZ = "Asia/Shanghai";

function epoch(date: string): string {
  return String(Math.floor(DateTime.fromISO(date, { zone: TZ }).toSeconds()));
}

const raw: WereadWeekDetail = {
  totalReadTime: 198 * 60,
  readDays: 6,
  dayAverageReadTime: 28 * 60,
  readTimes: {
    [epoch("2026-12-14")]: 12 * 60,
    [epoch("2026-12-16")]: 28 * 60,
    [epoch("2026-12-17")]: 22 * 60,
    [epoch("2026-12-18")]: 40 * 60,
    [epoch("2026-12-19")]: 50 * 60,
    [epoch("2026-12-20")]: 46 * 60,
  },
  readLongest: [
    { readTime: 92 * 60, book: { title: "人类简史", author: "尤瓦尔", readerLink: "https://weread.example/one" } },
    { readTime: 54 * 60, book: { title: "瓦尔登湖", author: "梭罗", deepLink: "https://weread.example/two" } },
    { readTime: 41 * 60, albumInfo: { title: "播客专辑", author: "主播" } },
    { readTime: 10 * 60, book: { title: "第四本", author: "作者" } },
  ],
  shareInfo: { notesCount: 11 },
  compare: 0.24,
};

describe("buildReadingSummary", () => {
  it("fills seven local days, keeps WeRead's daily buckets, and picks three books", () => {
    const summary = buildReadingSummary(raw, {
      weekStart: "2026-12-14",
      today: "2026-12-20",
      timeZone: TZ,
    });

    expect(summary.weekStart).toBe("2026-12-14");
    expect(summary.weekEnd).toBe("2026-12-20");
    expect(summary.daily).toHaveLength(7);
    expect(summary.daily[0]).toEqual({ date: "2026-12-14", seconds: 720 });
    expect(summary.daily[1]).toEqual({ date: "2026-12-15", seconds: 0 });
    expect(summary.daily[6]).toEqual({ date: "2026-12-20", seconds: 2760 });
    expect(summary.todaySeconds).toBe(46 * 60);
    expect(summary.totalSeconds).toBe(198 * 60);
    expect(summary.readDays).toBe(6);
    expect(summary.dayAverageSeconds).toBe(1680);
    expect(summary.topBooks.map((b) => b.title)).toEqual(["人类简史", "瓦尔登湖", "播客专辑"]);
    expect(summary.topBooks[0].readerLink).toBe("https://weread.example/one");
    expect(summary.topBooks[1].readerLink).toBe("https://weread.example/two");
    expect(summary.topBooks[2].readerLink).toBeNull();
    expect(summary.notesCount).toBe(11);
    expect(summary.compare).toBe(0.24);
    expect(summary.previousTotalSeconds).toBeNull();
  });

  it("turns missing optional data into safe nulls and zeroes", () => {
    const minimal: WereadWeekDetail = {
      totalReadTime: 0,
      readDays: 0,
      dayAverageReadTime: 0,
      readTimes: {},
      readLongest: [],
    };
    const summary = buildReadingSummary(minimal, {
      weekStart: "2026-12-14",
      today: "2026-12-20",
      timeZone: TZ,
    });
    expect(summary.daily.every((d) => d.seconds === 0)).toBe(true);
    expect(summary.topBooks).toEqual([]);
    expect(summary.compare).toBeNull();
    expect(summary.notesCount).toBe(0);
    expect(summary.todaySeconds).toBe(0);
  });
});

describe("formatDuration", () => {
  it("formats seconds with Chinese units and no NaN", () => {
    expect(formatDuration(0)).toBe("0 分钟");
    expect(formatDuration(59)).toBe("0 分钟");
    expect(formatDuration(60)).toBe("1 分钟");
    expect(formatDuration(3540)).toBe("59 分钟");
    expect(formatDuration(3600)).toBe("1 小时");
    expect(formatDuration(8040)).toBe("2 小时 14 分钟");
  });
});
