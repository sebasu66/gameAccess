/**
 * Prueba de funciones sobre la app instalada (build de prueba) o la instancia de desarrollo. No descarga, no instala,
 * no juega, no cambia de cuenta ni toca el control parental. Lo que crea (colecciones «[prueba] …») lo borra al final.
 *
 *   node regress/features.mjs [--installed <exe>] [--out <carpeta>] [--art <carpeta con las imágenes>]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Instance } from "../instance.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const out = resolve(option("--out") ?? join(HERE, "../../../recorrido-capturas/funciones"));
const art = resolve(option("--art") ?? join(HERE, "../../../examples/colecciones/carreras-arte"));
mkdirSync(out, { recursive: true });
const instance = new Instance({ exe: option("--installed") });
const results = [];
let page;
let count = 0;

const call = (module, name, ...rest) => page.evaluate(([module, name, rest]) => {
  const found = window.__gameAccessTest?.modules[module];
  if (!found) throw new Error(`sin gancho: ${module}`);
  const value = found[name] ?? found.default?.[name];
  return typeof value === "function" ? value(...rest) : value;
}, [module, name, rest]);
const collections = (name, ...rest) => call("collections/collections.ts", name, ...rest);
const expect = (condition, message) => { if (!condition) throw new Error(message); };
const pause = ms => page.waitForTimeout(ms);

async function check(name, run) {
  const from = instance.sequence;
  let ok = true, detail = "";
  try { detail = (await run()) ?? ""; } catch (error) { ok = false; detail = String(error.message).split("\n")[0]; }
  await pause(700);
  const file = `${String(++count).padStart(2, "0")}.png`;
  await page.screenshot({ path: join(out, file) }).catch(() => {});
  const errors = instance.report(from).problems.filter(problem => problem.kind === "page-error" || problem.kind === "console-error").map(problem => problem.text.slice(0, 200));
  results.push({ name, ok, detail, file, errors: [...new Set(errors)].slice(0, 5) });
  console.log(`${ok ? "ok   " : "FALLA"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function openSection(place, name) {
  const group = page.locator(`.ga-rail-group[data-place="${place}"]`);
  const head = group.locator(".ga-rail-place");
  if (await head.getAttribute("aria-expanded") !== "true") await head.click();
  await pause(500);
  await group.locator(name ? `.ga-rail-section[aria-label="${name}"]` : ".ga-rail-section").first().click();
  await pause(1800);
}
const loaded = selector => page.locator(selector).evaluateAll(images => ({ total: images.length, ok: images.filter(image => image.naturalWidth > 0).length }));

const made = [];
try {
  instance.start({ build: false });
  while (!["ready", "failed"].includes(instance.phase)) await new Promise(done => setTimeout(done, 1000));
  if (instance.phase === "failed") throw new Error(JSON.stringify(instance.status()));
  page = instance.requirePage();
  await page.locator(".ga-rail").waitFor({ timeout: 120000 });
  await pause(4000);

  await check("Jugar: la grilla muestra juegos", async () => {
    await openSection("play");
    await page.locator(".ga-bento-slot").first().waitFor({ timeout: 30000 });
    return `${await page.locator(".ga-bento-slot").count()} tarjetas`;
  });
  await check("Ficha de juego: abre y se cierra con Escape", async () => {
    await page.locator(".ga-bento-slot button").first().click({ timeout: 8000 });
    await page.locator(".ga-sheet-title").first().waitFor({ timeout: 8000 });
    await pause(1500);
    await page.keyboard.press("Escape");
  });

  const games = await page.evaluate(() => window.__gameAccessTest.modules["libraryMembership.ts"].libraryMembership.getGames()
    .map(game => ({ key: game.app_id ?? game.id, name: game.name, genres: game.genres ?? [] })));
  const keys = games.slice(0, 6).map(game => game.key);

  await check("Colección de carreras: se crea y muestra sus barras", async () => {
    expect(keys.length > 0, "la biblioteca está vacía");
    const race = await collections("createCollection", "[prueba] Carreras", keys);
    made.push(race.id);
    await collections("setCollectionLayout", race.id, "carreras");
    await openSection("play", race.name);
    const bars = await page.locator(".ga-race-slice").count();
    expect(bars === Math.min(6, keys.length), `${bars} barras de ${keys.length}`); return `${bars} barras`;
  });
  await check("Carreras: el clic abre otra barra", async () => {
    const last = page.locator(".ga-race-game").last();
    await last.click();
    await pause(800);
    expect(await last.getAttribute("aria-pressed") === "true", "no se abrió");
  });
  await check("Carreras: la línea roja cae sobre la primera barra", async () => {
    const off = await page.evaluate(() => {
      const first = document.querySelector(".ga-race-slice");
      return document.querySelector(".ga-race-slash").getBoundingClientRect().left - (first.getBoundingClientRect().right - first.offsetWidth);
    });
    expect(Math.abs(off) < 6, `corrida ${off.toFixed(1)}px`); return `${off.toFixed(1)}px`;
  });
  await check("Carreras: imágenes del disco (barra, banner con capas)", async () => {
    const id = made[0];
    await collections("setCollectionRace", id, { bars: 6, games: { [String(keys[0])]: { art: join(art, "assetto-corsa.webp"), number: "27" } } });
    const layer = (name, extra) => ({ id: name, kind: "image", src: join(art, `${name}.webp`), x: 50, y: 50, size: 60, depth: 50, opacity: 1, blur: 0, blend: "normal", color: "#ffffff", tint: 0, motion: "none", time: 5, flip: false, ...extra });
    await collections("setCollectionAdorn", id, "banner", { focus: 4, focusDepth: 50, layers: [
      layer("fondo-bandera", { depth: 10, size: 104 }), layer("auto-27", { x: 66, y: 52 }),
      layer("rueda-27-redonda", { x: 52.62, y: 69.54, size: 9.36, motion: "spin-back", time: 0.9 }),
      layer("piloto-27", { x: 39, y: 72, size: 14.5, depth: 78, motion: "float" })] });
    await pause(3000);
    const pictures = await loaded(".ga-adorn img");
    expect(pictures.total === 4 && pictures.ok === 4, `cargaron ${pictures.ok} de 4`);
    return "4 capas y la imagen de la barra";
  });
  await check("Carreras: «Editar plantilla» abre el editor y cierra sin cambios", async () => {
    await page.getByRole("button", { name: "Editar plantilla" }).click();
    await page.locator(".ga-studio").waitFor({ timeout: 4000 });
    await page.locator(".ga-studio-root .ga-close").click();
    await pause(600);
    expect(await page.locator(".ga-studio").count() === 0, "el editor no se cerró");
  });
  await check("Carreras: en el editor se suma un recorte al banner y se descarta", async () => {
    await page.getByRole("button", { name: "Editar plantilla" }).click();
    const studio = page.locator(".ga-studio-root");
    await studio.getByRole("button", { name: "Banner", exact: true }).click();
    const before = await studio.locator(".ga-adorn-layer").count();
    await studio.locator('.ga-studio-pictures[data-kind="recortes"] button').first().click();
    await pause(600);
    expect(await studio.locator(".ga-adorn-layer").count() === before + 1, "no se sumó el recorte");
    await studio.locator(".ga-close").click();
    await studio.getByRole("button", { name: "Descartar" }).click();
    await pause(600);
    expect(await page.locator(".ga-studio").count() === 0, "el editor no se cerró");
  });
  await check("Panel del costado con adorno vertical", async () => {
    const id = made[0];
    await collections("setCollectionPanel", id, true);
    await collections("setCollectionAdorn", id, "side", { focus: 0, focusDepth: 50, layers: [
      { id: "piloto", kind: "image", src: join(art, "piloto-27.webp"), x: 50, y: 62, size: 100, depth: 60, opacity: 1, blur: 0, blend: "normal", color: "#ffffff", tint: 0, motion: "float", time: 5, flip: false },
      { id: "humo", kind: "smoke", x: 50, y: 90, size: 120, depth: 70, opacity: 0.7, blur: 0, blend: "screen", color: "#ffffff", tint: 0, motion: "none", time: 6, flip: false }] });
    await pause(2500);
    const pictures = await loaded(".ga-col-scene .ga-adorn img");
    expect(pictures.ok === 1, "no se ve el piloto en el panel");
  });

  await check("Domo: una colección trae un género entero", async () => {
    const dome = await collections("createCollection", "[prueba] Domo", keys);
    made.push(dome.id);
    await collections("setCollectionLayout", dome.id, "domo");
    await collections("setCollectionGenre", dome.id, "action");
    await openSection("play", dome.name);
    await pause(2500);
    const tiles = await page.evaluate(() => [...document.querySelectorAll(".ga-dome-tile")].filter(tile => tile.style.visibility === "visible").length);
    expect(tiles > 0, "no hay carátulas visibles"); return `${tiles} visibles`;
  });
  await check("Domo: arrastrar mueve la pared", async () => {
    const read = () => page.evaluate(() => document.querySelector(".ga-dome-tile")?.style.transform);
    const before = await read();
    const box = await page.locator(".ga-dome-stage").boundingBox();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.35, { steps: 12 });
    await page.mouse.up();
    await pause(1500);
    expect(await read() !== before, "no se movió");
  });
  await check("Domo: el clic pregunta antes de jugar y Escape vuelve", async () => {
    const box = await page.locator(".ga-dome-stage").boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await pause(1200);
    const asked = await page.locator(".ga-play-confirm-title").count();
    await page.keyboard.press("Escape");
    expect(asked > 0, "no preguntó");
  });

  await check("Barra: se pliega y se despliega", async () => {
    const toggle = page.locator(".ga-rail-toggle");
    const before = await toggle.getAttribute("aria-expanded");
    await toggle.click();
    await pause(700);
    const after = await toggle.getAttribute("aria-expanded");
    await toggle.click();
    expect(before !== after, "no cambió");
  });
  await check("Búsqueda del catálogo con el código de la app", async () => {
    const found = await call("catalogCache.ts", "queryCatalogCache", { query: "portal", limit: 5, offset: 0 });
    expect(found?.items?.length > 0, "sin resultados"); return `${found.items.length} resultados`;
  });
} catch (error) {
  results.push({ name: "arranque", ok: false, detail: String(error.message ?? error), errors: [] });
} finally {
  for (const id of made) await collections("deleteCollection", id).catch(error => console.log(`no se pudo borrar ${id}: ${error.message}`));
  if (page) {
    const left = await collections("getCollections").then(list => list.filter(item => item.name.startsWith("[prueba]")).length).catch(() => "?");
    console.log(`colecciones de prueba que quedaron: ${left}`);
    await pause(1500);
    // La ventana se cierra como lo haría una persona: matando el proceso, el borrado no llegaba a guardarse.
    await page.close({ runBeforeUnload: true }).catch(() => {});
    await new Promise(done => setTimeout(done, 5000));
  }
  await instance.stop();
}
writeFileSync(join(out, "report.json"), `${JSON.stringify(results, null, 1)}\n`);
console.log(`\n${results.filter(item => item.ok).length}/${results.length} ok\n${out}`);
process.exit(0);
