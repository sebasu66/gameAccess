/**
 * The launcher's logs in the app's language. It writes the game log (gameaccess-log.txt) and the launch trace as plain
 * sentences, part Spanish and part English: the file stays readable and the launcher counts plays from it, so the
 * sentences are translated here, when they are shown, which also covers the logs already on disk. A sentence with no
 * rule is shown as it was written. ⟦keys⟧ (ui_text.py) are resolved by launcherText.ts.
 */
import { getAppLocale, type AppLocale } from "./i18n";
import { localizeLauncherText } from "./launcherText";

type Say = (...parts: string[]) => string;
/** What the line says, and how to say it in the other language: `en` for a Spanish sentence, `es` for an English one. */
type Rule = [RegExp, { es?: Say; en?: Say }];

const STEPS: Record<string, { es: string; en: string }> = {
  descarga: { es: "descarga", en: "download" }, estado: { es: "estado", en: "status" }, espacio: { es: "espacio", en: "space" },
  "descompresión": { es: "descompresión", en: "unpacking" }, "verificación": { es: "verificación", en: "check" },
  play: { es: "jugar", en: "play" }, opciones: { es: "opciones", en: "options" }, idioma: { es: "idioma", en: "language" },
  arreglo: { es: "arreglo", en: "fix" }, instalador: { es: "instalador", en: "installer" }, "reparación": { es: "reparación", en: "repair" },
  analisis: { es: "análisis", en: "analysis" }, freeze: { es: "compresión", en: "compression" }, move: { es: "traslado", en: "move" },
  importado: { es: "importado", en: "imported" }, revisado: { es: "revisado", en: "reviewed" }, limpieza: { es: "limpieza", en: "cleanup" },
  vinculado: { es: "vinculado", en: "linked" }, corregir: { es: "corregir", en: "correct" }, ejecutable: { es: "ejecutable", en: "executable" },
  "modo niño": { es: "modo niño", en: "kid mode" }, error: { es: "error", en: "error" }, ERROR: { es: "ERROR", en: "ERROR" },
};

const deep = (kind: string) => kind === "compresión profunda" ? "deep compression" : "Windows compression";
const auto = (value: string) => value === "automático" ? "automatic" : value === "ninguno" || value === "ninguna" ? "none" : value;
const fits = (word: string) => word === "alcanza" ? "enough" : "not enough";
const OUTCOME: Record<string, { es: string; en: string }> = {
  completed: { es: "terminado", en: "completed" }, resumable: { es: "se puede retomar", en: "can be resumed" },
  restored: { es: "quedó como estaba", en: "restored as it was" }, discarded: { es: "descartado", en: "discarded" },
  retry: { es: "hay que repetirlo", en: "to be tried again" }, failed: { es: "falló", en: "failed" },
};

