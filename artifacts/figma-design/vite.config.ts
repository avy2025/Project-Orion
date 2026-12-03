import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

// Where the api-server is running (PORT=5000 in dev). Override with API_URL
// if the backend is served from a different host/port.
const apiTarget =
  process.env.API_URL ||
  process.env.VITE_API_PROXY ||
  "http://localhost:5000";

const isDev = process.env.NODE_ENV !== "production";

export default defineConfig({
  plugins: [
    react(),
    runtimeErrorOverlay(),
    ...(isDev && process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer(),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    // Kept off 5000 (api-server occupies 5000) to avoid a port clash.
    port: 5173,
    host: process.env.VITE_HOST || "0.0.0.0",
    strictPort: true,
    allowedHosts: true,
    fs: {
      strict: true,
    },
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
        // Dev-only bypass: the api-server's `authenticate` middleware (Phase 2
        // JWT) accepts these X-Dev-* headers when NODE_ENV=development, so the
        // UI can call protected routes without a real token. Never shipped.
        ...(isDev
          ? {
              headers: {
                "x-dev-user-id": "admin-user-id",
                "x-dev-org-id": "acme-org-id",
                "x-dev-role": "admin",
              },
            }
          : {}),
      },
    },
  },
});