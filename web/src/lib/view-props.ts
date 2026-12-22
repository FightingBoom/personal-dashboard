import type { ViewId } from "./views";

export interface ViewProps<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (view: ViewId) => void;
}
