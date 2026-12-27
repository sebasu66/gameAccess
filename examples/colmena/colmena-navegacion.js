/* ===========================================================================
   Colmena — prototipo de navegación hexagonal
   ---------------------------------------------------------------------------
   La grilla ya no esconde los subítems hasta el hover: está **toda a la vista**,
   con dos niveles de luz. Los nodos principales tienen su degradé encendido;
   los secundarios cuelgan de su padre, apagados —sin luz, pero accesibles
   directo desde acá—. Eso es lo que hace que la colmena tenga sentido como
   grilla y no como un menú que hay que descubrir.

   Cuatro estados, una sola cámara:
     colmena · la grilla, en el nivel donde estemos
     mirada  · un clic acerca y explica qué hay adentro, ANTES de entrar
     colmena hija · un nodo con colecciones abre otra colmena más adentro
     vista   · se atraviesa el hexágono y aparece el contenido; la interfaz se
               repliega a las esquinas, en hexágonos, y queda el camino de vuelta
=========================================================================== */

const S = 104;                      // radio del hexágono: centro → vértice
const W = Math.sqrt(3) * S;         // ancho de punta a punta
const VB = { w: 1440, h: 900 };
const NS = "http://www.w3.org/2000/svg";

/* Hexágonos de punta arriba: los vecinos de izquierda y derecha comparten un
   lado vertical, y las filas de arriba y abajo van corridas media celda. Ese
   corrimiento es el entrelazado del patrón. */
const centro = (q, r, o) => ({ x: o.x + W * (q + r / 2), y: o.y + 1.5 * S * r });
const vertices = (c, s = S) => Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 90);
  return `${(c.x + s * Math.cos(a)).toFixed(2)},${(c.y + s * Math.sin(a)).toFixed(2)}`;
}).join(" ");

const DEGRADES = {
  inicio:    ["#88c1ff", "#00a8c2"],
  perfil:    ["#c9b6ff", "#7b5cff"],
  juegos:    ["#ff6c51", "#cd2a9b"],
  libreria:  ["#ffb347", "#ff4e7a"],
  tienda:    ["#fdda60", "#ff864b"],
  ajustes:   ["#5affd2", "#a2c31c"],
};

/* ---------------------------------------------------------------------------
   Nivel 1 — la colmena raíz, organizada por propósito y no por módulo.
   Juegos va al centro y es el que más luz tiene: es a lo que se viene.
   Los secundarios se colocan tocando a su padre, nunca sueltos.
--------------------------------------------------------------------------- */
const RAIZ = {
  id: "raiz",
  origen: { x: 360, y: 450 },
  nodos: [
    /* El corazón del aro: no se entra, es el logo y el camino de vuelta. */
    { id: "ga", q: 0, r: 0, rango: "centro", nombre: "Game Access", color: "juegos" },

    /* Los seis del aro. Sus secciones NO se muestran todo el tiempo: viven en el
       abanico que se abre hacia afuera cuando se los apunta. */
    { id: "inicio", q: -1, r: 0, rango: "principal", nombre: "Inicio", color: "inicio",
      resumen: "Qué es Game Access y cómo se usa.",
      dentro: ["Instrucciones", "Soporte", "Contacto", "Ayuda"] },

    { id: "perfil", q: 0, r: -1, rango: "principal", nombre: "Perfil", color: "perfil",
      resumen: "Tu cuenta y lo que afina las sugerencias.",
      dentro: ["Mi cuenta", "Suscripción", "Perfil de gustos"] },

    { id: "juegos", q: 1, r: -1, rango: "principal", destacado: true, nombre: "Juegos", color: "juegos",
      resumen: "A lo que se viene: elegir y jugar.",
      dentro: ["Colecciones", "Todo", "Recientes", "Favoritos"], hija: "colecciones" },

    { id: "libreria", q: 1, r: 0, rango: "principal", nombre: "Librería", color: "libreria",
      resumen: "Lo que tenés, con su orden y su peso.",
      dentro: ["Grilla", "Descargas", "Espacio", "Filtros", "Orden"] },

    { id: "tienda", q: 0, r: 1, rango: "principal", nombre: "Tienda", color: "tienda",
      resumen: "Lo que todavía no tenés.",
      dentro: ["Explorar", "Sugerencias", "Búsqueda", "Estrenos", "Ofertas"] },

    { id: "ajustes", q: -1, r: 1, rango: "principal", nombre: "Ajustes", color: "ajustes",
      resumen: "Cómo se comporta la aplicación.",
      dentro: ["General", "Apariencia", "Integraciones", "Parental", "Descargas"] },
  ],
};

