import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
const env = loadEnv(mode, process.cwd(), "");
return ({
  server: {
    host: "127.0.0.1",
    port: 8080,
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET ?? env.API_PROXY_TARGET ?? `http://127.0.0.1:${process.env.API_PORT || env.API_PORT || 3001}`,
        changeOrigin: true,
      },
    },
    fs: {
      allow: ["."],
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "server/**"],
    },
  },
  build: {
    outDir: "dist/spa",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("react-force-graph-2d") || id.includes("d3")) return "graph-vendor";
            if (id.includes("leaflet") || id.includes("react-leaflet")) return "map-vendor";
            if (id.includes("react") || id.includes("react-dom") || id.includes("react-router-dom")) return "react-core";
            return "vendor";
          }

          if (id.includes("client/components/ScandalDossier") || id.includes("client/pages/Escandalos")) {
            return "scandal-dossier";
          }
        },
      },
    },
  },
  optimizeDeps: {
    include: ["recharts", "react-dom/client", "leaflet", "react-leaflet", "react-force-graph-2d"],
  },
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./client/test/setup.ts"],
    globals: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./client"),
      "@shared": path.resolve(import.meta.dirname, "./shared"),
    },
  },
});
});
