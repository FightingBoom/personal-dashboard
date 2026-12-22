export function ViewSkeleton() {
  return (
    <div className="view" aria-busy="true">
      <span className="visually-hidden">正在读取看板…</span>
      <div className="skeleton skeleton-hero" />
      <div className="skeleton-grid">
        <div className="skeleton skeleton-block" />
        <div className="skeleton skeleton-block" />
      </div>
      <div className="skeleton skeleton-wide" />
    </div>
  );
}

export function ViewError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="view">
      <div className="page-error" role="alert">
        <p className="page-error-title">看板暂时打不开</p>
        <p className="page-error-message">{message}</p>
        <button className="retry-btn" type="button" onClick={onRetry}>
          重试
        </button>
      </div>
    </div>
  );
}

export function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="inline-error" role="alert">
      <span>刷新失败：{message}</span>
      <button className="retry-btn" type="button" onClick={onRetry}>
        重试
      </button>
    </div>
  );
}
