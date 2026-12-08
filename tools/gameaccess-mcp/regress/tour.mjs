/**
 * Recorre todos los destinos de la barra de navegación (lugares, secciones y pestañas), saca una captura de cada uno y
 * anota lo que se ve mal: errores, imágenes rotas, texto cortado o muy chico, cosas fuera de la ventana y enlaces.
 * Solo navega: no toca botones de acción (descargar, jugar, borrar, instalar).
 *
 *   node regress/tour.mjs [--installed <exe>] [--out <carpeta>] [--no-build]
 *
 * Deja `NN-lugar-seccion[-pestaña].png`, `report.json` e `index.html` (la galería para revisar sin navegar).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Instance } from "../instance.mjs";

const args = process.argv.slice(2);
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const out = resolve(option("--out") ?? join(process.env.LOCALAPPDATA, "GameAccess-MCP", "runs", `${stamp}-tour`));
mkdirSync(out, { recursive: true });
const instance = new Instance({ exe: option("--installed") });
const shots = [];
const links = new Set();
const failures = [];
const slug = text => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Lo que se puede medir de la pantalla que está a la vista. */
function audit() {
  const seen = element => {
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && Number(style.opacity) > 0
      && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  };
  const name = element => (element.innerText || element.getAttribute("aria-label") || element.className || element.tagName).toString().trim().replace(/\s+/g, " ").slice(0, 60);
  const texts = [...document.querySelectorAll("body *")].filter(element =>
    [...element.childNodes].some(node => node.nodeType === 3 && node.textContent.trim()) && seen(element)
    && !element.closest(".ga-rail-tip, .ga-visually-hidden, .ga-cube-label"));
  return {
    pageOverflowX: document.documentElement.scrollWidth - innerWidth,
    brokenImages: [...document.images].filter(image => image.complete && !image.naturalWidth && seen(image)).map(image => image.src.slice(0, 160)),
    clipped: [...new Set(texts.filter(element => {
      const style = getComputedStyle(element);
      return element.scrollWidth > element.clientWidth + 2 && /hidden|clip/.test(style.overflowX) && style.textOverflow !== "ellipsis";
    }).map(name))].slice(0, 12),
    tinyText: [...new Set(texts.filter(element => parseFloat(getComputedStyle(element).fontSize) < 12).map(name))].slice(0, 12),
    outside: [...new Set(texts.filter(element => { const box = element.getBoundingClientRect(); return box.left < 0 || box.right > innerWidth + 1; }).map(name))].slice(0, 12),
    untranslated: [...new Set(texts.map(name).filter(text => /^[a-z]+[A-Z][A-Za-z]+$/.test(text) || text.includes("{{")))].slice(0, 12),
    links: [...document.querySelectorAll("a[href]")].map(link => link.href).filter(href => /^https?:/.test(href)),
    tabs: [...document.querySelectorAll('[role="tab"]')].filter(seen).map(tab => tab.innerText.trim()),
    textLength: document.querySelector("main")?.innerText.trim().length ?? 0,
  };
}

async function shot(page, parts, from) {
  await instance.settle();
  await page.waitForTimeout(3500); // Las animaciones de entrada y las imágenes: con 1,3 s la grilla salía vacía.
  const file = `${String(shots.length + 1).padStart(2, "0")}-${parts.map(slug).join("-")}.png`;
  await page.screenshot({ path: join(out, file) });
  const found = await page.evaluate(audit);
  found.links.forEach(link => links.add(link));
  const seen = instance.report(from);
  const errors = seen.problems.filter(problem => problem.kind !== "console-warning").map(problem => problem.text ?? `${problem.url} ${problem.error}`);
  shots.push({ file, where: parts.join(" › "), ...found, links: undefined, errors: [...new Set(errors)].slice(0, 8), failedCommands: [...new Set(seen.failed_commands)] });
  console.log(file);
  return found;
}

async function visit(page, parts, action) {
  const from = instance.sequence;
  try {
    await action();
    return await shot(page, parts, from);
  } catch (error) {
    failures.push({ where: parts.join(" › "), error: String(error.message).split("\n")[0] });
    await page.keyboard.press("Escape").catch(() => {});
    return null;
  }
}

