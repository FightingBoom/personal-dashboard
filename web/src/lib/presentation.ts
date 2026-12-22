export const WEEKDAY_SHORT = ["一", "二", "三", "四", "五", "六", "日"];
export const WEEKDAY_LONG = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const WEEKDAY_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function chineseDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAY_CN[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday} · ${month}月${day}日`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function localHm(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function monthDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fetchedHm(iso: string): string {
  return localHm(iso);
}

export function pctText(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio === 0) return "持平";
  return `${ratio > 0 ? "↑" : "↓"} ${Math.round(Math.abs(ratio) * 100)}%`;
}

export function latestFetchedAt(items: Array<{ fetchedAt?: string }>): string | null {
  const times = items
    .map((item) => (item.fetchedAt ? Date.parse(item.fetchedAt) : Number.NaN))
    .filter((n) => Number.isFinite(n));
  if (times.length === 0) return null;
  return new Date(Math.max(...times)).toISOString();
}

export function compactDuration(seconds: number): { hours: number; minutes: number } {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}
