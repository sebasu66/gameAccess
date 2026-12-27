// Regenerates src/components/ga/iconNames.ts from the drawings in src/assets/icons.
// Drop the PNGs in that folder and run: node scripts/icon-names.mjs
import { readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const names = readdirSync(join(here, "..", "src", "assets", "icons")).filter(file => file.endsWith(".png")).map(file => file.slice(0, -4)).sort();
const head = [
  "/**",
  " * The names of Game Access's own icon set (`src/assets/icons`, Seba's drawings, 2026-11-19). Generated from the",
  " * folder: every file is one name, and the type is what tells you at build time that an icon does not exist.",
  " *",
  " * To add icons: drop the PNGs in that folder and run `node scripts/icon-names.mjs`.",
  " */",
  "export const GA_ICONS = [",
].join("\n");
writeFileSync(join(here, "..", "src", "components", "ga", "iconNames.ts"),
  `${head}\n${names.map(name => `  "${name}",\n`).join("")}] as const;\n\nexport type GaIconName = (typeof GA_ICONS)[number];\n`, "utf8");
console.log(`iconNames.ts: ${names.length} nombres`);
