/* eslint-env node */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // PWA temporarily disabled - causing MIME type issues
    // VitePWA({...})
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@components": path.resolve(__dirname, "./src/components"),
      "@pages": path.resolve(__dirname, "./src/pages"),
      "@layouts": path.resolve(__dirname, "./src/layouts"),
      "@contexts": path.resolve(__dirname, "./src/contexts"),
      "@hooks": path.resolve(__dirname, "./src/hooks"),
      "@services": path.resolve(__dirname, "./src/services"),
      "@utils": path.resolve(__dirname, "./src/utils"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        /**
         * Split third-party libraries into their own chunk.
         *
         * WHY: this does NOT make the first visit faster — the same bytes are
         * downloaded either way. It helps RETURNING visitors. Previously the
         * framework (React, Router, React Query, Sentry, Zod) and the app's own
         * code shared one file, so every deploy invalidated the whole ~155 kB
         * even when only a page had changed. Split apart, the vendor chunk
         * keeps its filename hash across deploys and stays cached; a returning
         * customer re-downloads only the small app chunk.
         *
         * Deliberately ONE vendor chunk rather than several. Finer splitting
         * (react / router / query separately) risks module-initialisation order
         * problems for a negligible gain — React and its scheduler in
         * particular must not be separated.
         */
        manualChunks(id) {
          if (id.includes("node_modules")) {
            return "vendor";
          }
        },
      },
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/tests/setup.js"],
    include: ["src/**/*.test.{js,jsx}"],
    coverage: {
      reporter: ["text", "json"],
      provider: "v8",
    },
  },
});
