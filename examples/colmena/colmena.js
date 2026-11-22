/* ===========================================================================
   Colmena — plantilla «retro» para una colección de juegos
   ---------------------------------------------------------------------------
   NO es la navegación de la aplicación y NO la arma el usuario: es una de las
   plantillas que Game Access ofrece para ver una colección. El jugador la
   elige y, como mucho, le cambia la imagen de fondo de cada hexágono del aro
   —o le pone un MP4 liviano— y la acomoda de escala y posición, igual que ya
   se hace con las figuras de Escena. Nada más.

   Las celdas son HTML, no SVG. La versión anterior las dibujaba dentro de un
   <foreignObject> —el elemento estándar de SVG que permite meter HTML adentro
   de un dibujo— y Chromium dejaba de pintar su contenido cuando la colmena
   crecía: los íconos desaparecían aunque estuvieran bien dibujados. En HTML
   plano la imagen, el video, el parallax y el bloom salen solos.

   La versión que probaba esto como navegación de la app quedó en
   /navegacion.html.
=========================================================================== */

const S = 92;                        // radio del hexágono: centro → vértice
const W = Math.sqrt(3) * S;          // ancho de punta a punta
const ALTO = 2 * S;

/* Hexágonos de punta arriba: los vecinos de izquierda y derecha comparten un
   lado vertical, y las filas van corridas media celda. */
const centro = (q, r) => ({ x: W * (q + r / 2), y: 1.5 * S * r });
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
const distancia = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;

/* --------------------------------------------------------------------------
   La colección
   -------------------------------------------------------------------------- */
const ARTE = n => `./arte/arte${String(((n % 14) + 14) % 14).padStart(2, "0")}.jpg`;

const COLECCION = { nombre: "Mis juegos", icono: "corona" };

const GENEROS = [
  { id: "carreras", q: -1, r: 0, nombre: "Carreras", icono: "automovil",
    juegos: ["Redline 88", "Dust Rally", "Neon Circuit", "Pit Lane", "Grand Tour",
             "Drift City", "Apex Hour", "Tarmac", "Nitro Bay", "Hillclimb", "Slipstream"] },
  { id: "deportes", q: 0, r: -1, nombre: "Deportes", icono: "trofeo",
    juegos: ["Open Court", "Final Whistle", "Clubhouse", "Ringside", "Season Pass",
             "Backline", "Home Run", "Set Point"] },
  { id: "accion", q: 1, r: -1, nombre: "Acción", icono: "cohete",
    juegos: ["Ironsong", "Nine Lanterns", "Vermillion", "Northwatch", "Glasshouse",
             "Tallgrass", "Blacklight", "Crosscut", "Ember Run", "Last Signal", "Hardwire", "Coldspur"] },
  { id: "survival", q: 1, r: 0, nombre: "Survival", icono: "fantasma",
    juegos: ["Hollow Vale", "Pale Harbor", "Dust & Ember", "Saltwater", "Cindergarden",
             "The Long Quiet", "Frostline", "Driftwood", "Nightfall"] },
  { id: "rpg", q: 0, r: 1, nombre: "RPG", icono: "espadas",
    juegos: ["Emberfall", "Saint & Sinner", "The Ninth Road", "Moths", "Verdant",
             "Last Lantern", "Greyhollow", "Oathbound", "Tideglass", "Marrowind", "Palefire", "The Gilded"] },
  { id: "estrategia", q: -1, r: 1, nombre: "Estrategia", icono: "mapa",
    juegos: ["Ironclad", "Low Tide", "Meridian", "Siege Works", "Quiet War", "Cartograph", "Blockade"] },
];

/* Cada juego con su carátula. En la app saldrían del catálogo; acá se reparten
   las de prueba para ver cómo se acomodan recortadas al hexágono. */
let semilla = 0;
for (const g of GENEROS) {
  g.lista = g.juegos.map((titulo, i) => {
    semilla += 1;
    return { titulo, horas: `${3 + ((i * 7 + semilla * 5) % 90)} h`, arte: ARTE(semilla) };
  });
}

/* --------------------------------------------------------------------------
   Lo que el jugador puede tocar de la plantilla
   -------------------------------------------------------------------------- */