/* ---------------------------------------------------------------------------
   Nivel 2 — la colmena de colecciones que vive adentro de Juegos.
   Va más abajo en el mismo lienzo: la cámara VIAJA hasta ahí, así se entiende
   que es un lugar más adentro de la colmena y no otra pantalla.
--------------------------------------------------------------------------- */
const COLECCIONES = {
  id: "colecciones",
  padre: "juegos",
  origen: { x: 700, y: 2250 },
  nodos: [
    { id: "general", q: 0, r: 0, rango: "principal", destacado: true, nombre: "Todo", color: "juegos",
      resumen: "La vista general: todos tus juegos, sin recortar por colección.", dentro: ["Todos", "Recientes", "Favoritos"] },
    { id: "carreras", q: 0, r: -1, rango: "principal", nombre: "Carreras", color: "tienda",
      resumen: "Velocidad. Cada colección se viste con su propio tema.", dentro: ["Circuito", "Rally", "Arcade"] },
    { id: "deportes", q: 1, r: -1, rango: "principal", nombre: "Deportes", color: "ajustes",
      resumen: "Pelota, cancha y temporada.", dentro: ["Fútbol", "NBA", "Otros"] },
    { id: "survival", q: 1, r: 0, rango: "principal", nombre: "Survival", color: "libreria",
      resumen: "Aguantar, construir y volver a empezar.", dentro: ["Craft", "Horror", "Coop"] },
    { id: "rpg", q: 0, r: 1, rango: "principal", nombre: "RPG", color: "perfil",
      resumen: "Historias largas y fichas de personaje.", dentro: ["Acción", "Por turnos", "Mundo abierto"] },
    { id: "estrategia", q: -1, r: 1, rango: "principal", nombre: "Estrategia", color: "inicio",
      resumen: "Pensar antes de mover.", dentro: ["Tiempo real", "Por turnos", "4X"] },
  ],
};

const COLMENAS = { raiz: RAIZ, colecciones: COLECCIONES };

/* El ícono de cada nodo, del set de Seba. Va de fondo de la flor, dibujado como
   matriz de LED por el componente <icono-led> que escribió Codex. Es el preset
   «retro»: más adelante puede haber otros, cambiando sólo esta capa. */
const ICONOS = {
  inicio: "inicio", perfil: "usuario", juegos: "joystick",
  libreria: "libros", tienda: "tienda", ajustes: "ajustes",
};
/* Preset «retro». `scatter` solo dispersa los LED y termina apagado
   (`endsBlank` en el componente); con `reverse` hace el camino inverso y el
   dibujo se arma. `gradual` sería la carga normal, más tranquila. */
const LED = {
  densidad: 54,          // LEDs sobre el lado corto: más resolución, dibujo más fino
  mascara: "alpha",
  revelado: 1400,
  modo: "scatter", reverso: true,
  saturacion: 1.3, brillo: 1.45,   // 0–2, el componente toma 1 por defecto
};

/* Cuando Seba pase las imágenes o los videos: la ruta va acá, por id de nodo.
   .mp4 / .webm entran como video; cualquier otra cosa, como imagen. */
const MEDIA = {};

/* ---------------------------------------------------------------------------
   Construcción
--------------------------------------------------------------------------- */
const cielo = document.getElementById("cielo");
const camara = document.getElementById("camara");
const defs = cielo.querySelector("defs");
const hexes = new Map();            // `${colmena}:${q}:${r}` → registro
const porId = new Map();            // id de nodo → registro

const crear = (tag, atributos = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  return el;
};

/* La viñeta de la flor: transparente en el medio y oscura en los bordes. Es lo
   que hace que las siete celdas se lean como UNA forma y no como siete. */
(function vineta() {
  const g = crear("radialGradient", { id: "vineta", cx: ".5", cy: ".5", r: ".62" });
  g.append(crear("stop", { offset: "0", "stop-color": "#000", "stop-opacity": "0" }));
  g.append(crear("stop", { offset: ".58", "stop-color": "#000", "stop-opacity": ".1" }));
  g.append(crear("stop", { offset: "1", "stop-color": "#000", "stop-opacity": ".78" }));
  defs.append(g);
})();

for (const [id, par] of Object.entries(DEGRADES)) {
  const grad = crear("linearGradient", { id: `g-${id}`, x1: "0", y1: "0", x2: "1", y2: "1" });
  grad.append(crear("stop", { offset: "0", "stop-color": par[0] }));
  grad.append(crear("stop", { offset: "1", "stop-color": par[1] }));
  defs.append(grad);
}

let serie = 0;

