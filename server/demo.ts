import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ReviewData, TodayData, WeeklyData } from "../shared/types";
import { BadInputError, type BoardService } from "./services/board";

const DEFAULT_FIXTURES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "demo",
);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A BoardService backed entirely by synthetic JSON; no credentials or network needed. */
export function createDemoBoardService(fixturesDir: string = DEFAULT_FIXTURES): BoardService {
  function read<T>(name: string): T {
    return JSON.parse(fs.readFileSync(path.join(fixturesDir, `${name}.json`), "utf8")) as T;
  }

  const todayData = read<TodayData>("today");
  const reviewData = read<ReviewData>("review");
  const weeklyCurrent = read<WeeklyData>("weekly");
  const weeklyPrevious = read<WeeklyData>("weekly-prev");

  return {
    async today() {
      return clone(todayData);
    },
    async review() {
      return clone(reviewData);
    },
    async weekly(opts = {}) {
      const weekStart = opts.weekStart ?? weeklyCurrent.weekStart;
      if (weekStart === weeklyCurrent.weekStart) return clone(weeklyCurrent);
      if (weekStart === weeklyPrevious.weekStart) return clone(weeklyPrevious);
      throw new BadInputError("演示模式只提供这两周的演示数据");
    },
  };
}