const AJUSTES = {
  tope: 10,          // juegos por género; la grilla no se extiende para siempre
  arte: true,        // imagen (o video) de fondo
  icono: true,       // el ícono dibujado encima
  rotulo: false,     // el nombre siempre visible, no sólo al apuntar
  parallax: true,
};

/* El fondo de cada hexágono del aro: lo único que el jugador cambia de verdad.
   Acepta una imagen o un MP4 liviano y se acomoda igual que las figuras de
   Escena: escala y corrimiento, para centrar lo que importa del dibujo. */
const FONDOS = { coleccion: { src: ARTE(9), escala: 1, x: 0, y: 0 } };
GENEROS.forEach((g, i) => { FONDOS[g.id] = { src: ARTE(i * 2), escala: 1, x: 0, y: 0 }; });

const LED = {
  densidad: 40, mascara: "alpha", revelado: 1200,
  modo: "scatter", reverso: true, saturacion: 1.3, brillo: 1.5,
};

/* --------------------------------------------------------------------------
   Construcción
   -------------------------------------------------------------------------- */
const mundo = document.getElementById("mundo");
const celdas = new Map();     // "q:r" → registro
const porGenero = new Map();
const clave = (q, r) => `${q}:${r}`;

function nuevaCelda(q, r, tipo) {
  const c = centro(q, r);
  const el = document.createElement("div");
  el.className = `celda celda--${tipo}`;
  el.style.cssText = `left:${c.x}px; top:${c.y}px; --ancho:${W}px; --alto:${ALTO}px; --grosor:2px;`;

  const trazo = document.createElement("div");
  trazo.className = "celda-trazo hexagono";
  const cuerpo = document.createElement("div");
  cuerpo.className = "celda-cuerpo hexagono";
  const tinte = document.createElement("div");
  tinte.className = "celda-tinte";
  const brillo = document.createElement("div");
  brillo.className = "celda-brillo";
  const rotulo = document.createElement("div");
  rotulo.className = "celda-rotulo";
  const dato = document.createElement("div");
  dato.className = "celda-dato";

  cuerpo.append(tinte, brillo);
  el.append(trazo, cuerpo, rotulo, dato);
  mundo.append(el);

  const reg = { q, r, c, el, cuerpo, rotulo, dato, tipo, arte: null, icono: null, led: null };
  el._celda = reg;
  celdas.set(clave(q, r), reg);
  return reg;
}

/* El arte de una celda: imagen o video, con su escala y su corrimiento. */
function ponerArte(reg, fuente) {
  reg.arte?.remove();
  reg.arte = null;
  if (!fuente?.src || !AJUSTES.arte) return;

  const esVideo = /\.(mp4|webm)$/i.test(fuente.src);
  const el = document.createElement(esVideo ? "video" : "img");
  el.className = "celda-arte";
  if (esVideo) Object.assign(el, { src: fuente.src, autoplay: true, loop: true, muted: true, playsInline: true });
  else el.src = fuente.src;
  reg.cuerpo.prepend(el);
  reg.arte = el;
  acomodarArte(reg, fuente);
}

function acomodarArte(reg, fuente) {
  if (!reg.arte) return;
  reg.arte.style.objectPosition = `${50 + (fuente.x ?? 0)}% ${50 + (fuente.y ?? 0)}%`;
  reg.arte.style.transform =
    `translate(calc(var(--par-x,0) * 1px), calc(var(--par-y,0) * 1px)) scale(${(1.05 * (fuente.escala ?? 1)).toFixed(3)})`;
}

function ponerIcono(reg, nombre) {
  reg.icono?.remove();
  reg.icono = null;
  if (!nombre || !AJUSTES.icono) return;
  // El dibujo se usa como máscara, no como imagen: así toma el color de la
  // plantilla, igual que GaIcon en la aplicación.
  const caja = document.createElement("div");
  caja.className = "celda-icono";
  caja.style.setProperty("--dibujo", `url("./iconos/${nombre}.png")`);
  reg.cuerpo.append(caja);
  reg.icono = caja;
}

/* La colmena: el centro, el aro de géneros y el relleno alrededor. */
const centroReg = nuevaCelda(0, 0, "centro");
centroReg.rotulo.textContent = COLECCION.nombre;
centroReg.el.classList.add("celda--toca");