function armarHex(colmena, q, r, nodo) {
  const c = centro(q, r, colmena.origen);
  const pts = vertices(c);
  const tipo = nodo ? nodo.rango : "vacio";

  const g = crear("g", { class: `hex hex--${tipo}` });
  if (nodo?.destacado) g.classList.add("es-destacado");

  const idClip = `clip${serie++}`;
  const clip = crear("clipPath", { id: idClip });
  clip.append(crear("polygon", { points: pts }));
  defs.append(clip);

  const dentro = crear("g", { "clip-path": `url(#${idClip})` });
  let registroLed = null;

  // Relleno de medios, si lo hay: va por debajo del glow, recortado a la silueta.
  const url = nodo && MEDIA[nodo.id];
  if (url) {
    const caja = { x: c.x - W / 2, y: c.y - S, w: W, h: S * 2 };
    if (/\.(mp4|webm)$/i.test(url)) {
      const fo = crear("foreignObject", { x: caja.x, y: caja.y, width: caja.w, height: caja.h });
      const v = document.createElement("video");
      Object.assign(v, { src: url, autoplay: true, loop: true, muted: true, playsInline: true });
      v.style.cssText = "width:100%;height:100%;object-fit:cover;opacity:.5";
      fo.append(v);
      dentro.append(fo);
    } else {
      dentro.append(crear("image", {
        href: url, x: caja.x, y: caja.y, width: caja.w, height: caja.h,
        preserveAspectRatio: "xMidYMid slice", opacity: ".5",
      }));
    }
  } else if (nodo && ICONOS[nodo.id]) {
    /* El fondo del hexágono: el ícono del modo dibujado como matriz de LED por
       el componente de Codex, recortado a la silueta del propio hexágono. */
    /* El dibujo va chico y centrado, bien despegado del borde de arriba: el
       hexágono llega hasta −S y el recuadro arranca en −0,60·S. El nombre va
       debajo, así no se pisan. El grupo existe para poder escalar el dibujo en
       el hover sin mover nada más. */
    const arte = crear("g", { class: "hex-arte" });
    const fo = crear("foreignObject", {
      x: c.x - W * 0.35, y: c.y - S * 0.60, width: W * 0.70, height: S * 0.88,
    });
    const led = document.createElement("icono-led");
    led.setAttribute("src", `./iconos/${ICONOS[nodo.id]}.png`);
    led.setAttribute("alt", nodo.nombre);
    led.setAttribute("density", String(LED.densidad));
    led.setAttribute("mask", LED.mascara);
    led.setAttribute("color", DEGRADES[nodo.color][0]);
    led.setAttribute("reveal-ms", String(LED.revelado));
    led.setAttribute("reveal-mode", LED.modo);
    led.setAttribute("saturation", String(LED.saturacion));
    led.setAttribute("brightness", String(LED.brillo));
    if (LED.reverso) led.setAttribute("reverse", "");
    led.style.cssText = "display:block;width:100%;height:100%;opacity:.86";
    fo.append(led);
    arte.append(fo);
    dentro.append(arte);
    registroLed = led;
  }

  dentro.append(crear("polygon", { class: "hex-glow", points: pts }));
  g.append(dentro);
  // El riel: la tira apagada. Encima van los segmentos encendidos. Las dos
  // capas juntas son lo que se lee como LED y no como un contorno dibujado.
  g.append(crear("polygon", { class: "hex-riel", points: pts }));
  g.append(crear("polygon", { class: "hex-borde", points: pts }));
  g.append(crear("polygon", { class: "hex-hit", points: pts }));

  /* La luz se va apagando desde el centro del aro hacia los extremos. Es una
     sola variable por celda; el resto del estilo la multiplica solo. */
  const lejos_ = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  g.style.setProperty("--lejania", lejos_ <= 1 ? 1 : lejos_ === 2 ? .5 : lejos_ === 3 ? .22 : .1);

  if (nodo && nodo.rango === "centro") {
    g.style.setProperty("--trazo", `url(#g-${nodo.color})`);
    g.append(logoGA(c));
  } else if (nodo) {
    g.style.setProperty("--trazo", `url(#g-${nodo.color})`);

    // Con ícono de fondo el rótulo baja; sin él, va centrado como siempre.
    const conIcono = !!ICONOS[nodo.id];
    const t = crear("text", { class: "t-nombre", x: c.x, y: c.y + (conIcono ? S * 0.56 : 4) });
    t.textContent = nodo.nombre;
    g.append(t);

    // El contador de lo que hay adentro, para que el hexágono no esté mudo.
    const cuantos = nodo.hija ? COLMENAS[nodo.hija].nodos.length : (nodo.dentro?.length ?? 0);
    const d = crear("text", { class: "t-pie", x: c.x, y: c.y + (conIcono ? S * 0.78 : 28) });
    d.textContent = nodo.hija ? `${cuantos} colecciones` : `${cuantos} vistas`;
    g.append(d);
  }

  camara.append(g);
  const registro = { g, q, r, c, nodo, colmena, tipo, led: registroLed };
  hexes.set(`${colmena.id}:${q}:${r}`, registro);
  if (nodo) porId.set(nodo.id, registro);
  return registro;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];

/* Los vacíos no se escriben a mano: se derivan de dónde cayeron los nodos, así
   el patrón cierra solo por más que se muevan las piezas. */
function vaciosAlrededor(ocupadas, pasos = 2) {
  const vistas = new Set(ocupadas.map(([q, r]) => `${q}:${r}`));
  const fuera = new Map();
  let frente = ocupadas;
  for (let p = 0; p < pasos; p++) {
    const siguiente = [];
    for (const [q, r] of frente) {
      for (const [dq, dr] of DIRS) {
        const celda = [q + dq, r + dr], k = `${celda[0]}:${celda[1]}`;
        if (vistas.has(k)) continue;
        vistas.add(k); fuera.set(k, { q: celda[0], r: celda[1], paso: p + 1 }); siguiente.push(celda);
      }
    }
    frente = siguiente;
  }
  return [...fuera.values()];
}

