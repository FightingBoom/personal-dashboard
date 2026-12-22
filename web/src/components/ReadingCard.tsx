import { formatDuration } from "../../../shared/format";
import type { ReadingSummary } from "../../../shared/types";
import {
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  compactDuration,
  pctText,
} from "../lib/presentation";

function Total({ seconds }: { seconds: number }) {
  const { hours, minutes } = compactDuration(seconds);
  return (
    <>
      {hours > 0 && (
        <>
          <span className="num">{hours}</span>
          <span className="unit">小时</span>
        </>
      )}
      {(hours === 0 || minutes > 0) && (
        <>
          <span className="num">{minutes}</span>
          <span className="unit">分钟</span>
        </>
      )}
    </>
  );
}

export function ReadingCard({
  reading,
  date,
}: {
  reading: ReadingSummary;
  date: string;
}) {
  const isZero = reading.totalSeconds === 0;
  const maxSeconds = Math.max(1, ...reading.daily.map((day) => day.seconds));
  const peakIndex = reading.daily.findIndex((day) => day.seconds === maxSeconds);
  const todayIndex = reading.daily.findIndex((day) => day.date === date);
  const topBook = reading.topBooks[0];
  const compareDirection = (reading.compare ?? 0) >= 0 ? "up" : "down";

  return (
    <>
      <div className="card-head">
        <div>
          <p className="kicker">微信读书</p>
          <h2 id="reading-heading">{isZero ? "本周还没开始读" : "这周读了"}</h2>
        </div>
        <span className="badge badge-green">本周</span>
      </div>

      {isZero ? (
        <div className="reading-zero-block">
          <div className="reading-zero-mark" aria-hidden="true">书</div>
          <p className="reading-zero-copy">
            还没翻开书。
            <br />
            今天读一点，就算开张。
          </p>
        </div>
      ) : (
        <>
          <p className="reading-total" aria-label={`本周读了 ${formatDuration(reading.totalSeconds)}`}>
            <Total seconds={reading.totalSeconds} />
          </p>
          <p className="reading-sub">
            读过 <strong>{reading.readDays} 天</strong>
            <span className="dotsep">·</span>今天{" "}
            <strong>{reading.todaySeconds > 0 ? formatDuration(reading.todaySeconds) : "还没读"}</strong>
          </p>

          <div
            className="week-chart"
            role="img"
            aria-label={`本周每天阅读分钟数：${reading.daily
              .map((day, i) => `${WEEKDAY_LONG[i]} ${Math.round(day.seconds / 60)}`)
              .join("，")}`}
          >
            {reading.daily.map((day, i) => {
              const minutes = Math.round(day.seconds / 60);
              const height = day.seconds === 0 ? undefined : `${Math.round((day.seconds / maxSeconds) * 100)}%`;
              const isZeroBar = day.seconds === 0;
              const barClass = `chart-bar${isZeroBar ? " is-zero" : ""}${
                !isZeroBar && i === peakIndex ? " is-peak" : ""
              }`;
              return (
                <div
                  key={day.date}
                  className={`chart-col${i === todayIndex ? " is-today" : ""}`}
                  title={`${WEEKDAY_LONG[i]} · ${isZeroBar ? "没有阅读" : `${minutes} 分钟`}`}
                >
                  <span className={barClass} style={height ? { height } : undefined} />
                  <span className="chart-day">{WEEKDAY_SHORT[i]}</span>
                </div>
              );
            })}
          </div>

          <div className="chart-foot">
            {reading.compare !== null && (
              <span className="wecompare">
                微信读书 · 日均较上期{" "}
                <span className={`trend ${compareDirection}`}>{pctText(reading.compare)}</span>
              </span>
            )}
            {topBook && (
              <span className="top-book">
                读得最多 <b>《{topBook.title}》</b>
              </span>
            )}
          </div>
        </>
      )}
    </>
  );
}