for (const g of GENEROS) {
  const reg = nuevaCelda(g.q, g.r, "genero");
  reg.genero = g;
  reg.rotulo.textContent = g.nombre;
  reg.el.classList.add("celda--toca");
  porGenero.set(g.id, reg);
}

(function rellenar() {
  const vistas = new Set(celdas.keys());
  let frente = [...celdas.values()].map(h => [h.q, h.r]);
  for (let paso = 0; paso < 4; paso++) {
    const siguiente = [];
    for (const [q, r] of frente) {
      for (const [dq, dr] of DIRS) {
        const k = clave(q + dq, r + dr);
        if (vistas.has(k)) continue;
        vistas.add(k);
        nuevaCelda(q + dq, r + dr, "vacia");
        siguiente.push([q + dq, r + dr]);
      }
    }
    frente = siguiente;
  }
})();

/* La luz baja con la distancia al centro de la flor. */
const lejania = (q, r) => { const d = distancia(q, r); return d <= 1 ? 1 : d === 2 ? .42 : d === 3 ? .2 : .1; };
for (const reg of celdas.values()) {
  reg.el.style.setProperty("--lejania", lejania(reg.q, reg.r));
  reg.el.style.setProperty("--luz", reg.tipo === "vacia" ? .12 : .6);
}

function pintarTodo() {
  ponerArte(centroReg, FONDOS.coleccion);
  ponerIcono(centroReg, COLECCION.icono);
  centroReg.el.style.setProperty("--rotulo", 1);
  for (const g of GENEROS) {
    const reg = porGenero.get(g.id);
    ponerArte(reg, FONDOS[g.id]);
    ponerIcono(reg, g.icono);
    reg.dato.textContent = `${Math.min(g.lista.length, AJUSTES.tope)} juegos`;
    reg.el.style.setProperty("--rotulo", AJUSTES.rotulo ? 1 : 0);
  }
}
pintarTodo();

/* --------------------------------------------------------------------------
   La cámara
   -------------------------------------------------------------------------- */
const CAM = { cx: 0, cy: 0, k: 1 };
const vista = () => ({ w: innerWidth, h: innerHeight });

function pintarCamara() {
  const v = vista();
  mundo.style.transform =
    `translate(${(v.w / 2 - CAM.cx * CAM.k).toFixed(2)}px, ${(v.h / 2 - CAM.cy * CAM.k).toFixed(2)}px) scale(${CAM.k.toFixed(4)})`;
}

function caja(lista) {
  const xs = lista.map(h => h.c.x), ys = lista.map(h => h.c.y);
  const x = Math.min(...xs) - W / 2, y = Math.min(...ys) - S;
  return { x, y, w: Math.max(...xs) + W / 2 - x, h: Math.max(...ys) + S - y };
}

function destino(lista, margen) {
  const b = caja(lista), v = vista();
  const k = Math.min(v.w / (b.w + margen * 2), v.h / (b.h + margen * 2));
  return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, k };
}

function encuadrar(lista, margen, tl = null, pos = 0, dur = .85) {
  const tween = { ...destino(lista, margen), duration: dur, ease: "power3.inOut", onUpdate: pintarCamara };
  if (tl) tl.to(CAM, tween, pos); else gsap.to(CAM, tween);
}

const reposo = () => [...celdas.values()].filter(h => distancia(h.q, h.r) <= 2);

/* --------------------------------------------------------------------------
   Abrir un género
   -------------------------------------------------------------------------- */
/* Las celdas se eligen saliendo del género hacia afuera: cerca de él y en la
   dirección que se aleja del centro. Tantas como juegos, hasta el tope. */
function celdasPara(reg, cuantas) {
  const vx = reg.c.x, vy = reg.c.y, norma = Math.hypot(vx, vy) || 1;
  return [...celdas.values()]
    .filter(h => h.tipo === "vacia")
    .map(h => {
      const dx = h.c.x - reg.c.x, dy = h.c.y - reg.c.y;
      const dist = Math.hypot(dx, dy) || 1;
      return { h, puntaje: dist / S - ((dx * vx + dy * vy) / (dist * norma)) * 2.2 };
    })
    .sort((a, b) => a.puntaje - b.puntaje)
    .slice(0, cuantas)
    .map(x => x.h);
}