for (const colmena of Object.values(COLMENAS)) {
  const ocupadas = colmena.nodos.map(n => [n.q, n.r]);
  for (const v of vaciosAlrededor(ocupadas, 2)) armarHex(colmena, v.q, v.r, null).paso = v.paso;
  for (const nodo of colmena.nodos) armarHex(colmena, nodo.q, nodo.r, nodo).paso = 0;
  numerar(colmena);
}

/* Cada celda lleva su número, incluidas las del abanico, que son las que más
   se van a querer nombrar. Así se puede decir «poné
   Juegos en el 14» sin dibujar nada. El orden es de lectura, fila por fila de
   arriba hacia abajo y de izquierda a derecha, así que es estable mientras no
   se agreguen celdas en el medio. La raíz va con números pelados; la colmena
   de colecciones, con C adelante, para que no se confundan. */
function numerar(colmena) {
  const prefijo = colmena.id === "raiz" ? "" : "C";
  const celdas = [...hexes.values()]
    .filter(h => h.colmena === colmena && h.paso <= 2)
    .sort((a, b) => a.r - b.r || (a.q + a.r / 2) - (b.q + b.r / 2));
  celdas.forEach((h, i) => {
    h.numero = `${prefijo}${i + 1}`;
    const t = crear("text", { class: "t-numero", x: h.c.x, y: h.c.y - S * 0.56 });
    t.textContent = h.numero;
    h.g.append(t);
  });
}

/* La colmena lejana: más grande, desenfocada y a media luz. No se navega ni
   tiene que calzar con la de adelante; está para que la cámara tenga contra qué
   moverse y la escena se lea con fondo. */
const lejos = document.getElementById("lejos");
(function sembrarLejos() {
  const SL = S * 2.6, WL = Math.sqrt(3) * SL;
  for (const colmena of Object.values(COLMENAS)) {
    const o = { x: colmena.origen.x + 70, y: colmena.origen.y - 50 };
    for (let r = -3; r <= 3; r++) {
      for (let q = -3; q <= 4; q++) {
        lejos.append(crear("polygon", {
          points: vertices({ x: o.x + WL * (q + r / 2), y: o.y + 1.5 * SL * r }, SL),
        }));
      }
    }
  }
})();

/* El logo del centro: plano a propósito —esto es una pantalla LCD, no un
   objeto con volumen—. La única animación es una chispa que recorre el
   contorno interno, que es lo que hace que se lea como encendido. */
function logoGA(c) {
  const g = crear("g", { class: "logo" });
  const pts = vertices(c, S * 0.52);
  g.append(crear("polygon", { class: "logo-aro", points: pts }));
  g.append(crear("polygon", { class: "logo-chispa", points: pts }));
  const a = crear("text", { class: "logo-palabra", x: c.x, y: c.y - 4 });
  a.textContent = "GAME";
  const b = crear("text", { class: "logo-palabra", x: c.x, y: c.y + 22 });
  b.textContent = "ACCESS";
  g.append(a, b);
  return g;
}

/* ---------------------------------------------------------------------------
   La cámara
--------------------------------------------------------------------------- */
function caja(lista) {
  const xs = lista.map(h => h.c.x), ys = lista.map(h => h.c.y);
  const x = Math.min(...xs) - W / 2, y = Math.min(...ys) - S;
  return { x, y, w: Math.max(...xs) + W / 2 - x, h: Math.max(...ys) + S - y };
}

/* La cámara es un estado —dónde mira y cuánto acerca— y GSAP lo interpola.
   Guardar el centro y la escala, y no la matriz ya resuelta, es lo que permite
   que la capa lejana se derive en cada cuadro y el parallax no se desarme. */
const CAM = { cx: VB.w / 2, cy: VB.h / 2, k: 1, sesgo: 0 };

function pintarCamara() {
  const { cx, cy, k, sesgo } = CAM;
  camara.style.transform =
    `translate(${(VB.w / 2 - cx * k + sesgo).toFixed(2)}px, ${(VB.h / 2 - cy * k).toFixed(2)}px) scale(${k.toFixed(4)})`;
  const kf = k * 0.84;   // el fondo recorre menos: esa diferencia es la profundidad
  lejos.style.transform =
    `translate(${(VB.w / 2 - cx * kf + sesgo * 0.84).toFixed(2)}px, ${(VB.h / 2 - cy * kf).toFixed(2)}px) scale(${kf.toFixed(4)})`;
}

function destinoCamara(lista, margen, sesgoX = 0) {
  const b = caja(lista);
  const k = Math.min(VB.w / (b.w + margen * 2), VB.h / (b.h + margen * 2));
  return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, k, sesgo: sesgoX };
}

