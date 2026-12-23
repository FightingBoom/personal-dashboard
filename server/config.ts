import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface AppConfig {
  port: number;
  timeZone: string;
  didaBin: string;
  wereadKey: string | null;
  flomoToken: string | null;
  flomoMcpUrl: string;
  dataDir: string | null;
}

const DEFAULTS = {
  port: 4317,
  timeZone: "Asia/Shanghai",
  didaBin: "dida",
  flomoMcpUrl: "https://flomoapp.com/mcp",
};

export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice("export ".length).trim();
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (key) out[key] = value;
  }
  return out;
}

function pick(env: NodeJS.ProcessEnv, fileEnv: Record<string, string>, key: string): string | undefined {
  const fromProcess = env[key];
  const value = fromProcess !== undefined && fromProcess !== "" ? fromProcess : fileEnv[key];
  return value !== undefined && value !== "" ? value : undefined;
}

export function buildConfig(env: NodeJS.ProcessEnv, fileEnv: Record<string, string>): AppConfig {
  const rawPort = pick(env, fileEnv, "PORT");
  const parsedPort = rawPort ? Number(rawPort) : Number.NaN;
  return {
    port: Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort < 65536 ? parsedPort : DEFAULTS.port,
    timeZone: pick(env, fileEnv, "DASHBOARD_TZ") ?? DEFAULTS.timeZone,
    didaBin: pick(env, fileEnv, "DIDA_BIN") ?? DEFAULTS.didaBin,
    wereadKey: pick(env, fileEnv, "WEREAD_API_KEY") ?? null,
    flomoToken: pick(env, fileEnv, "flomo_mcp_token") ?? null,
    flomoMcpUrl: pick(env, fileEnv, "FLOMO_MCP_URL") ?? DEFAULTS.flomoMcpUrl,
    dataDir: pick(env, fileEnv, "DASHBOARD_DATA_DIR") ?? null,
  };
}

function readOptional(file: string): string {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

export function loadConfig(): AppConfig {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const repoEnv = parseEnvFile(readOptional(path.join(repoRoot, ".env")));
  const homeEnv = parseEnvFile(readOptional(path.join(os.homedir(), ".env")));
  // Precedence: process.env > repo .env > ~/.env.
  return buildConfig(process.env, { ...homeEnv, ...repoEnv });
}
