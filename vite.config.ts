import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { loadConfig } from "./server/config.ts";

const { port } = loadConfig();

export default defineConfig({
  root: "web",
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${port}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
  },
});