/* Con `tl` el movimiento entra en esa timeline, en la posición `pos`; sin ella
   va suelto. `plantar` lo deja puesto sin animar, para el primer cuadro. */
function encuadrar(lista, margen, sesgoX = 0, tl = null, pos = 0, dur = .9) {
  const tween = { ...destinoCamara(lista, margen, sesgoX), duration: dur, ease: "power3.inOut", onUpdate: pintarCamara };
  if (tl) tl.to(CAM, tween, pos); else gsap.to(CAM, tween);
}

function plantarCamara(lista, margen, sesgoX = 0) {
  Object.assign(CAM, destinoCamara(lista, margen, sesgoX));
  pintarCamara();
}

const deColmena = id => [...hexes.values()].filter(h => h.colmena.id === id);
/* El encuadre de reposo: la colmena del nivel actual con su primer anillo. */
const celdasReposo = () => deColmena(colmenaActual.id).filter(h => h.paso <= 1);
const encuadrarReposo = () => encuadrar(celdasReposo(), -S * 0.38);
const vecinosDe = h => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]
  .map(([dq, dr]) => hexes.get(`${h.colmena.id}:${h.q + dq}:${h.r + dr}`))
  .filter(Boolean);

/* ---------------------------------------------------------------------------
   El abanico
   ---------------------------------------------------------------------------
   Las secciones de un nodo del aro no están puestas en ningún lado fijo: se
   abren hacia AFUERA, en la dirección que ese nodo tiene respecto del centro
   de la flor. Son seis celdas: las tres que tocan al nodo por el lado externo,
   y las tres que tocan a la que queda justo afuera. Así la vista se extiende en
   un ángulo distinto según cuál se apunte, siempre alejándose del centro.

   Las seis siluetas juntas hacen de máscara: la imagen de fondo es UNA sola y
   se ve a través de ellas, no una por celda.
--------------------------------------------------------------------------- */

/* Las seis direcciones en orden angular, para poder tomar las vecinas de una. */
const DIR_CICLO = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

function celdasAbanico(d) {
  const i = DIR_CICLO.findIndex(([q, r]) => q === d[0] && r === d[1]);
  if (i < 0) return [];
  const a = DIR_CICLO[(i + 1) % 6], b = DIR_CICLO[(i + 5) % 6];
  const dos = [d[0] * 2, d[1] * 2];
  // Orden: flanco, centro del abanico, flanco, y después los tres de afuera.
  return [
    [d[0] + a[0], d[1] + a[1]], dos, [d[0] + b[0], d[1] + b[1]],
    [dos[0] + a[0], dos[1] + a[1]], [d[0] * 3, d[1] * 3], [dos[0] + b[0], dos[1] + b[1]],
  ];
}

const ABANICOS = new Map();

function armarAbanico(registro) {
  const nodo = registro.nodo;
  const fuera = celdasAbanico([registro.q, registro.r])
    .map(([q, r]) => hexes.get(`raiz:${q}:${r}`))
    .filter(Boolean);
  if (fuera.length < 6) return;

  /* El nodo más su abanico son SIETE celdas, y no es casualidad: son la flor
     completa centrada en la celda que queda justo afuera. Así que no se
     reparte el contenido celda por celda —se fusionan en una sola silueta y
     adentro se maqueta libre, como una pantalla con su propia forma. Las
     líneas internas quedan apenas visibles, de textura. */
  const celdas = [registro, ...fuera];
  const g = crear("g", { class: "abanico" });
  g.style.setProperty("--trazo", `url(#g-${nodo.color})`);

  const idClip = `ab-${nodo.id}`;
  const clip = crear("clipPath", { id: idClip });
  for (const h of celdas) clip.append(crear("polygon", { points: vertices(h.c) }));
  defs.append(clip);

  const b = caja(celdas);
  const tapa = crear("g", { class: "ab-tapa", "clip-path": `url(#${idClip})` });
  const caja_ = { x: b.x, y: b.y, width: b.w, height: b.h };

  // La base oscura, para que el texto se lea sobre cualquier fondo.
  tapa.append(crear("rect", { ...caja_, fill: "#101014" }));

  const url = MEDIA[nodo.id];
  if (url && /\.(mp4|webm)$/i.test(url)) {
    const fo = crear("foreignObject", caja_);
    const v = document.createElement("video");
    Object.assign(v, { src: url, autoplay: true, loop: true, muted: true, playsInline: true });
    v.style.cssText = "width:100%;height:100%;object-fit:cover;opacity:.55";
    fo.append(v); tapa.append(fo);
  } else if (url) {
    tapa.append(crear("image", {
      ...caja_, href: url, preserveAspectRatio: "xMidYMid slice", opacity: ".55",
    }));
  } else {
    tapa.append(crear("rect", { ...caja_, fill: `url(#g-${nodo.color})`, opacity: ".34" }));
  }

  // La viñeta cierra la forma por los bordes. No hay resplandor por celda:
  // marcaría cada hexágono, y acá ya no hay hexágonos, hay una flor.
  tapa.append(crear("rect", { ...caja_, fill: "url(#vineta)" }));
  g.append(tapa);

  // Las líneas internas, apenas insinuadas: dicen de qué está hecha la forma.
  const lineas = crear("g", { class: "ab-lineas", "clip-path": `url(#${idClip})` });
  for (const h of celdas) lineas.append(crear("polygon", { points: vertices(h.c) }));
  g.append(lineas);

  /* El contenido va en HTML adentro de la silueta, así se reparte por criterio
     y no por celda. El recuadro se mete para adentro porque la forma es una
     flor: sus esquinas no son suyas. */
  const mx = W * 0.55, my = S * 0.95;
  // Sin clip-path acá: recortar un foreignObject le rompe el hit-testing en
  // Chromium y los clics se los queda el hexágono de atrás. El recuadro ya
  // está metido para adentro, así que no hace falta recortarlo.
  const fo = crear("foreignObject", {
    x: b.x + mx, y: b.y + my, width: b.w - mx * 2, height: b.h - my * 2,
  });
  const pantalla = document.createElement("div");
  pantalla.className = "pantalla";
  pantalla.innerHTML = `
    <div class="pantalla-cabeza">
      <h3 class="pantalla-titulo">${nodo.nombre}</h3>
      <p class="pantalla-info">${nodo.resumen}</p>
    </div>
    <ul class="pantalla-secciones"></ul>`;
  const lista = pantalla.querySelector(".pantalla-secciones");
  const secciones = [];
  for (const nombre of nodo.dentro ?? []) {
    const li = document.createElement("li");
    li.textContent = nombre;
    li.addEventListener("click", () => entrarSeccion(nodo, nombre));
    lista.append(li);
    secciones.push(nombre);
  }
  fo.append(pantalla);
  g.append(fo);

  camara.append(g);
  ABANICOS.set(nodo.id, { g, celdas, secciones, nodo, tapa, lineas, pantalla });
}

