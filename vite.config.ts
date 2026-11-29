import { randomUUID } from "node:crypto"
import { resolve } from "node:path"

import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { imagetools } from "vite-imagetools"

import { alias } from "./aliases.js"

const buildVersion = randomUUID()

export default defineConfig(({ command }) => ({
  // Calculation probes create separate Vite servers with the default cache path.
  cacheDir: "node_modules/.vite-app",
  optimizeDeps: { entries: ["index.html"] },
  resolve: { alias },
  plugins: [
    react(),
    imagetools(),
    {
      name: "deployment-version",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: buildVersion }) })
      },
    },
  ],
  define: { __APP_VERSION__: JSON.stringify(buildVersion) },
  base: command === "build" ? "/where-builds-meet/" : "/",
  build: {
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, "index.html"),
        privacy: resolve(import.meta.dirname, "privacy.html"),
        terms: resolve(import.meta.dirname, "terms.html"),
      },
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/scheduler/")
          ) {
            return "vendor-react"
          }
          if (id.includes("/data/")) {
            return "game-data"
          }
        },
      },
    },
  },
}))
