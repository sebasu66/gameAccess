import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { existsSync, readdirSync } from "node:fs";

/**
 * A test build (VITE_GA_TEST=1) adds src/testHook.ts as a second entry of the page: the regression pass then reaches
 * the app's services inside an installed copy. Any other build leaves the page as it is.
 */
function testHook(): Plugin {
  return {
    name: "gameaccess-test-hook",
    // "pre", so the script is bundled like the main entry instead of being left as a link to the source.
    transformIndexHtml: {
      order: "pre",
      handler: () => process.env.VITE_GA_TEST === "1"
        ? [{ tag: "script", attrs: { type: "module", src: "/src/testHook.ts" }, injectTo: "body" }] : [],
    },
  };
}

/**
 * The picture library is not part of the build (the installer carries it as loose files). The browser preview has no
 * folder to read, so the dev server gets the list of what is in the repository's; a build gets an empty one.
 */
function pictureLibrary(): Plugin {
  let serving = false;
  const folder = new URL("./biblioteca-imagenes/", import.meta.url);
  const list = (path: URL, depth: number): string[] => !existsSync(path) ? [] : readdirSync(path, { withFileTypes: true }).flatMap(item => {
    if (depth < 2) return item.isDirectory() ? list(new URL(`${item.name}/`, path), depth + 1).map(rest => `${item.name}/${rest}`) : [];
    return item.isFile() && /\.(webp|png|jpe?g|avif|svg)$/i.test(item.name) ? [item.name] : [];
  });
  return {
    name: "gameaccess-picture-library",
    configResolved(config) { serving = config.command === "serve"; },
    resolveId: id => id === "virtual:picture-library" ? "\0picture-library" : undefined,
    load: id => id === "\0picture-library" ? `export default ${JSON.stringify(serving ? list(folder, 0) : [])};` : undefined,
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [react(), testHook(), pictureLibrary()],
  define: {
    __BUILD_TIMESTAMP__: JSON.stringify(process.env.VITE_BUILD_TIMESTAMP || new Date().toISOString()),
  },
  // Preserve the raw layout stylesheet in contract tests; Vitest otherwise stubs CSS.
  // NODE_ENV=production in the shell would load the production React build, where act() does not exist.
  test: { env: { NODE_ENV: "test" }, setupFiles: ["src/test/stopMotionTimers.ts"], css: { include: [/library-room-layout\.css/] } },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari13",
    minify: process.env.TAURI_ENV_DEBUG ? false : "esbuild",
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    // The small "Connect AI" window (src/aiSteps) is a page of its own, without the rest of the app.
    rollupOptions: { input: { main: "index.html", aiSteps: "ai-steps.html" } },
  },
});