const RULES: Rule[] = [
  // Download
  [/^inicio de '(.*)' \(AppID (\d+)\)$/, { en: (g, id) => `'${g}' started (AppID ${id})` }],
  [/^ya descargada; se retoma desde la descompresión$/, { en: () => "already downloaded; resuming from unpacking" }],
  [/^terminada; (\d+) bytes$/, { en: n => `finished; ${n} bytes` }],
  [/^descarga de (\d+) bytes \((\d+) ya en disco\); libre (\d+); (alcanza|no alcanza)$/, { en: (t, d, f, w) => `download of ${t} bytes (${d} already on disk); free ${f}; ${fits(w)}` }],
  [/^descargado (\d+) bytes; libre (\d+); (alcanza|no alcanza)$/, { en: (n, f, w) => `downloaded ${n} bytes; free ${f}; ${fits(w)}` }],
  [/^empieza$/, { en: () => "started" }],
  [/^terminada$/, { en: () => "finished" }],
  [/^sin comprimidos; archivos movidos$/, { en: () => "no archives; files moved" }],
  [/^(downloading|extracting|ready)$/, { es: s => ({ downloading: "descargando", extracting: "descomprimiendo", ready: "listo" })[s] ?? s }],
  // Analysis, installer, repair, import
  [/^empieza el análisis de la carpeta$/, { en: () => "folder analysis started" }],
  [/^estado=([^;]*)(?:; ejecutable=(.*))?$/, { en: (s, exe) => `status=${s}${exe ? `; executable=${exe}` : ""}` }],
  [/^listo; ejecutable (.*)$/, { en: exe => `done; executable ${exe}` }],
  [/^listo al actualizar la biblioteca; ejecutable ?(.*)$/, { en: exe => `ready when the library was updated; executable ${exe}` }],
  [/^ejecutando (.*) en silencio hacia (.*)$/, { en: (s, t) => `running ${s} silently into ${t}` }],
  [/^falló con código (-?\d+); (.*)$/, { en: (c, m) => `failed with code ${c}; ${m}` }],
  [/^movido desde (.*); el historial de antes no está disponible$/, { en: s => `moved from ${s}; the earlier history is not available` }],
  [/^carpeta adaptada al estándar actual(?:; el historial de descarga anterior no está disponible)?$/, { en: () => "folder adapted to the current layout; the earlier download history is not available" }],
  [/^descomprimir de cero: (.*)$/, { en: s => `unpack from scratch: ${s}` }],
  [/^copia comprimida duplicada eliminada: (.*) \((\d+) bytes\)$/, { en: (f, n) => `duplicate packed copy deleted: ${f} (${n} bytes)` }],
  [/^elegido por el jugador: (.*)$/, { en: f => `chosen by the player: ${f}` }],
  [/^identificado como AppID (\d+) \((.*)\); renombrando la carpeta a (.*)$/, { en: (id, n, f) => `identified as AppID ${id} (${n}); renaming the folder to ${f}` }],
  [/^error renombrando la carpeta: ya existe (.*)$/, { en: f => `error renaming the folder: ${f} already exists` }],
  // Check (verification)
  [/^empieza; se cierra antes el juego que quedó abierto$/, { en: () => "started; the game left open is closed first" }],
  [/^no se probó: se está comprimiendo o descomprimiendo$/, { en: () => "not tried: it is being compressed or unpacked" }],
  [/^no se probó: tiene compresión profunda$/, { en: () => "not tried: it has deep compression" }],
  [/^no se probó: el juego ya está abierto$/, { en: () => "not tried: the game is already open" }],
  [/^(corre|no corre): (.*?)( \([\d.]+ s\))?$/, { es: (v, d, s) => `${v}: ${say(d, "es")}${s}`, en: (v, d, s) => `${v === "corre" ? "runs" : "does not run"}: ${say(d, "en")}${s}` }],
  [/^sin detalle$/, { en: () => "no detail" }],
  [/^stayed open (\d+) s$/, { es: n => `siguió abierto ${n} s` }],
  [/^it closed by itself after (\d+) s$/, { es: n => `se cerró solo a los ${n} s` }],
  [/^no game process appeared in (\d+) s$/, { es: n => `no apareció ningún proceso del juego en ${n} s` }],
  [/^it did not stay open$/, { es: () => "no siguió abierto" }],
  // Play and options
  [/^solicitado$/, { en: () => "requested" }],
  [/^fix reaplicado: (.*)$/, { en: f => `fix applied again: ${f === "respaldo automático" ? "automatic backup" : f}` }],
  [/^el ejecutable elegido ya no está \((.*)\); se busca de nuevo$/, { en: f => `the chosen executable is gone (${f}); searching again` }],
  [/^lanzado como administrador: (.*)$/, { en: s => `launched as administrator: ${s}` }],
  [/^lanzado: (.*)$/, { en: s => `launched: ${s}` }],
  [/^(.*) falló al arrancar: código (-?\d+)$/, { en: (f, c) => `${f} failed to start: code ${c}` }],
  [/^(.*) mostró un diálogo de error \((.*)\); se descarta$/, { en: (f, m) => `${f} showed an error dialog (${m}); discarded` }],
  [/^ejecutable actualizado en las opciones: (.*)$/, { en: f => `executable updated in the options: ${f}` }],
  [/^play\.bat ya no servía; se rehízo para (.*)$/, { en: f => `play.bat no longer worked; rebuilt for ${f}` }],
  [/^(.*) pide permisos de administrador; se lanza como administrador$/, { en: f => `${f} asks for administrator rights; launching as administrator` }],
  [/^comando de ejecución: (.*)$/, { en: c => `run command: ${auto(c)}` }],
  [/^ejecutable: ([^;]*); argumentos: ([^;]*)(.*)$/, { en: (e, a, rest) => `executable: ${auto(e)}; arguments: ${auto(a)}${rest
    .replace("idioma: sin adaptar", "language: left as is").replace("idioma:", "language:").replace("administrador: sí", "administrator: yes").replace("administrador: no", "administrator: no")
    .replace("descomprimir el fix en cada inicio: sí", "unpack the fix on every start: yes").replace("descomprimir el fix en cada inicio: no", "unpack the fix on every start: no").replace("automático", "automatic")}` }],
  [/^idioma adaptado(: .*)?$/, { en: s => `language adapted${s}` }],
  [/^idioma original devuelto; queda sin adaptar$/, { en: () => "original language restored; left as is" }],
  [/^nada que arreglar$/, { en: () => "nothing to fix" }],
  [/^se guardó lo que lo hizo correr$/, { en: () => "what made it run was saved" }],
  [/^etiqueta: (.*)$/, { en: s => `label: ${auto(s)}` }],
  [/^error: (.*)$/, { en: s => `error: ${s === "falló" ? "failed" : say(s, "en")}` }],
  // Compression and moves
  [/^inicio: compresión \(de Windows, (\d+) hilos\)$/, { en: n => `started: Windows compression (${n} threads)` }],
  [/^inicio: compresión profunda \(7-Zip, (\d+) hilos\)$/, { en: n => `started: deep compression (7-Zip, ${n} threads)` }],
  [/^inicio: descompresión \((compresión profunda|compresión de Windows)\)$/, { en: k => `started: unpacking (${deep(k)})` }],
  [/^comprimido \(compresión de Windows, (\d+) hilos\): (.*) en (\d+) s$/, { en: (n, sizes, s) => `compressed (Windows compression, ${n} threads): ${sizes} in ${s} s` }],
  [/^compresión profunda \(7-Zip, (\d+) hilos\): (.*) en (\d+) s$/, { en: (n, sizes, s) => `deep compression (7-Zip, ${n} threads): ${sizes} in ${s} s` }],
  [/^compresión profunda no hecha: la muestra se reduce (\d+%) \(unos (.*) GB\)$/, { en: (p, g) => `deep compression not done: the sample shrinks ${p} (about ${g} GB)` }],
  [/^cancelado al (\d+) %: se descomprimió lo hecho$/, { en: p => `cancelled at ${p} %: what was done was unpacked` }],
  [/^cancelado al (\d+) %: se descartó el archivo a medias, el juego no se tocó$/, { en: p => `cancelled at ${p} %: the half-made file was dropped, the game was not touched` }],
  [/^descomprimido \((compresión profunda|compresión de Windows)\) en (\d+) s$/, { en: (k, s) => `unpacked (${deep(k)}) in ${s} s` }],
  [/^descompresión cancelada al (\d+) %: el juego sigue comprimido$/, { en: p => `unpacking cancelled at ${p} %: the game is still compressed` }],
  [/^falló: (.*)$/, { en: e => `failed: ${say(e, "en")}` }],
  [/^interrumpido al (\d+) % \(la app se cerró\): (\w+)$/, { es: (p, o) => `interrumpido al ${p} % (la app se cerró): ${OUTCOME[o]?.es ?? o}`, en: (p, o) => `interrupted at ${p} % (the app was closed): ${OUTCOME[o]?.en ?? o}` }],
  [/^moviendo a otro disco: (.*)$/, { en: d => `moving to another disk: ${d}` }],
  [/^cancelado: el juego sigue en su disco$/, { en: () => "cancelled: the game stays on its disk" }],
  [/^no se pudo mover: (.*)$/, { en: e => `could not move: ${say(e, "en")}` }],
  [/^movido desde (.*) en (\d+) s \((\d+) bytes\)$/, { en: (s, t, n) => `moved from ${s} in ${t} s (${n} bytes)` }],
  // Launch trace (the launcher's own logger)
  [/^Play requested$/, { es: () => "Se pidió jugar" }],
  [/^AppID (\d+): Play requested; folder=(.*); auto_installed=.*$/, { es: (id, f) => `AppID ${id}: se pidió jugar; carpeta=${f}` }],
  [/^AppID (\d+): thawed from deep freeze before play$/, { es: id => `AppID ${id}: descomprimido antes de jugar` }],
  [/^AppID (\d+): re-applying the fix archive before executable discovery; archive=(.*)$/, { es: (id, a) => `AppID ${id}: se vuelve a aplicar el fix antes de buscar el ejecutable; archivo=${a}` }],
  [/^AppID (\d+): fix re-apply disabled in the execution profile\/options$/, { es: id => `AppID ${id}: las opciones piden no volver a aplicar el fix` }],
  [/^AppID (\d+): applying optional execution profile; steps=(\d+)$/, { es: (id, n) => `AppID ${id}: se aplica el perfil de ejecución; pasos=${n}` }],
  [/^AppID (\d+): language settings left as they are.*$/, { es: id => `AppID ${id}: el idioma queda como está (elegido por el jugador)` }],
  [/^AppID (\d+): no (.*) files found in the game; .*$/, { es: (id, l) => `AppID ${id}: el juego no trae archivos en ${l}; el idioma queda como lo tiene su fix` }],
  [/^AppID (\d+): folder payload validated; existing launch preparation finished$/, { es: id => `AppID ${id}: carpeta revisada; el juego está listo para abrirse` }],
  [/^AppID (\d+): chosen executable (.*) not usable \((.*)\); searching the folder again$/, { es: (id, f, w) => `AppID ${id}: el ejecutable elegido ${f} no sirve (${w}); se busca de nuevo` }],
  [/^AppID (\d+): Windows accepted administrator launch; pid=(\d+); executable=(.*)$/, { es: (id, p, f) => `AppID ${id}: Windows aceptó abrirlo como administrador; pid=${p}; ejecutable=${f}` }],
  [/^AppID (\d+): launch accepted; pid=(\d+); executable=(.*); cwd=.*$/, { es: (id, p, f) => `AppID ${id}: juego abierto; pid=${p}; ejecutable=${f}` }],
  [/^Launcher (.*): (ok|not available) \((.*)\)$/, { es: (n, ok, w) => `Launcher ${n}: ${ok === "ok" ? "listo" : "no disponible"} (${w})` }],
  [/^Starting (.*) in the background: the game asks for it$/, { es: n => `Se abre ${n} en segundo plano: el juego lo pide` }],
  [/^Redistributable (.*) finished with code (-?\d+)$/, { es: (n, c) => `El redistribuible ${n} terminó con código ${c}` }],
  [/^Steam: signing out, then in to (.*)$/, { es: a => `Steam: se cierra la sesión y se entra con ${a}` }],
  [/^Steam: signed in as (.*)$/, { es: a => `Steam: sesión iniciada como ${a}` }],
  [/^Language restored from backup: (.*)$/, { es: f => `Idioma devuelto desde el respaldo: ${f}` }],
  [/^Language repair: (.*) -> (.*); original backup=(.*)$/, { es: (p, l) => `Idioma adaptado: ${p} -> ${l}` }],
  [/^Se probaran (\d+) ejecutables en orden: (.*)$/, { en: (n, l) => `${n} executables will be tried in order: ${l}` }],
  [/^Resolviendo ejecutable para carpeta: (.*), nombre: (.*)$/, { en: (f, n) => `Looking for the executable in ${f}, name ${n}` }],
  [/^Intentando ejecutar: (.*)$/, { en: s => `Trying to run: ${s}` }],
  [/^Ejecutable fallo rapido con codigo (-?\d+): (.*)$/, { en: (c, f) => `The executable failed at once with code ${c}: ${f}` }],
  [/^Se detecto un dialogo de error \((.*)\)\. Matando proceso y descartando: (.*)$/, { en: (m, f) => `An error dialog appeared (${m}). Closing the process and discarding: ${f}` }],
  [/^Ejecucion exitosa confirmada: (.*)$/, { en: f => `Confirmed running: ${f}` }],
  [/^Creado marcador \.gameaccess_exe y play\.bat para futuros lanzamientos\.$/, { en: () => "Saved .gameaccess_exe and play.bat for the next launches." }],
  [/^Error guardando marcador de exe: (.*)$/, { en: e => `Error saving the executable marker: ${e}` }],
  [/^Excepcion al intentar (.*)$/, { en: s => `Exception while trying ${s}` }],
  [/^Error general en run\(\): (.*)$/, { en: e => `General error in run(): ${e}` }],
];

/** One sentence in `locale`. */
export function say(text: string, locale: AppLocale = getAppLocale()): string {
  for (const [pattern, to] of RULES) {
    const found = pattern.exec(text);
    if (!found) continue;
    const write = to[locale];
    return write ? write(...found.slice(1).map(part => part ?? "")) : text;
  }
  return text;
}

/** The game log, line by line: "date | step | detail". */
export function localizeGameLog(log: string, locale: AppLocale = getAppLocale()): string {
  return (localizeLauncherText(log) ?? "").split("\n").map(line => {
    const [date, step, ...rest] = line.replace(/\r$/, "").split(" | ");
    if (!rest.length) return line;
    return [date, STEPS[step]?.[locale] ?? step, say(rest.join(" | "), locale)].join(" | ");
  }).join("\n");
}