try {
  instance.start({ build: !args.includes("--no-build") });
  while (!["ready", "failed"].includes(instance.phase)) await new Promise(done => setTimeout(done, 1000));
  if (instance.phase === "failed") throw new Error(JSON.stringify(instance.status()));
  const page = instance.requirePage();
  await page.locator(".ga-rail").waitFor({ timeout: 120000 });
  await page.waitForTimeout(4000);
  await visit(page, ["inicio"], async () => {});

  const places = await page.locator(".ga-rail-group").evaluateAll(groups => groups.map(group => ({
    id: group.dataset.place, name: group.querySelector(".ga-rail-place").getAttribute("aria-label"),
  })));
  for (const place of places) {
    const group = page.locator(`.ga-rail-group[data-place="${place.id}"]`);
    const head = group.locator(".ga-rail-place");
    const open = async () => { if (await head.getAttribute("aria-expanded") !== "true") await head.click(); await page.waitForTimeout(500); };
    await open();
    const sections = await group.locator(".ga-rail-section").evaluateAll(buttons => buttons.map(button => ({ name: button.getAttribute("aria-label"), disabled: button.disabled })));
    for (const section of sections) {
      if (section.disabled) { failures.push({ where: `${place.name} › ${section.name}`, error: "sección deshabilitada" }); continue; }
      const found = await visit(page, [place.name, section.name], async () => {
        await open();
        await group.locator(`.ga-rail-section[aria-label="${section.name}"]`).click();
      });
      // Las pestañas de la sección, y las que aparezcan adentro de una pestaña.
      const done = new Set();
      let pending = found?.tabs ?? [];
      while (pending.length) {
        const tab = pending.shift();
        if (done.has(tab) || !tab) continue;
        done.add(tab);
        const inside = await visit(page, [place.name, section.name, tab], () => page.getByRole("tab", { name: tab, exact: true }).first().click({ timeout: 5000 }));
        pending.push(...(inside?.tabs ?? []).filter(other => !done.has(other)));
      }
      await page.keyboard.press("Escape");
    }
  }

  // La ficha de un juego, desde la grilla de Jugar.
  const play = page.locator('.ga-rail-group[data-place="play"]');
  await visit(page, ["ficha de un juego"], async () => {
    if (await play.locator(".ga-rail-place").getAttribute("aria-expanded") !== "true") await play.locator(".ga-rail-place").click();
    await play.locator(".ga-rail-section").first().click();
    await page.waitForTimeout(1500);
    await page.locator(".ga-bento-slot button").first().click({ timeout: 15000 });
  });
  await page.keyboard.press("Escape");
} catch (error) {
  failures.push({ where: "arranque", error: String(error.message ?? error) });
} finally {
  await instance.stop();
}

const external = [];
for (const url of links) {
  try {
    const answer = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(10000) });
    external.push({ url, status: answer.status });
  } catch (error) {
    external.push({ url, status: String(error.cause?.code ?? error.message) });
  }
}
writeFileSync(join(out, "report.json"), `${JSON.stringify({ shots, failures, external }, null, 1)}\n`);
const escape = text => String(text).replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[char]);
const notes = item => [
  item.pageOverflowX > 0 ? `se pasa ${item.pageOverflowX}px a lo ancho` : "",
  ...["brokenImages", "clipped", "tinyText", "outside", "untranslated", "errors", "failedCommands"]
    .filter(key => item[key].length).map(key => `${key}: ${item[key].join(" | ")}`),
].filter(Boolean);
writeFileSync(join(out, "index.html"), `<!doctype html><meta charset="utf-8"><title>Recorrido</title>
<style>body{background:#111;color:#eee;font:14px system-ui;margin:24px}img{width:100%;border:1px solid #444}section{margin-bottom:32px;max-width:1200px}li{color:#fc9}a{color:#8cf}</style>
<h1>Recorrido: ${shots.length} pantallas</h1>
${shots.map(item => `<section><h2>${escape(item.where)}</h2><a href="${item.file}"><img loading="lazy" src="${item.file}"></a><ul>${notes(item).map(note => `<li>${escape(note)}</li>`).join("")}</ul></section>`).join("\n")}
<h2>Enlaces externos</h2><ul>${external.map(link => `<li>${escape(link.status)} — ${escape(link.url)}</li>`).join("")}</ul>
<h2>No se pudo</h2><ul>${failures.map(item => `<li>${escape(item.where)}: ${escape(item.error)}</li>`).join("")}</ul>`);
console.log(`\n${shots.length} capturas, ${failures.length} sin poder, ${external.length} enlaces.\n${out}`);
process.exit(0);
