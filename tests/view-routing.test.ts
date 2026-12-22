import { describe, expect, it } from "vitest";
import { viewFromHash } from "../web/src/lib/views";

describe("viewFromHash", () => {
  it("maps known hashes and falls back to today", () => {
    expect(viewFromHash("")).toBe("today");
    expect(viewFromHash("#today")).toBe("today");
    expect(viewFromHash("#review")).toBe("review");
    expect(viewFromHash("#weekly")).toBe("weekly");
    expect(viewFromHash("#nope")).toBe("today");
  });
});
