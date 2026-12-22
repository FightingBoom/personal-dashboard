import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { createDemoBoardService } from "./demo";
import { createReviewSnapshotStore } from "./snapshots";
import { createBoardService, type BoardService } from "./services/board";
import { createDidaSource } from "./sources/dida";
import { createFlomoSource, createMcpFlomoCaller } from "./sources/flomo";
import { createWereadClient } from "./sources/weread";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = loadConfig();
const production = process.env.NODE_ENV === "production";
const staticDir = production ? path.join(repoRoot, "dist", "web") : undefined;
const dataDir = path.resolve(process.env.DASHBOARD_DATA_DIR ?? path.join(repoRoot, "data"));

let board: BoardService;

if (process.env.DASHBOARD_DEMO === "1") {
  board = createDemoBoardService();
  console.log("demo mode · synthetic fixtures only (no accounts or network)");
} else {
  const flomoCaller = await createMcpFlomoCaller({
    url: config.flomoMcpUrl,
    token: config.flomoToken ?? "",
  });

  board = createBoardService({
    timeZone: config.timeZone,
    now: () => new Date(),
    dida: createDidaSource({ bin: config.didaBin, timeZone: config.timeZone }),
    weread: createWereadClient({ apiKey: config.wereadKey ?? "", timeZone: config.timeZone }),
    flomo: createFlomoSource(flomoCaller),
    snapshots: createReviewSnapshotStore(dataDir),
  });
}

const app = createApp({ board, config, staticDir });

serve({ fetch: app.fetch, hostname: "127.0.0.1", port: config.port }, (info) => {
  console.log(`personal-dashboard: http://127.0.0.1:${info.port}`);
});
