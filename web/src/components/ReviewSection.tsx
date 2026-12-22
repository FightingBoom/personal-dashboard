import { useState, type ReactNode } from "react";
import type { Memo, Module, ReviewSnapshot } from "../../../shared/types";
import { fetchedHm, pad2 } from "../lib/presentation";
import { ModulePanel } from "./ModulePanel";

function dateOf(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function ReviewCard({ memo }: { memo: Memo }) {
  const href = safeUrl(memo.url);
  return (
    <article className="review-card">
      <div>
        <span className="quote-mark" aria-hidden="true">“</span>
        <p
          className="review-body"
          dangerouslySetInnerHTML={{ __html: memo.contentHtml }}
        />
      </div>
      <footer className="review-footer">
        <div className="review-tags">
          {memo.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
        <div className="review-source">
          <span>{dateOf(memo.createdAt)}</span>
          {href ? (
            <a className="review-link" href={href} target="_blank" rel="noopener noreferrer">
              原文 ↗
            </a>
          ) : (
            <span className="review-link" aria-disabled="true">原文 ↗</span>
          )}
        </div>
      </footer>
    </article>
  );
}

function ReviewCards({ snapshot }: { snapshot: ReviewSnapshot }) {
  const [expanded, setExpanded] = useState(false);
  const memos = snapshot.memos;
  const shown: Memo[] = expanded ? memos : memos.slice(0, 3);

  if (memos.length === 0) {
    return <p className="list-empty">这一组还没有内容。</p>;
  }

  return (
    <>
      <div className="review-grid" data-review-grid>
        {shown.map((memo) => (
          <ReviewCard key={memo.id} memo={memo} />
        ))}
      </div>
      {memos.length > 3 && (
        <button
          className="review-toggle"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="toggle-label">
            {expanded ? "收起" : `展开全部 ${memos.length} 条`}
          </span>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="m6 9 6 6 6-6"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
    </>
  );
}

export function ReviewSection({
  mod,
  onRetry,
  headingId,
  heading,
  kicker,
  metaLine,
}: {
  mod: Module<ReviewSnapshot>;
  onRetry: () => void;
  headingId: string;
  heading: ReactNode;
  kicker: string;
  metaLine: string;
}) {
  return (
    <section className="section-block" aria-labelledby={headingId} data-review-block>
      <div className="section-head">
        <div>
          <p className="kicker">{kicker}</p>
          <h2 id={headingId}>{heading}</h2>
        </div>
        {mod.status === "ok" && (
          <p className="section-meta">
            {metaLine}
            <br />
            <b>共 {mod.data.memos.length} 条</b> · {fetchedHm(mod.data.fetchedAt)} 存下快照
          </p>
        )}
      </div>
      <ModulePanel mod={mod} onRetry={onRetry}>
        {(snapshot) => <ReviewCards snapshot={snapshot} />}
      </ModulePanel>
    </section>
  );
}
