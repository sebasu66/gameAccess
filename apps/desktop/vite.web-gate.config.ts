import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// El portón de la aplicación como un solo archivo para la web (web-gate/main.tsx). Se arma con:
//   npx vite build --config vite.web-gate.config.ts
export default defineConfig({
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production"), __BUILD_TIMESTAMP__: JSON.stringify("web-gate") },
  publicDir: false,
  build: {
    outDir: "../../deploy/website/entrada/gate", emptyOutDir: true, cssCodeSplit: false, target: "chrome105",
    lib: { entry: "web-gate/main.tsx", name: "GAGate", formats: ["iife"], fileName: () => "gate.js", cssFileName: "gate" },
  },
});
