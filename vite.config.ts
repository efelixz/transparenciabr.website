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
    // Cabeçalhos de segurança também no desenvolvimento (o Helmet só roda na API).
    // CSP de dev: permite o HMR do Vite (ws:) e o estilo inline que o React/Tailwind usam em dev.
    headers: {
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:",
    },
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
        // Lista 5, Rodada 1 (item 2): match por nome EXATO do pacote.
        // O match antigo por substring ("react", "d3") arrastava Radix,
        // lucide-react, react-query e recharts para react-core/graph-vendor,
        // e o chunk genérico "vendor" + "scandal-dossier" forçavam
        // modulepreload de gráfico/dossiê na home (390KB gzip medidos).
        // Só o núcleo estável ganha chunk nomeado (cache longo entre
        // deploys). Nomear também graph/charts/map foi medido e REPROVADO:
        // este bundler puxa dependências compartilhadas (o próprio React)
        // para dentro do chunk manual, que aí vira modulepreload da home.
        // recharts/force-graph/d3/leaflet dividem naturalmente nos chunks
        // das rotas lazy que os usam. Orçamento: scripts/medir-bundle.mjs.
        manualChunks(id) {
          // Último segmento node_modules (pnpm: node_modules/.pnpm/x/node_modules/react/...)
          const matches = [...id.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g)];
          const pacote = matches[matches.length - 1]?.[1];
          if (!pacote) return undefined;
          if (["react", "react-dom", "react-router", "react-router-dom", "scheduler", "clsx", "tailwind-merge", "class-variance-authority"].includes(pacote)) {
            return "core-vendor";
          }
          return undefined;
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
