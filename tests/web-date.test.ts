import { describe, expect, it } from "vitest";
import { addDays, weekStartOf } from "../web/src/lib/date";

describe("web date math", () => {
  it("uses plain UTC date arithmetic, independent of the machine timezone", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekStartOf("2026-12-20")).toBe("2026-12-14");
    expect(weekStartOf("2026-12-14")).toBe("2026-12-14");
    expect(weekStartOf("2026-12-21")).toBe("2026-12-21");
  });
});
