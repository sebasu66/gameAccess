/**
 * Corre una partitura contra la instancia de prueba que ya está abierta:  node scores/run.mjs <partitura> <salida.mp4>
 * Una partitura es un módulo con `open(page)` (llega a la pantalla) y `steps` (lo que se graba).
 */
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { Recorder } from "../recorder.mjs";
import { installStage } from "../stage.mjs";
import { doStep } from "../scene.mjs";
import { toLocator } from "../lib.mjs";

const args = process.argv.slice(2);
if (args.includes("--plano")) process.env.GA_REC_FLAT = "1";    // video recto, sin zoom: la cámara se arma después en la herramienta
const [scoreFile, output] = args.filter(a => !a.startsWith("--"));
const score = await import(pathToFileURL(resolve(scoreFile)).href);
const port = execSync(`powershell -NoProfile -c "Get-CimInstance Win32_Process -Filter \\"name='msedgewebview2.exe'\\" | Where-Object { $_.CommandLine -match 'remote-debugging-port' } | Select-Object -First 1 | ForEach-Object { [regex]::Match($_.CommandLine,'remote-debugging-port=(\\d+)').Groups[1].Value }"`).toString().trim();
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const page = browser.contexts()[0].pages()[0];
const recorder = new Recorder();
try {
  // --sin-recarga: no se recarga la página (lo que la IA mostró por MCP vive en la página y se perdería).
  if (!args.includes("--sin-recarga")) { await page.reload(); await page.waitForTimeout(9000); }
  await score.open(page);
  await recorder.start(page);
  await page.evaluate(installStage);
  for (const step of score.steps) console.error("paso", JSON.stringify(step).slice(0, 90)), await doStep(page, step, { recorder, toLocator });
} catch (error) {
  // Si algo falla a mitad, se cierra la grabación igual (se guarda lo grabado aparte) para devolver la ventana a su tamaño.
  await recorder.stop(output.replace(/\.mp4$/, "-parcial.mp4")).catch(() => {});
  throw error;
} finally {
  await page.evaluate(() => window.__stage?.caption("")).catch(() => {});
}
const result = await recorder.stop(output);
writeFileSync(output.replace(/\.mp4$/, ".marcas.json"), JSON.stringify(result.marks));   // clics y subtítulos, para verlos en la línea de tiempo
console.log(JSON.stringify(result));
await browser.close();
