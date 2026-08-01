import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { vokkConfig } from "./src/shared/config";

const apiTarget = `http://${vokkConfig.host}:${vokkConfig.apiPort}`;

export default defineConfig({
  root: resolve(__dirname, "src/client"),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(__dirname, "src/client/src"),
      "@shared": resolve(__dirname, "src/shared")
    }
  },
  server: {
    // Follows the API: loopback by default, `--lan` opens both to the network.
    host: process.env.VOKK_HOST ?? vokkConfig.host,
    port: vokkConfig.devPort,
    strictPort: true,
    // Same-origin in the browser: media streaming, uploads and the API all
    // ride through the dev server to the local Express process.
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: false,
        // Renders and large uploads outlive any sensible proxy timeout.
        timeout: 0,
        proxyTimeout: 0
      }
    }
  },
  build: {
    outDir: resolve(__dirname, "dist/client"),
    emptyOutDir: true
  }
});
