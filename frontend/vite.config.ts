/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import flowbiteReact from "flowbite-react/plugin/vite";
import path from "node:path";
import type { Plugin } from "vite";

const __dirname = path.resolve();

const frontendPort = process.env.E2E_PORT
  ? Number.parseInt(process.env.E2E_PORT)
  : 3400;
const backendTarget = process.env.E2E_API_TARGET || "http://127.0.0.1:3401";

// Origins that may frame the /embed/* widgets in dev (the Go backend reads
// app.embed_allowed_origins in production). Comma-separated.
const embedAllowedOrigins = (
  process.env.EMBED_ALLOWED_ORIGINS ?? "https://homepage.crewapparat.test"
)
  .split(",")
  .map((o) => o.trim())
  .filter((o) => /^https?:\/\/[^\s/*;'"]+$/.test(o));

/** Mirrors the backend's frame policy on the dev server. */
const framePolicy = (): Plugin => ({
  name: "crewapparat-frame-policy",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = req.url ?? "/";
      if (url.startsWith("/embed/")) {
        res.setHeader(
          "Content-Security-Policy",
          ["frame-ancestors 'self'", ...embedAllowedOrigins].join(" "),
        );
      } else if (!url.startsWith("/api/")) {
        res.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
      }
      next();
    });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), flowbiteReact(), framePolicy()],
  server: {
    host: true,
    port: frontendPort,
    strictPort: true,
    allowedHosts: ["crewapparat.test", "localhost"],
    cors: { origin: true },
    proxy: {
      "^/(api|media|style)": {
        target: backendTarget,
        changeOrigin: true,
        ws: true,
        secure: false,
        configure: (proxy, _options) => {
          proxy.on("error", (err, _req, _res) => {
            //eslint-disable-next-line no-console
            console.log("proxy error", err);
          });
          proxy.on("proxyReq", (proxyReq, req, _res) => {
            //eslint-disable-next-line no-console
            console.log(
              "Vite proxy forwards this request:",
              req.method,
              req.url,
            );
          });
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./tests/setup.ts",
    teardownTimeout: 1000,
    pool: "threads",
    server: {
      deps: {
        inline: [/@uiw\//],
      },
    },
    include: ["src/**/*.{test,spec}.{ts,mts,cts,jsx,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
    },
  },
  resolve: {
    alias: {
      "@core": path.resolve(__dirname, "./src/core"),
      "@admin": path.resolve(__dirname, "./src/apps/admin"),
      "@public": path.resolve(__dirname, "./src/apps/public"),
    },
  },
});