let abanicoAbierto = null;
let florTl = null;

/* La flor se arma con el CLIC, encadenada, en poco más de un segundo:

     0,00  la ola recorre los LED del ícono, y la cámara sale al mismo tiempo
     0,10  los seis paneles se encienden uno por uno — tic, tic, tic
     0,46  el hexágono original se vuelve parte de la flor y entra el relleno
     0,74  recién ahí aparece el contenido

   Va en una timeline y no en transiciones de CSS porque son cuatro cosas que
   se solapan: con transition-delay cada ajuste obliga a recalcular los otros.
   Acá los tiempos están escritos en una columna y se leen de corrido. */
function activarFlor(registro) {
  const nodo = registro.nodo, ab = ABANICOS.get(nodo.id);
  if (!ab || abanicoAbierto === ab) return;
  cerrarAbanico(false);

  fase = "mirada"; mirado = registro; colmenaActual = RAIZ;
  abanicoAbierto = ab;
  ab.g.classList.add("esta-abierto");

  const prestadas = ab.celdas.filter(h => h !== registro);
  for (const h of prestadas) {
    h.g.classList.add("es-celda-flor");
    h.g.style.setProperty("--trazo", `url(#g-${nodo.color})`);
    h.g.style.setProperty("--luz-flor", "0");
  }

  florTl?.kill();
  florTl = gsap.timeline({ defaults: { ease: "power2.out" } });
  florTl.call(() => registro.led?.pulse?.(), null, 0);
  // La cámara abre lo justo para que entren la flor Y el aro del que salió: si
  // encuadra sólo la flor, se pierde de dónde vino.
  encuadrar([...celdasReposo(), ...prestadas], -S * 0.2, 0, florTl, 0, .88);
  florTl.to(prestadas.map(h => h.g), { "--luz-flor": 1, duration: .2, stagger: .07 }, .1);
  florTl.call(() => registro.g.classList.add("es-fusionado"), null, .46);
  florTl.to(ab.tapa, { opacity: 1, duration: .34 }, .46);
  florTl.to(ab.lineas, { opacity: 1, duration: .34 }, .52);
  florTl.to(ab.pantalla, { opacity: 1, duration: .28 }, .74);

  migas(["Colmena", nodo.nombre]);
}

function cerrarAbanico(animado = true) {
  const ab = abanicoAbierto;
  if (!ab) return;
  abanicoAbierto = null;
  florTl?.kill(); florTl = null;

  const limpiar = () => {
    ab.g.classList.remove("esta-abierto");
    porId.get(ab.nodo.id)?.g.classList.remove("es-fusionado");
    for (const h of ab.celdas) {
      h.g.classList.remove("es-celda-flor");
      h.g.style.removeProperty("--trazo");
      h.g.style.removeProperty("--luz-flor");
    }
  };

  if (!animado) {
    gsap.set([ab.tapa, ab.lineas, ab.pantalla], { opacity: 0 });
    limpiar();
    return;
  }

  const prestadas = ab.celdas.filter(h => h.nodo !== ab.nodo);
  const salida = gsap.timeline({ onComplete: limpiar });
  salida.to([ab.pantalla, ab.lineas, ab.tapa], { opacity: 0, duration: .2, ease: "power2.in" }, 0);
  salida.to(prestadas.map(h => h.g), { "--luz-flor": 0, duration: .16, stagger: .035 }, .05);
}

