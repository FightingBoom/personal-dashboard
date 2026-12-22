export const VIEW_IDS = ["today", "review", "weekly"] as const;
export type ViewId = (typeof VIEW_IDS)[number];

export function viewFromHash(hash: string): ViewId {
  const id = hash.replace(/^#/, "");
  return (VIEW_IDS as readonly string[]).includes(id) ? (id as ViewId) : "today";
}