/* Encender o apagar celdas, escalonadas: tic, tic, tic. */
function luz(tl, lista, hasta, desde = 0, paso = .06, dur = .22) {
  lista.forEach((h, i) => {
    const estado = { v: parseFloat(h.el.style.getPropertyValue("--luz")) || 0 };
    tl.to(estado, {
      v: hasta, duration: dur,
      onUpdate: () => h.el.style.setProperty("--luz", estado.v.toFixed(3)),
    }, desde + i * paso);
  });
}

let abierto = null, linea = null;

function abrirGenero(reg) {
  const g = reg.genero;
  if (abierto?.genero === g) { irAReposo(); return; }
  cerrarGenero(false);

  const juegos = g.lista.slice(0, AJUSTES.tope);
  const usadas = celdasPara(reg, juegos.length);
  abierto = { genero: g, reg, usadas };
  reg.el.classList.add("es-abierto");

  usadas.forEach((h, i) => {
    const juego = juegos[i];
    h.juego = juego;
    h.el.classList.add("celda--toca");
    h.el.style.setProperty("--lejania", 1);
    h.el.style.setProperty("--luz", 0);
    h.rotulo.textContent = juego.titulo;
    h.dato.textContent = juego.horas;
    h.el.style.setProperty("--rotulo", AJUSTES.rotulo ? 1 : 0);
    ponerArte(h, { src: juego.arte, escala: 1, x: 0, y: 0 });
  });

  linea?.kill();
  linea = gsap.timeline({ defaults: { ease: "power2.out" } });
  linea.call(() => reg.led?.pulse?.(), null, 0);
  encuadrar([...reposo(), ...usadas], 14, linea, 0, .85);
  luz(linea, usadas, .62, .1, .06);

  migas([COLECCION.nombre, g.nombre]);
}

function cerrarGenero(animado = true) {
  const previo = abierto;
  if (!previo) return;
  abierto = null;
  linea?.kill(); linea = null;

  const limpiar = () => {
    previo.reg.el.classList.remove("es-abierto");
    for (const h of previo.usadas) {
      h.juego = null;
      h.el.classList.remove("celda--toca");
      h.rotulo.textContent = ""; h.dato.textContent = "";
      h.arte?.remove(); h.arte = null;
      h.el.style.setProperty("--luz", .12);
      h.el.style.setProperty("--lejania", lejania(h.q, h.r));
    }
  };

  if (!animado) { limpiar(); return; }
  const salida = gsap.timeline({ onComplete: limpiar, defaults: { ease: "power2.in" } });
  luz(salida, previo.usadas, 0, 0, .03, .16);
}

/* --------------------------------------------------------------------------
   Estados
   -------------------------------------------------------------------------- */
const ruta = document.getElementById("ruta");

function migas(partes) {
  ruta.innerHTML = partes.map((p, i) => i === partes.length - 1 ? `<b>${p}</b>` : p).join(" · ");
  document.body.classList.toggle("hay-vuelta", partes.length > 1);
}

function irAReposo() {
  cancelar(false);
  cerrarGenero();
  /* Volver desde el juego: la secuencia de inicio apagó todas las celdas y
     oscureció la pantalla, así que hay que devolverlas antes de encuadrar. */
  /* El desenfoque se saca siempre: al confirmar, `iniciar` deja la elección en
     nulo y entonces `cancelar` no tiene a quién limpiar. */
  for (const h of celdas.values()) {
    h.el.classList.remove("es-lejos", "es-elegida");
    h.confirma?.remove(); h.confirma = null;
  }
  const jugando = document.getElementById("jugando");
  if (parseFloat(getComputedStyle(jugando).opacity) > 0) {
    gsap.to(jugando, { opacity: 0, duration: .4, ease: "power2.inOut" });
    gsap.to([...celdas.values()].map(h => h.el), { opacity: 1, duration: .5, ease: "power2.out", clearProps: "opacity" });
  }
  encuadrar(reposo(), 10);
  migas([COLECCION.nombre]);
}


/* Elegir un juego no abre otra pantalla: la confirmación pasa DENTRO de su
   propio hexágono. El resto de la colmena se va de foco, la celda elegida se
   queda nítida y adelante, y los dos símbolos entran con su propio tiempo.
   Nada aparece de golpe: todo es transición. */
let eligiendo = null, lineaElegir = null;