for (const h of hexes.values()) {
  if (h.colmena === RAIZ && h.nodo && h.nodo.rango === "principal") armarAbanico(h);
}

/* ---------------------------------------------------------------------------
   Estados
--------------------------------------------------------------------------- */
let arranque = true;        // el primer cuadro se planta, no se anima
let fase = "colmena";     // colmena | mirada | vista
let colmenaActual = RAIZ;
let mirado = null;        // registro del hexágono mirado o entrado

const ruta = document.getElementById("ruta");
const panel = document.getElementById("contenido");
const ficha = document.getElementById("ficha");

function marcas(registro, clase, lista) {
  for (const h of hexes.values()) h.g.classList.remove("es-mirado", "es-apagado", "es-desenfocado");
  if (!registro) return;
  const cerca = new Set(lista ?? [registro, ...vecinosDe(registro)]);
  for (const h of hexes.values()) {
    if (cerca.has(h)) continue;
    h.g.classList.add("es-desenfocado");
    if (h.nodo && h.colmena === registro.colmena) h.g.classList.add("es-apagado");
  }
  registro.g.classList.add(clase);
}

function migas(partes) {
  ruta.innerHTML = partes.map((p, i) =>
    i === partes.length - 1 ? `<b>${p}</b>` : p).join(" · ");
  // El botón de volver aparece en cuanto hay un paso atrás que dar.
  const hayVuelta = fase !== "colmena" || colmenaActual !== RAIZ;
  document.body.classList.toggle("hay-donde-volver", hayVuelta);
}

function irAColmena(colmena = colmenaActual) {
  fase = "colmena"; colmenaActual = colmena; mirado = null;
  marcas(null);
  cerrarAbanico(); cerrarFicha(); cerrarVista();
  // Se encuadran los nodos, no los vacíos: los vacíos están para asomar por
  // los bordes y dar a entender que la colmena sigue, no para ocupar el cuadro.
  if (arranque) { plantarCamara(celdasReposo(), -S * 0.38); arranque = false; }
  else encuadrarReposo();
  migas(colmena.id === "raiz" ? ["Colmena"] : ["Colmena", "Juegos", "Colecciones"]);
}

/* La mirada: un clic acerca y cuenta qué hay adentro. Todavía no se entró. */
function mirar(registro) {
  if (!registro.nodo) return;
  fase = "mirada"; mirado = registro;
  // Esto quedó para la colmena hija, que no tiene flor: ahí sigue la ficha.
  const cerca = [registro, ...vecinosDe(registro)];
  marcas(registro, "es-mirado", cerca);
  encuadrar(cerca, S * 0.3, -190);
  abrirFicha(registro.nodo);
  const base = colmenaActual.id === "raiz" ? ["Colmena"] : ["Colmena", "Juegos", "Colecciones"];
  migas([...base, registro.nodo.nombre]);
}

/* Atravesar: o se abre la colmena hija, o se entra a la vista real. */
function entrar() {
  if (!mirado) return;
  const nodo = mirado.nodo;
  cerrarFicha();

  if (nodo.hija) {
    const hija = COLMENAS[nodo.hija];
    colmenaActual = hija; fase = "colmena"; mirado = null;
    marcas(null);
    encuadrarReposo();
    migas(["Colmena", "Juegos", "Colecciones"]);
    return;
  }

  fase = "vista";
  encuadrar([mirado], -S * 0.5);
  abrirVista(mirado.nodo);
}

/* ---------------------------------------------------------------------------
   La ficha de la mirada
--------------------------------------------------------------------------- */
function abrirFicha(nodo) {
  document.getElementById("ficha-regla").style.background =
    `linear-gradient(90deg, ${DEGRADES[nodo.color][0]}, ${DEGRADES[nodo.color][1]})`;
  document.getElementById("ficha-nombre").textContent = nodo.nombre;
  document.getElementById("ficha-resumen").textContent = nodo.resumen;

  const lista = document.getElementById("ficha-lista");
  lista.innerHTML = "";
  const items = nodo.hija ? COLMENAS[nodo.hija].nodos.map(n => n.nombre) : (nodo.dentro ?? []);
  for (const it of items) {
    const li = document.createElement("li");
    li.textContent = it;
    lista.append(li);
  }
  document.getElementById("ficha-entrar").textContent = nodo.hija ? "Abrir colecciones" : "Entrar";
  ficha.classList.add("esta-abierta");
}
const cerrarFicha = () => ficha.classList.remove("esta-abierta");

