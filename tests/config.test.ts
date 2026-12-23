import { describe, expect, it } from "vitest";
import { buildConfig, parseEnvFile } from "../server/config";

describe("config", () => {
  it("parses env files with comments, quotes and export prefix", () => {
    const parsed = parseEnvFile(
      [
        "# comment",
        "WEREAD_API_KEY=abc",
        'flomo_mcp_token="a b"',
        "export PORT=5000",
        "",
      ].join("\n"),
    );
    expect(parsed).toEqual({ WEREAD_API_KEY: "abc", flomo_mcp_token: "a b", PORT: "5000" });
  });

  it("builds defaults and lets process env win over file env", () => {
    const defaults = buildConfig({}, {});
    expect(defaults.port).toBe(4317);
    expect(defaults.timeZone).toBe("Asia/Shanghai");
    expect(defaults.didaBin).toBe("dida");
    expect(defaults.flomoMcpUrl).toBe("https://flomoapp.com/mcp");

    const fromFile = buildConfig({}, { WEREAD_API_KEY: "file-key", PORT: "4999" });
    expect(fromFile.wereadKey).toBe("file-key");
    expect(fromFile.port).toBe(4999);

    const withDataDir = buildConfig({}, { DASHBOARD_DATA_DIR: "file-data" });
    expect(withDataDir.dataDir).toBe("file-data");
    expect(buildConfig({ DASHBOARD_DATA_DIR: "process-data" }, { DASHBOARD_DATA_DIR: "file-data" }).dataDir).toBe("process-data");

    const overridden = buildConfig({ WEREAD_API_KEY: "process-key", PORT: "5001" }, { WEREAD_API_KEY: "file-key" });
    expect(overridden.wereadKey).toBe("process-key");
    expect(overridden.port).toBe(5001);
    expect(buildConfig({}, {}).dataDir).toBeNull();
  });

  it("falls back to a safe default port for invalid values", () => {
    expect(buildConfig({ PORT: "nope" }, {}).port).toBe(4317);
    expect(buildConfig({}, { WEREAD_API_KEY: "" }).wereadKey).toBeNull();
  });
});