function confirmar(h) {
  if (!h.juego || eligiendo === h) return;
  cancelar(false);
  eligiendo = h;

  for (const otra of celdas.values()) if (otra !== h) otra.el.classList.add("es-lejos");
  h.el.classList.add("es-elegida");

  const caja = document.createElement("div");
  caja.className = "celda-confirma";
  caja.innerHTML = `
    <div class="confirma-titulo">Iniciar</div>
    <div class="confirma-juego">${h.juego.titulo}</div>
    <div class="confirma-botones">
      <button class="confirma-boton si" type="button" title="Iniciar">✓</button>
      <button class="confirma-boton no" type="button" title="Cancelar">✕</button>
    </div>`;
  h.cuerpo.append(caja);
  h.confirma = caja;

  caja.querySelector(".si").addEventListener("click", e => { e.stopPropagation(); iniciar(h); });
  caja.querySelector(".no").addEventListener("click", e => { e.stopPropagation(); cancelar(); });

  lineaElegir?.kill();
  lineaElegir = gsap.timeline({ defaults: { ease: "power2.out" } });
  // Se acerca, pero sin comerse la silueta: el hexágono tiene que seguir
  // leyéndose como una celda de la colmena, no como una pantalla cualquiera.
  encuadrar([h], S * 1.15, lineaElegir, 0, .7);
  lineaElegir.to(caja, { opacity: 1, duration: .35 }, .1);
  lineaElegir.from(caja.querySelector(".confirma-titulo"),
    { y: 14, opacity: 0, duration: .35 }, .2);
  lineaElegir.from(caja.querySelector(".confirma-juego"),
    { y: 10, opacity: 0, duration: .3 }, .28);
  lineaElegir.from(caja.querySelectorAll(".confirma-boton"),
    { scale: .4, opacity: 0, y: 14, duration: .45, stagger: .1, ease: "back.out(2.2)" }, .36);

  migas([COLECCION.nombre, abierto?.genero.nombre, h.juego.titulo, "Iniciar"].filter(Boolean));
}

function cancelar(animado = true) {
  const h = eligiendo;
  if (!h) return;
  eligiendo = null;
  lineaElegir?.kill(); lineaElegir = null;

  const limpiar = () => {
    h.confirma?.remove(); h.confirma = null;
    h.el.classList.remove("es-elegida");
    for (const otra of celdas.values()) otra.el.classList.remove("es-lejos");
  };

  if (!animado) { limpiar(); return; }
  const salida = gsap.timeline({ onComplete: limpiar, defaults: { ease: "power2.in" } });
  salida.to(h.confirma.querySelectorAll(".confirma-boton"),
    { scale: .5, opacity: 0, duration: .2, stagger: .05 }, 0);
  salida.to(h.confirma, { opacity: 0, duration: .25 }, .1);
  if (abierto) encuadrar([...reposo(), ...abierto.usadas], 14, salida, 0, .7);
}

/* Confirmar: la cámara entra en el hexágono mientras todo lo demás se apaga, y
   al final el juego se queda con el foco. */
function iniciar(h) {
  const titulo = h.juego.titulo;
  lineaElegir?.kill();
  const jugando = document.getElementById("jugando");
  document.getElementById("jugando-titulo").textContent = titulo;

  const linea = gsap.timeline({ defaults: { ease: "power2.inOut" } });
  linea.to(h.confirma, { opacity: 0, duration: .25 }, 0);
  encuadrar([h], -S * 1.25, linea, 0, .9);
  linea.to([...celdas.values()].filter(o => o !== h).map(o => o.el),
    { opacity: 0, duration: .5 }, .1);
  linea.to(h.el, { opacity: 0, duration: .4 }, .55);
  linea.to(jugando, { opacity: 1, duration: .5 }, .5);
  linea.call(() => { eligiendo = null; }, null, .9);

  migas([COLECCION.nombre, titulo]);
}

function atras() {
  if (eligiendo) {
    cancelar();
    if (abierto) migas([COLECCION.nombre, abierto.genero.nombre]);
    return;
  }
  irAReposo();
}

/* --------------------------------------------------------------------------
   Puntero y teclado
   -------------------------------------------------------------------------- */