/* ---------------------------------------------------------------------------
   La vista real
--------------------------------------------------------------------------- */
const JUEGOS = ["Hollow Vale", "Ironsong", "Pale Harbor", "Nine Lanterns", "Dust & Ember",
  "The Long Quiet", "Saltwater", "Cindergarden", "Vermillion", "Northwatch", "Glasshouse", "Tallgrass"];

function abrirVista(nodo) {
  const [de, a] = DEGRADES[nodo.color];
  document.getElementById("contenido-regla").style.background = `linear-gradient(90deg, ${de}, ${a})`;
  document.getElementById("contenido-titulo").textContent = nodo.nombre;
  document.getElementById("contenido-bajada").textContent =
    `${nodo.resumen} · contenido de prueba`;

  const tarjetas = document.getElementById("tarjetas");
  tarjetas.innerHTML = "";
  JUEGOS.forEach((nombre, n) => {
    const t = document.createElement("div");
    t.className = "tarjeta";
    const arte = document.createElement("div");
    arte.className = "tarjeta-arte";
    arte.style.background = `linear-gradient(${120 + n * 19}deg, ${de}33, ${a}1c), rgba(255,255,255,.04)`;
    const nom = document.createElement("div");
    nom.className = "tarjeta-nombre"; nom.textContent = nombre;
    const dato = document.createElement("div");
    dato.className = "tarjeta-dato"; dato.textContent = `${8 + n * 3} GB · hace ${n + 1} d`;
    t.append(arte, nom, dato);
    tarjetas.append(t);
  });

  // Las fichas de la esquina: el patrón no desaparece, se repliega y sigue
  // siendo navegación. Son las otras vistas de este mismo nodo.
  const esquina = document.getElementById("esquina");
  esquina.innerHTML = "";
  const items = nodo.hija ? COLMENAS[nodo.hija].nodos.map(n => n.nombre) : (nodo.dentro ?? []);
  items.slice(0, 3).forEach((it, i) => {
    const b = document.createElement("button");
    b.className = "celda" + (i === 0 ? " es-activa" : "");
    b.type = "button";
    b.style.setProperty("--borde", i === 0 ? de : "rgba(255,255,255,.2)");
    b.textContent = it;
    esquina.append(b);
  });

  document.body.classList.add("en-vista");
  setTimeout(() => panel.classList.add("esta-abierto"), 360);
}

function cerrarVista() {
  panel.classList.remove("esta-abierto");
  document.body.classList.remove("en-vista");
}

/* ---------------------------------------------------------------------------
   Puntero y teclado
--------------------------------------------------------------------------- */
for (const h of hexes.values()) {
  const hit = h.g.querySelector(".hex-hit");

  if (h.nodo) {
    hit.addEventListener("click", () => {
      if (fase === "vista") return;
      h.led?.pulse?.();   // la ola arranca con el clic; la flor se arma detrás
      if (h.nodo.rango === "centro") { colmenaActual = RAIZ; irAColmena(RAIZ); return; }
      if (ABANICOS.has(h.nodo.id)) {
        if (abanicoAbierto?.nodo === h.nodo) irAColmena(RAIZ);
        else activarFlor(h);
        return;
      }
      if (fase === "mirada" && mirado === h) { entrar(); return; }
      if (h.colmena !== colmenaActual) return;
      mirar(h);
    });
    continue;
  }

  // Celdas sin nodo: sólo hacen algo mientras son parte del abanico abierto.
  hit.addEventListener("click", () => {
    if (fase === "vista" || !h.seccion) return;
    entrarSeccion(h.seccion.nodo, h.seccion.nombre);
  });
}

/* Entrar por una sección: se atraviesa la pantalla entera —la flor fusionada—,
   que es la forma que el jugador estuvo mirando. */
function entrarSeccion(nodo, nombre) {
  if (fase === "vista") return;
  const ab = ABANICOS.get(nodo.id);
  if (!ab) return;
  mirado = porId.get(nodo.id);
  fase = "vista";
  encuadrar(ab.celdas, -S * 1.15);
  migas(["Colmena", nodo.nombre, nombre]);
  abrirVista({ ...nodo, nombre, resumen: `${nodo.nombre} · ${nodo.resumen}` });
}

/* Siempre se retrocede un escalón: vista → mirada → colmena → colmena padre. */
function atras() {
  if (fase === "vista") { cerrarVista(); mirar(mirado); return; }
  if (fase === "mirada") { irAColmena(); return; }
  if (colmenaActual.padre) {
    const padre = porId.get(colmenaActual.padre);
    colmenaActual = RAIZ;
    irAColmena(RAIZ);
    if (padre) mirar(padre);
  }
}

addEventListener("keydown", e => {
  if (e.key === "Escape") atras();
  if (e.key === "Home") { colmenaActual = RAIZ; irAColmena(RAIZ); }
});
for (const id of ["volver", "volver-vista"]) {
  document.getElementById(id)?.addEventListener("click", atras);
}

irAColmena(RAIZ);
