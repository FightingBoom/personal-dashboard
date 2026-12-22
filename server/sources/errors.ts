export type SourceName = "dida" | "weread" | "flomo";

/** An error whose message is safe to show to the user (no credentials or stack traces). */
export class SourceError extends Error {
  readonly source: SourceName;

  constructor(source: SourceName, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "SourceError";
    this.source = source;
  }
}
