/** Plain YYYY-MM-DD math (UTC, no host timezone involved). */
function utcDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(date: string, days: number): string {
  return new Date(utcDate(date).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export function weekStartOf(date: string): string {
  const day = utcDate(date).getUTCDay(); // Sunday = 0
  const delta = (day + 6) % 7;
  return addDays(date, -delta);
}
