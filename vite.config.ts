import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The API runs on port 4000 (override with API_URL). Proxying keeps the browser on one origin, so the login cookie just works.
const apiTarget = process.env.API_URL ?? "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  // The map library is large but loads only on map screens, so the size warning does not matter.
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Some hosts (Hostinger's edge) serve .mjs files as text/plain, and a browser will not start a worker from that.
        // The map's worker file is plain script, so it is shipped as .js, which every host serves correctly.
        assetFileNames: (asset) => ((asset.names?.[0] ?? asset.name ?? "").endsWith(".mjs") ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]"),
      },
    },
  },
  // Pre-bundle the map library at start-up, so the first map screen does not trigger a re-optimise and a failed worker load.
  optimizeDeps: { include: ["maplibre-gl"] },
  server: {
    port: 5173,
    proxy: {
      "/api": apiTarget,
      "/uploads": apiTarget,
    },
  },
});
