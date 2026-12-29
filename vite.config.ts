import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const CRITICAL_FONT =
  /^(?:assets\/)?(?:inter-latin-wght-normal|newsreader-latin-wght-(?:normal|italic))-[^/]+\.woff2$/;

/** Preloads the three Latin fonts used on first paint so they download alongside JS instead of after React mounts. */
function preloadLatinFonts(): Plugin {
  return {
    name: "preload-latin-fonts",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        if (!ctx.bundle) return;
        return Object.keys(ctx.bundle)
          .filter((name) => CRITICAL_FONT.test(name))
          .toSorted()
          .map((name) => ({
            tag: "link",
            attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: "", href: `/${name}` },
            injectTo: "head",
          }));
      },
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [react(), tailwindcss(), preloadLatinFonts()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      "d3-transition": path.resolve(import.meta.dirname, "src/lib/d3-transition-shim.ts"),
      "d3-interpolate": path.resolve(import.meta.dirname, "src/lib/d3-transition-shim.ts"),
    },
  },
  // assetsInlineLimit: 0 keeps fonts as self-hosted files so the strict CSP (`default-src 'self'`) never blocks data: URLs.
  build: { target: "es2022", assetsInlineLimit: 0 },
  server: { port: 5199 },
  preview: { port: 5198 },
});
