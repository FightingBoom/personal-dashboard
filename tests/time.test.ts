import { describe, expect, it } from "vitest";
import {
  addDays,
  dayBounds,
  isDateOnly,
  localDateOf,
  toDidaTime,
  weekDates,
  weekStartOf,
} from "../server/domain/time";

describe("time (Asia/Shanghai)", () => {
  it("maps UTC instants across the Shanghai date boundary", () => {
    expect(localDateOf("2026-12-19T16:00:00.000Z", "Asia/Shanghai")).toBe("2026-12-20");
    expect(localDateOf("2026-12-20T15:59:59.999Z", "Asia/Shanghai")).toBe("2026-12-20");
    expect(localDateOf("2026-12-20T16:00:00.000Z", "Asia/Shanghai")).toBe("2026-12-21");
  });

  it("returns the local day boundaries in UTC", () => {
    expect(dayBounds("2026-12-20", "Asia/Shanghai")).toEqual({
      start: "2026-12-19T16:00:00.000Z",
      endExclusive: "2026-12-20T16:00:00.000Z",
    });
  });

  it("finds the Monday-start week and does plain date arithmetic", () => {
    expect(weekStartOf("2026-12-20")).toBe("2026-12-14");
    expect(weekStartOf("2026-12-14")).toBe("2026-12-14");
    expect(weekDates("2026-12-14")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isDateOnly("2026-12-20")).toBe(true);
    expect(isDateOnly("12/20")).toBe(false);
  });

  it("formats dida timestamps with a +0000 offset", () => {
    expect(toDidaTime("2026-12-19T16:00:00.000Z")).toBe("2026-12-19T16:00:00+0000");
  });
});
