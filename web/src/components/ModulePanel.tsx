import type { ReactNode } from "react";
import type { Module } from "../../../shared/types";

export function ModulePanel<T>({
  mod,
  onRetry,
  children,
}: {
  mod: Module<T>;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}) {
  if (mod.status === "error") {
    return (
      <div className="module-error" role="alert">
        <p className="module-error-title">暂时无法获取</p>
        <p className="module-error-message">{mod.message}</p>
        {mod.retryable && (
          <button className="retry-btn" type="button" onClick={onRetry}>
            重试
          </button>
        )}
      </div>
    );
  }
  return <>{children(mod.data)}</>;
}
