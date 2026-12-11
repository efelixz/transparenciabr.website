import { defineConfig } from "vite";
import path from "node:path";

// Server build configuration
export default defineConfig({
  build: {
    lib: {
      entry: {
        "node-build": path.resolve(import.meta.dirname, "server/node-build.ts"),
        migrate: path.resolve(import.meta.dirname, "server/postgres/migrate.ts"),
        worker: path.resolve(import.meta.dirname, "server/worker.ts"),
        "economy-refresh": path.resolve(import.meta.dirname, "server/economy/refresh.ts"),
      },
      formats: ["es"],
    },
    outDir: "dist/server",
    target: "node22",
    ssr: true,
    rollupOptions: {
      external: [
        // Node.js built-ins
        "fs",
        "path",
        "url",
        "http",
        "https",
        "os",
        "crypto",
        "stream",
        "util",
        "events",
        "buffer",
        "querystring",
        "child_process",
        // External dependencies that should not be bundled
        "express",
        "cors",
      ],
      output: {
        format: "es",
        entryFileNames: "[name].mjs",
      },
    },
    minify: false, // Keep readable for debugging
    sourcemap: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./client"),
      "@shared": path.resolve(import.meta.dirname, "./shared"),
    },
  },
  define: {
    "process.env.NODE_ENV": '"production"',
  },
});
