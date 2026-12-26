/**
 * Graba la ventana de Game Access por el protocolo de depuración (Page.startScreencast): llegan fotogramas con su hora y
 * al terminar se arma un video con ffmpeg. La ventana la fija `setViewportSize`, así todas las grabaciones tienen el mismo
 * tamaño y la misma distribución.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { join } from "node:path";

/** Ancho y alto de un JPEG (sin decodificarlo): sirve para avisar si la ventana cambió de tamaño a mitad de grabación. */
function jpegSize(buffer) {
  for (let i = 2; i < buffer.length - 9;) {
    if (buffer[i] !== 0xff) { i++; continue; }
    const marker = buffer[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return `${buffer.readUInt16BE(i + 7)}x${buffer.readUInt16BE(i + 5)}`;
    i += 2 + buffer.readUInt16BE(i + 2);
  }
  return "?";
}

export class Recorder {
  constructor() { this.active = null; }

  async start(page, { width, height, fps = 30, quality = 85, scale = 1 } = {}) {
    if (this.active) throw new Error("Ya se está grabando: terminá con ga_rec_stop.");
    // Ventana de tamaño fijo (2560×1440, siempre la misma proporción): la captura continua entrega cuadros completos y fluidos; el zoom de cámara llega a 1,3x sin perder detalle en la salida de 1920.
    width ||= 2560; height ||= 1440;
    const browser = page.context().browser();
    const host = await browser.newBrowserCDPSession();
    const { targetInfos } = await host.send("Target.getTargets");
    const { windowId } = await host.send("Browser.getWindowForTarget", { targetId: targetInfos.find(t => t.type === "page").targetId });
    const before = (await host.send("Browser.getWindowBounds", { windowId })).bounds;
    await host.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal", width, height } });
    const emu = await page.context().newCDPSession(page);
    await emu.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
    // La escala de la interfaz (src/uiScale.ts) se fija en 1: la grabación siempre se ve con el mismo tamaño.
    await page.evaluate(() => window.__gaUiScale?.lock(1)).catch(() => {});
    await new Promise(done => setTimeout(done, 600));
    width *= scale; height *= scale;
    const dir = join(process.env.TEMP ?? ".", `ga-rec-${Date.now()}`);
    mkdirSync(dir, { recursive: true });
    const session = await page.context().newCDPSession(page);
    const frames = [];
    const writes = [];
    const sizes = new Map();
    const run = this.active = { firstAt: 0, page, sizes, host, emu, windowId, before, session, frames, writes, dir, fps, width, height, startedAt: Date.now(), marks: [] };
    session.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      const file = join(dir, `f${String(frames.length).padStart(6, "0")}.jpg`);
      if (!frames.length) run.firstAt = Date.now();
      const bytes = Buffer.from(data, "base64");
      sizes.set(jpegSize(bytes), (sizes.get(jpegSize(bytes)) ?? 0) + 1);
      frames.push({ file, at: metadata.timestamp });
      writes.push(Promise.resolve().then(() => writeFileSync(file, bytes)));
      session.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await session.send("Page.startScreencast", { format: "jpeg", quality, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
    return { width, height, fps };
  }

  /** Anota un instante de la grabación (para los subtítulos y la partitura que sale junto al video). */
  mark(kind, detail) {
    const run = this.active;
    if (run) run.marks.push({ t: run.firstAt ? (Date.now() - run.firstAt) / 1000 : 0, kind, ...detail });
  }

  async stop(output) {
    const run = this.active;
    if (!run) throw new Error("No se está grabando.");
    this.active = null;
    await run.session.send("Page.stopScreencast").catch(() => {});
    await run.session.detach().catch(() => {});
    await run.emu.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
    await run.page.evaluate(() => window.__gaUiScale?.unlock()).catch(() => {});
    await run.host.send("Browser.setWindowBounds", { windowId: run.windowId, bounds: { windowState: "normal", width: run.before.width, height: run.before.height, left: run.before.left, top: run.before.top } }).catch(() => {});
    await Promise.all(run.writes);
    if (!run.frames.length) throw new Error("No llegó ningún fotograma.");
    // Cada fotograma dura hasta que llega el siguiente; el último, hasta el final de la grabación.
    const list = run.frames.map((frame, index) => {
      const next = run.frames[index + 1]?.at ?? Math.max(frame.at + 0.1, run.frames.at(-1).at + 0.5);
      return `file '${frame.file.replaceAll("\\", "/")}'\nduration ${Math.max(0.001, next - frame.at).toFixed(4)}`;
    });
    list.push(`file '${run.frames.at(-1).file.replaceAll("\\", "/")}'`);
    const listFile = join(run.dir, "frames.txt");
    writeFileSync(listFile, list.join("\n"));
    // El tamaño de salida sale de los cuadros que de verdad llegaron (no de la ventana): así la proporción nunca se deforma.
    const [real] = [...run.sizes.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["?"];
    const [realW, realH] = real.split("x").map(Number);
    if (realW && realH) { run.width = realW; run.height = realH; }
    // Cámara óptica: se acerca sobre lo grabado (a resolución nativa, así el 2x sigue nítido). Salida: hasta 1920 de ancho, con la proporción de los cuadros grabados.
    const flat = !!process.env.GA_REC_FLAT;   // modo plano: sin cámara y a tamaño nativo; la cámara se pone después con tools/gameaccess-mcp/camara
    const outW = Math.round((flat ? run.width : Math.min(1920, run.width)) / 2) * 2, outH = Math.round(outW * run.height / run.width / 2) * 2;
    const keys = flat ? [] : run.marks.filter(m => m.kind === "camera");
    const track = pick => {
      let value = pick({ zoom: 1, x: .5, y: .5 });
      const parts = [];
      for (const key of keys) {
        const to = pick(key), d = Math.max(0.05, (key.ms ?? 1200) / 1000);
        parts.push({ t0: key.t, d, from: value, to });
        value = to;
      }
      let expr = String(value); // después del último movimiento se queda donde terminó
      for (let i = parts.length - 1; i >= 0; i--) {
        const { t0, d, from, to } = parts[i];
        const k = `((t-${t0.toFixed(3)})/${d.toFixed(3)})`;
        const eased = `(${k}*${k}*(3-2*${k}))`;
        expr = `if(lt(t,${t0.toFixed(3)}),${i === 0 ? pick({ zoom: 1, x: .5, y: .5 }) : parts[i - 1].to},if(lt(t,${(t0 + d).toFixed(3)}),${from}+(${to}-(${from}))*${eased},${expr}))`;
      }
      return expr;
    };
    const Z = track(k => k.zoom ?? 1), X = track(k => k.x ?? .5), Y = track(k => k.y ?? .5);
    // El recorte conserva el tamaño de entrada del primer fotograma: el ancho real (con zoom) se calcula aparte.
    const fullW = `(${outW}*(${Z}))`, fullH = `(${outH}*(${Z}))`;
    const filter = `fps=${run.fps},scale=${run.width}:${run.height},scale=w='trunc(${outW}*(${Z})/2)*2':h='trunc(${outH}*(${Z})/2)*2':eval=frame:flags=lanczos,` +
      `crop=${outW}:${outH}:x='max(0,min(${fullW}-${outW},(${X})*${fullW}-${outW / 2}))':y='max(0,min(${fullH}-${outH},(${Y})*${fullH}-${outH / 2}))',format=yuv420p`;
    const filterFile = join(run.dir, "camera.txt");
    writeFileSync(filterFile, filter);
    if (process.env.GA_REC_KEEP) writeFileSync(process.env.GA_REC_KEEP, filter);
    const args = ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile,
      "-filter_script:v", filterFile, "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-movflags", "+faststart", "-an", output];
    await new Promise((done, fail) => execFile("ffmpeg", args, { windowsHide: true, maxBuffer: 1 << 24 }, error => (error ? fail(error) : done())));
    const seconds = run.frames.at(-1).at - run.frames[0].at;
    rmSync(run.dir, { recursive: true, force: true });
    return { file: output, frames: run.frames.length, seconds: Number(seconds.toFixed(2)), marks: run.marks, frame_sizes: Object.fromEntries(run.sizes) };
  }
}
