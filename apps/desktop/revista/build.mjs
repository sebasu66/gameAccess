// Run from apps/desktop: node revista/build.mjs [path-to-output.html]
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
const target = resolve(process.argv[2] || "dist-revista/GameAccess-Revista.html");
const result = await build({
  configFile: false, plugins: [react()], publicDir: false,
  build: { write: false, assetsInlineLimit: Infinity, rollupOptions: { input: "revista.html", output: { inlineDynamicImports: true } } },
});
const files = result.output ?? result[0].output;
const js = files.find(f => f.type === "chunk").code;
const css = files.filter(f => f.fileName.endsWith(".css")).map(f => f.source).join("\n")
  .replace(/url\(["']?\/fonts\/(escena\/(?:Anton-Regular|Outfit-variable)\.ttf|Manrope\[wght\]\.ttf)["']?\)/g,
    (_, file) => "url(data:font/ttf;base64," + readFileSync("public/fonts/" + file).toString("base64") + ")");
const html = readFileSync("revista.html","utf8")
  .replace("</head>", () => "<style>" + css + "</style></head>")
  .replace(/<script .*?<\/script>/, () => "<script type=module>" + js.replace(/<\/script/gi, "<\\/script") + "</script>");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, html);
console.log(target, html.length);
