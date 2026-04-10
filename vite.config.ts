import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET ?? "http://localhost:3001",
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
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));
