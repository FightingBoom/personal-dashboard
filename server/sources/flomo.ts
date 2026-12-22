import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Memo } from "../../shared/types";
import { renderMemoHtml } from "../domain/memo-html";
import { SourceError } from "./errors";

export interface FlomoToolCaller {
  callTool(name: string, args?: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

export interface FlomoSource {
  getDailyReview(): Promise<Memo[]>;
  getMemosBetween(startDate: string, endDate: string): Promise<Memo[]>;
}

interface RawMemo {
  id: string;
  content?: string;
  created_at?: string;
  updated_at?: string;
  tags?: string[];
  url?: string | null;
  word_count?: number | null;
  content_truncated?: boolean;
}

function textContentOf(result: unknown): string | null {
  if (typeof result !== "object" || result === null) return null;
  const content = (result as { content?: unknown }).content;
  if (!Array.isArray(content)) return null;
  for (const item of content) {
    if (
      item &&
      typeof item === "object" &&
      (item as { type?: unknown }).type === "text" &&
      typeof (item as { text?: unknown }).text === "string"
    ) {
      return (item as { text: string }).text;
    }
  }
  return null;
}

function parseToolJson(result: unknown): unknown {
  const text = textContentOf(result);
  if (text !== null) {
    try {
      return JSON.parse(text);
    } catch {
      // Some MCP servers put the same payload in structuredContent even when
      // their text block is malformed. Try that before giving up.
    }
  }
  if (result && typeof result === "object" && "structuredContent" in result) {
    const structured = (result as { structuredContent?: unknown }).structuredContent;
    if (structured !== undefined && structured !== null) return structured;
  }
  throw new SourceError("flomo", "flomo 返回格式异常，请稍后再试。");
}

function memosFromPayload(payload: unknown): RawMemo[] {
  if (Array.isArray(payload)) return payload as RawMemo[];
  if (payload && typeof payload === "object" && Array.isArray((payload as { memos?: unknown }).memos)) {
    return (payload as { memos: RawMemo[] }).memos;
  }
  throw new SourceError("flomo", "flomo 返回格式异常，请稍后再试。");
}

function normalizeMemo(raw: RawMemo): Memo {
  return {
    id: String(raw.id),
    contentHtml: renderMemoHtml(raw.content ?? ""),
    tags: raw.tags ?? [],
    createdAt: raw.created_at ?? "",
    updatedAt: raw.updated_at ?? raw.created_at ?? "",
    url: raw.url ?? null,
    wordCount: raw.word_count ?? null,
  };
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function createFlomoSource(caller: FlomoToolCaller): FlomoSource {
  async function callJson(name: string, args: Record<string, unknown>): Promise<unknown> {
    try {
      const result = await caller.callTool(name, args);
      if (result && typeof result === "object" && (result as { isError?: boolean }).isError) {
        throw new Error("MCP tool returned isError");
      }
      return parseToolJson(result);
    } catch (error) {
      if (error instanceof SourceError) throw error;
      throw new SourceError("flomo", "flomo 暂时无法获取，请稍后再试。", { cause: error });
    }
  }

  return {
    async getDailyReview(): Promise<Memo[]> {
      const payload = await callJson("get_daily_review", {});
      let rawMemos = memosFromPayload(payload);
      if (rawMemos.length === 0) return [];

      const truncated = rawMemos.filter((m) => m.content_truncated === true).map((m) => m.id);
      if (truncated.length > 0) {
        const replacements = new Map<string, RawMemo>();
        for (const ids of chunk(truncated, 10)) {
          const fullPayload = await callJson("memo_batch_get", { ids });
          for (const full of memosFromPayload(fullPayload)) replacements.set(String(full.id), full);
        }
        rawMemos = rawMemos.map((m) => replacements.get(String(m.id)) ?? m);
      }

      return rawMemos.map(normalizeMemo);
    },

    async getMemosBetween(startDate: string, endDate: string): Promise<Memo[]> {
      const payload = await callJson("memo_search", {
        start_date: startDate,
        end_date: endDate,
        limit: 50,
      });
      return memosFromPayload(payload)
        .map(normalizeMemo)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  };
}

export async function createMcpFlomoCaller(opts: { url: string; token: string }): Promise<FlomoToolCaller> {
  async function withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
    const client = new Client({ name: "personal-dashboard", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL(opts.url), {
      requestInit: { headers: { Authorization: `Bearer ${opts.token}` } },
    });
    try {
      await client.connect(transport);
      return await fn(client);
    } catch (error) {
      throw new SourceError("flomo", "flomo 暂时无法获取，请稍后再试。", { cause: error });
    } finally {
      await client.close().catch(() => undefined);
    }
  }

  return {
    callTool(name: string, args: Record<string, unknown> = {}) {
      return withClient((client) =>
        client.callTool({ name, arguments: args }, undefined, { signal: AbortSignal.timeout(20_000) }),
      );
    },
    async close() {
      // Connections are opened per call and closed in withClient.
    },
  };
}
