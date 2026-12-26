/**
 * Un paso de la partitura de una grabación: cámara, clic con marca, subtítulo, tecla o pausa.
 * Lo usan las herramientas del MCP (ga_scene, ga_camera…) y los guiones de scores/.
 * Devuelve cuánto duró el paso, en ms.
 */
const sleep = ms => new Promise(done => setTimeout(done, ms));
const MAX_ZOOM = 1.6;       // el zoom muestra una región de la ventana, no un punto: más que esto no se entiende dónde se está

export async function doStep(page, step, { recorder, toLocator }) {
  const started = Date.now();
  if (step.cam) {
    let { x, y } = step.cam.at ?? {};
    if (step.cam.target) {
      const box = await toLocator(page, step.cam.target).first().boundingBox({ timeout: 10000 });
      if (!box) throw new Error("El elemento del foco no está en pantalla.");
      const view = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
      x = (box.x + box.width / 2) / view.w; y = (box.y + box.height / 2) / view.h;
    }
    const ms = step.cam.ms ?? 1200, zoom = Math.min(step.cam.zoom ?? 1, MAX_ZOOM);
    recorder.mark("camera", { x, y, zoom, ms });
    if (process.env.GA_REC_FLAT) { await sleep(300); return; }   // plano: la cámara se decide después, en la herramienta
    await page.evaluate(opts => window.__stage.camera(opts), { x: x ?? .5, y: y ?? .5, zoom });
    await sleep(ms);
  } else if (step.tap) {
    const locator = toLocator(page, step.tap.target ?? step.tap).first();
    // `optional`: si el elemento no está (por ejemplo el video ya arrancó solo), se omite el clic.
    if (step.tap.optional && !(await locator.waitFor({ timeout: 1500 }).then(() => true, () => false))) return Date.now() - started;
    await locator.scrollIntoViewIfNeeded({ timeout: 10000 });
    const box = await locator.boundingBox({ timeout: 10000 });
    if (!box) throw new Error("El elemento del clic no está en pantalla.");
    const at = step.tap.at ?? { x: .5, y: .5 };
    const px = box.x + box.width * at.x, py = box.y + box.height * at.y;
    await page.evaluate(([x, y]) => window.__stage.aim(x, y), [px, py]);    // se ve adónde va el mouse…
    await sleep(step.tap.before ?? 900);       // lo que tarda el cursor en llegar
    recorder.mark("tap", { px, py });                                       // …y en el clic salen las ondas
    await page.evaluate(([x, y]) => window.__stage.tap(x, y), [px, py]);
    await page.mouse.click(px, py);
  } else if (step.phone !== undefined) {
    recorder.mark("phone", { on: !!step.phone });
    await page.evaluate(on => window.__stage.phone(on), !!step.phone);
    await sleep(900);
  } else if (step.chat) {
    recorder.mark("chat", { who: step.chat.who, text: step.chat.text });   // queda anotado qué se dice y cuándo (para narrarlo con voz)
    await page.evaluate(([who, text]) => window.__stage.chat(who, text), [step.chat.who, step.chat.text]);
    await sleep(step.chat.hold ?? 900);
  } else if (step.say !== undefined) {
    recorder.mark("caption", { text: step.say });
    // plano: el subtítulo no se quema en la grabación; lo dibuja el render DESPUÉS de la cámara, desde las marcas (así el zoom no lo tapa).
    if (!process.env.GA_REC_FLAT) await page.evaluate(text => window.__stage.caption(text), step.say);
    if (step.ms) await sleep(step.ms);
  } else if (step.go) {
    // Lleva el doble dial a un género y/o a un juego por nombre, girando hacia adelante (se ve girar).
    const { genre, game, genreGap = 700, gameGap = 320 } = step.go;
    await page.locator(".ga-juke").focus();     // el clic en el video le quita el foco al dial
    const plain = text => (text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");   // sin ®, ™, :, espacios
    const hit = (names, want) => names.some(name => plain(name).includes(plain(want)));
    const now = () => page.evaluate(() => [...document.querySelectorAll('.ga-juke-slot[data-on="true"]')].map(e => e.getAttribute("aria-label")));
    for (const [want, key, gap] of [[genre, "ArrowDown", genreGap], [game, "ArrowRight", gameGap]]) {
      if (!want) continue;
      for (let i = 0; i < 60 && !hit(await now(), want); i++) { await page.keyboard.press(key); await sleep(gap); }
      if (!hit(await now(), want)) throw new Error(`No llegué a "${want}" en el dial (quedó en ${JSON.stringify(await now())}).`);
    }
  } else if (step.cut) {
    recorder.mark("cut", { name: step.cut });       // un punto para partir el video después
  } else if (step.hover) {
    const loc = toLocator(page, step.hover).first(), hb = await loc.boundingBox({ timeout: 10000 });
    if (hb) { await page.evaluate(([x, y]) => window.__stage.aim(x, y), [hb.x + hb.width / 2, hb.y + hb.height / 2]); await sleep(800); }   // el cursor se desliza hasta ahí
    await loc.hover({ timeout: 10000 });   // el puntero queda encima: así aparecen los botones que viven en el hover
  } else if (step.type) {
    await page.keyboard.type(step.type.text, { delay: step.type.gap ?? 120 });   // se escribe letra por letra, como una persona
  } else if (step.scroll) {
    // Rueda del ratón en pasos pequeños para que se vea deslizar, no saltar.
    const { dy, steps = 12, gap = 60 } = step.scroll;
    await page.mouse.move(1000, 700);
    for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await sleep(gap); }
  } else if (step.focus) {
    await page.locator(step.focus).first().focus();
  } else if (step.press) {
    for (let i = 0; i < (step.times ?? 1); i++) {
      await page.keyboard.press(step.press);
      if (step.gap) await sleep(step.gap);
    }
  } else if (step.wait !== undefined) {
    await sleep(step.wait);
  } else throw new Error(`Paso desconocido: ${JSON.stringify(step)}`);
  return Date.now() - started;
}