mundo.addEventListener("click", e => {
  const el = e.target.closest(".celda");
  const reg = el?._celda;
  if (!reg) return;
  if (reg.tipo === "centro") { irAReposo(); return; }
  if (reg.tipo === "genero") { abrirGenero(reg); return; }
  if (reg.juego) confirmar(reg);
});

/* El parallax: el arte de cada celda se corre un poco al mover el puntero, en
   sentido contrario, y el reflejo acompaña. Son dos variables por celda. */
addEventListener("pointermove", e => {
  if (!AJUSTES.parallax) return;
  const v = vista();
  const px = (e.clientX / v.w - .5) * 2, py = (e.clientY / v.h - .5) * 2;
  for (const h of celdas.values()) {
    if (!h.arte) continue;
    h.el.style.setProperty("--par-x", (-px * 9).toFixed(2));
    h.el.style.setProperty("--par-y", (-py * 9).toFixed(2));
  }
}, { passive: true });

addEventListener("keydown", e => {
  if (e.key === "Escape") atras();
  if (e.key === "Home") irAReposo();
});
document.getElementById("volver").addEventListener("click", atras);
addEventListener("resize", () => {
  Object.assign(CAM, destino(abierto ? [...reposo(), ...abierto.usadas] : reposo(), 10));
  pintarCamara();
});

/* --------------------------------------------------------------------------
   El panel de configuración
   -------------------------------------------------------------------------- */
const $ = id => document.getElementById(id);
const rehacer = () => { if (abierto) { const reg = abierto.reg; cerrarGenero(false); abrirGenero(reg); } };

$("abrir-ajustes").addEventListener("click", () => document.body.classList.toggle("con-ajustes"));

$("tope").value = String(AJUSTES.tope);
$("tope").addEventListener("input", e => {
  AJUSTES.tope = Math.max(1, Math.min(12, Number(e.target.value) || 1));
  pintarTodo(); rehacer();
});

for (const [id, campo] of [["op-arte", "arte"], ["op-icono", "icono"], ["op-rotulo", "rotulo"], ["op-parallax", "parallax"]]) {
  const caja = $(id);
  caja.checked = AJUSTES[campo];
  caja.addEventListener("change", () => { AJUSTES[campo] = caja.checked; pintarTodo(); rehacer(); });
}

/* El fondo de cada hexágono del aro: una imagen o un MP4 liviano, con escala y
   corrimiento para centrar lo que importa. */
const panelFondos = $("fondos-genero");
for (const g of [{ id: "coleccion", nombre: COLECCION.nombre }, ...GENEROS]) {
  const regDe = () => (g.id === "coleccion" ? centroReg : porGenero.get(g.id));

  const fila = document.createElement("div");
  fila.className = "fila";
  fila.innerHTML = `<span class="nombre">${g.nombre}</span>`;
  const elegir = document.createElement("select");
  for (let i = 0; i < 14; i++) {
    const op = document.createElement("option");
    op.value = ARTE(i); op.textContent = `Fondo ${i + 1}`;
    elegir.append(op);
  }
  elegir.value = FONDOS[g.id].src;
  elegir.addEventListener("change", () => { FONDOS[g.id].src = elegir.value; ponerArte(regDe(), FONDOS[g.id]); });
  fila.append(elegir);

  const ajuste = document.createElement("div");
  ajuste.className = "fila";
  ajuste.innerHTML = `<span class="nombre"></span>`;
  for (const [campo, min, max, paso] of [["escala", .6, 2, .02], ["x", -40, 40, 1], ["y", -40, 40, 1]]) {
    const rango = document.createElement("input");
    rango.type = "range";
    rango.min = String(min); rango.max = String(max); rango.step = String(paso);
    rango.value = String(FONDOS[g.id][campo]);
    rango.title = campo === "escala" ? "Escala" : `Corrimiento ${campo.toUpperCase()}`;
    rango.style.flex = "1";
    rango.addEventListener("input", () => {
      FONDOS[g.id][campo] = Number(rango.value);
      acomodarArte(regDe(), FONDOS[g.id]);
    });
    ajuste.append(rango);
  }

  panelFondos.append(fila, ajuste);
}

/* --------------------------------------------------------------------------
   Arranque
   -------------------------------------------------------------------------- */
Object.assign(CAM, destino(reposo(), 10));
pintarCamara();
migas([COLECCION.nombre]);
