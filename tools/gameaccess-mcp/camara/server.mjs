/**
 * Herramienta para poner la cámara a un video grabado «plano»:  node camara/server.mjs [carpeta de videos]
 * Abre http://localhost:8810 → se elige el video, se recorre y se marca en cada momento qué zona tiene que mostrar la cámara.
 * Guarda las posiciones junto al video (<video>.camara.json) y renderiza <video>-cam.mp4 con transiciones suaves.
 */
import http from "node:http";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { filterFor } from "./filtro.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const folder = resolve(process.argv[2] ?? join(here, "..", "..", "..", "recordings"));
const PORT = Number(process.env.PORT ?? 8810);
const json = (res, data, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
const body = req => new Promise(done => { let s = ""; req.on("data", c => (s += c)); req.on("end", () => done(s)); });
const safe = name => { const file = join(folder, basename(name ?? "")); return /\.mp4$/i.test(file) && existsSync(file) ? file : null; };
const run = (cmd, args, cwd) => new Promise((done, fail) => execFile(cmd, args, { windowsHide: true, maxBuffer: 1 << 26, cwd }, (e, out) => (e ? fail(e) : done(out))));

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(readFileSync(join(here, "index.html"))); }
    if (url.pathname === "/filtro.mjs") { res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" }); return res.end(readFileSync(join(here, "filtro.mjs"))); }
    if (url.pathname === "/api/videos") {
      const list = readdirSync(folder).filter(f => /\.mp4$/i.test(f) && !/-(cam|web|parcial)\.mp4$/i.test(f))
        .map(f => ({ name: f, size: statSync(join(folder, f)).size, mtime: statSync(join(folder, f)).mtimeMs, hasKeys: existsSync(join(folder, f.replace(/\.mp4$/i, ".camara.json"))) }))
        .sort((a, b) => b.mtime - a.mtime);
      return json(res, list);
    }
    const file = safe(url.searchParams.get("v"));
    if (!file) return json(res, { error: "video no encontrado" }, 404);
    const side = ext => file.replace(/\.mp4$/i, ext);
    if (url.pathname === "/video") {
      const size = statSync(file).size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
      if (range) {
        const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Number(range[2]) : size - 1;
        res.writeHead(206, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
        return createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": size });
      return createReadStream(file).pipe(res);
    }
    if (url.pathname === "/api/state") {
      const read = ext => (existsSync(side(ext)) ? JSON.parse(readFileSync(side(ext), "utf8")) : null);
      return json(res, { keys: read(".camara.json") ?? [], marks: read(".marcas.json") ?? [], hasRender: existsSync(file.replace(/\.mp4$/i, "-cam.mp4")) });
    }
    if (url.pathname === "/api/keys" && req.method === "POST") {
      writeFileSync(side(".camara.json"), JSON.stringify(JSON.parse(await body(req)), null, 1));
      return json(res, { ok: true });
    }
    if (url.pathname === "/api/render" && req.method === "POST") {
      const keys = JSON.parse(await body(req));
      const probe = (await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file])).trim().split(",").map(Number);
      const [srcW, srcH] = probe, outW = Math.min(1920, srcW) & ~1, outH = Math.round(outW * srcH / srcW / 2) * 2;
      const script = side(".camara-filtro.txt"), out = file.replace(/\.mp4$/i, "-cam.mp4");
      // La web ya explica cada clip en su cartel: los subtítulos no van pegados salvo que se pidan (?subs=1).
      // Subtítulos: salen de las marcas (kind "caption", texto vacío = se apaga) y se dibujan sobre la imagen ya encuadrada.
      const marks = (existsSync(side(".marcas.json")) ? JSON.parse(readFileSync(side(".marcas.json"), "utf8")) : []).filter(m => m.kind === "caption");
      const ts = t => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s2 = (t % 60).toFixed(2); return `${h}:${String(m).padStart(2, "0")}:${s2.padStart(5, "0")}`; };
      const dur = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])).trim()) || 0;
      const lines = marks.map((m, i) => m.text ? `Dialogue: 0,${ts(m.t)},${ts(marks[i + 1]?.t ?? dur)},Sub,,0,0,0,,${m.text.replace(/\n/g, "\\N").replace(/[{}]/g, "")}` : "").filter(Boolean);
      const ass = side(".subs.ass");
      writeFileSync(ass, `[Script Info]\nScriptType: v4.00+\nPlayResX: ${outW}\nPlayResY: ${outH}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV\nStyle: Sub,Arial,${Math.round(outH * 0.034)},&H00FFFFFF,&HB0000000,&HB0000000,0,3,${Math.round(outH * 0.012)},0,2,${Math.round(outW * 0.12)},${Math.round(outW * 0.12)},${Math.round(outH * 0.05)}\n\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n${lines.join("\n")}\n`, "utf8");
      writeFileSync(script, filterFor(keys, { srcW, srcH, outW, outH }) + (lines.length && url.searchParams.has("subs") ? `,ass=filename='${basename(ass)}'` : ""));
      await run("ffmpeg", ["-v", "error", "-y", "-i", file, "-filter_script:v", script, "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-movflags", "+faststart", "-an", out], dirname(file));
      return json(res, { ok: true, file: out, size: statSync(out).size });
    }
    if (url.pathname === "/api/cam") {       // el video ya renderizado, para verlo desde la página
      const out = file.replace(/\.mp4$/i, "-cam.mp4");
      if (!existsSync(out)) return json(res, { error: "todavía no se renderizó" }, 404);
      res.writeHead(200, { "content-type": "video/mp4", "content-length": statSync(out).size });
      return createReadStream(out).pipe(res);
    }
    json(res, { error: "no existe" }, 404);
  } catch (error) { json(res, { error: String(error.message ?? error) }, 500); }
}).listen(PORT, "127.0.0.1", () => console.log(`Cámara: http://localhost:${PORT}  (videos en ${folder})`));
