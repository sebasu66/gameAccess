(() => {
  const $ = (s) => document.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lang = 'es';
  let current = 0;
  let withSound = true;
  let open = false;
  // Incrustado en la página de inicio (?embed): sin la frase de bienvenida, y al salir por arriba o por abajo avisa a la página.
  const embed = /[?&]embed\b/.test(location.search);
  if (embed) document.documentElement.classList.add('is-embed');
  const leave = (dir) => parent.postMessage({ ga: 'leave', dir }, location.origin);

  const JUGAR_QUIET = [[0, 53], [58, 116], [118, 1e4]];
  const COLECCIONES_QUIET = [[0, 48], [51, 122], [136, 143]];
  // Una entrada por sección, en el orden de la página: [sección, título, texto].
  const FEATURES = [
    // El recorrido grabado por Seba (tienda, búsqueda, no me gusta, me gusta, juegos nuevos y perfil de gustos), uno por idioma.
    // `clean`: el video solo, sin cartel ni subtítulos, sin sonido y con el fondo magenta quitado en vivo (key.js).
    // `audio`: el video trae su propio sonido y la música de fondo baja mientras suena.
    // `quiet`: tramos (segundos) en que ese sonido ya terminó o calla un buen rato: ahí la música vuelve, aunque el video siga.
    { id: 'descubrir', clean: true, es: ['Descubrir', 'Descubrir', ''], en: ['Discover', 'Discover', ''] },
    // La búsqueda smart y las sugerencias con la IA, también grabadas en los dos idiomas.
    { id: 'ia', clean: true, audio: true, quiet: { es: [[113.7, 1e4]], en: [[0, 2], [92.2, 1e4]] }, es: ['Descubrir', 'Con tu IA', ''], en: ['Discover', 'With your AI', ''] },
    // La sección Administrar, también de Seba: la aplicación en inglés y casi sin texto, así que sirve para los dos idiomas.
    { id: 'manager', clean: true, es: ['Administrar', 'Administrar', ''], en: ['Manage', 'Manage', ''] },
    // La sección Jugar, con el sonido de los juegos a ratos: la música vuelve en los tramos callados.
    { id: 'jugar', clean: true, audio: true, quiet: { es: JUGAR_QUIET, en: JUGAR_QUIET }, es: ['Jugar', 'Jugar', ''], en: ['Play', 'Play', ''] },
    // Las colecciones son de Personalizar: la otra parte de la misma grabación.
    { id: 'personalizar', clean: true, audio: true, quiet: { es: COLECCIONES_QUIET, en: COLECCIONES_QUIET }, es: ['Personalizar', 'Colecciones', ''], en: ['Customize', 'Collections', ''] },
    // La sección Proteger: controles parentales, también en inglés y casi sin texto que leer en voz.
    { id: 'proteger', clean: true, es: ['Proteger', 'Proteger', ''], en: ['Protect', 'Protect', ''] },
    // La charla pasa por voz con la IA, fuera de Game Access: se escribe debajo del video, al ritmo del clip (segundos).
    { id: 'sugerencias', plus: true, flip: true, es: ['Descubrir', 'Tu IA, por voz', 'Hablás con tu IA desde el teléfono o la web. Configurás tu servidor MCP y Game Access lo hace accesible para que tu IA entre desde internet, con la autenticación incluida. Ella busca en tu Game Access y te arma un informe completo.'], en: ['Discover', 'Your AI, by voice', 'Talk to your AI from your phone or the web. You set up your MCP server and Game Access makes it reachable so your AI can get in from the internet, authentication included. It searches your Game Access and writes you a full report.'],
    },
    { id: 'discos', es: ['Administrar', 'Discos y espacio', 'Cada disco en su rack, con lo que ocupa cada juego. Mové un juego de un disco al otro y recuperá espacio.\n## Compresión de juegos\nGame Access puede comprimir tus juegos para que ocupen menos espacio. Los que no jugás durante el período que definís se comprimen solos, y ahorrás lugar. Los juegos comprimidos se ejecutan igual, sin descomprimirlos.\nTambién definís en qué disco se descarga y en cuál se instala, según su velocidad de escritura.'], en: ['Manage', 'Disks and space', 'Each disk in its rack, with what every game takes. Move a game from one disk to the other and get space back.\n## Game compression\nGame Access can compress your games so they take less space. The ones you do not play for the period you set are compressed on their own, saving room. Compressed games run just the same, without decompressing them.\nYou also choose which disk downloads and which one installs, based on their write speed.'],
    },
    { id: 'inventario', es: ['Administrar', 'Inventario', 'Toda tu biblioteca en una tabla: tamaño, partidas, días sin jugar, el idioma de cada juego y su ubicación en tu sistema. Podés personalizar cómo se ve cada juego, cambiar sus ajustes de ejecución y editar sus propiedades, como el género. También ves el historial de actividad de cada juego, desde que entró a Game Access.'], en: ['Manage', 'Inventory', 'Your whole library in one table: size, sessions, days unplayed, the language of each game and where it lives on your system. You can customize how each game looks, change its launch settings and edit its properties, like the genre. You also see each game\'s activity history, since it entered Game Access.'] },
    { id: 'importar', es: ['Administrar', 'Importar juegos', 'Game Access recorre tus discos, encuentra los juegos que ya tenés y los suma a la biblioteca.'], en: ['Manage', 'Import games', 'Game Access goes through your disks, finds the games you already have and adds them to the library.'] },
    { id: 'grilla', camera: { es: [{ t: 0.8, x: 0.45, y: 0.12, s: 1.9 }, { t: 5, x: 0.5, y: 0.4, s: 1.4 }, { t: 10, x: 0.45, y: 0.5, s: 1.6 }, { t: 16, x: 0.55, y: 0.45, s: 1.4 }, { t: 19.2, s: 1 }], en: [{ t: 0.5, x: 0.45, y: 0.1, s: 1.8 }, { t: 2.4, x: 0.5, y: 0.4, s: 1.4 }, { t: 6.5, x: 0.5, y: 0.5, s: 1.6 }, { t: 9, x: 0.62, y: 0.62, s: 1.9 }, { t: 12, s: 1 }] }, es: ['Jugar', 'La grilla', 'Todo lo que tenés listo para jugar, junto o separado por género.'], en: ['Play', 'The grid', 'Everything you have ready to play, together or split by genre.'] },
    { id: 'mazos', camera: { es: [{ t: 1, x: 0.3, y: 0.3, s: 1.7 }, { t: 8, x: 0.35, y: 0.2, s: 1.8 }, { t: 15, x: 0.38, y: 0.25, s: 1.8 }, { t: 23, x: 0.5, y: 0.3, s: 1.6 }, { t: 27.2, s: 1 }], en: [{ t: 0.4, x: 0.3, y: 0.25, s: 1.8 }, { t: 6, x: 0.4, y: 0.4, s: 1.5 }, { t: 9.5, x: 0.3, y: 0.2, s: 1.8 }, { t: 11.6, s: 1 }] }, es: ['Jugar', 'Mazos', 'Un mazo por género: abrilo como un abanico y elegí una carta.'], en: ['Play', 'Decks', 'One deck per genre: fan it open and pick a card.'] },
    { id: 'colmena', camera: { es: [], en: [] }, es: ['Jugar', 'Colmena', 'Tus géneros como un panal. Tocá una celda y se abren sus juegos.'], en: ['Play', 'Hive', 'Your genres as a honeycomb. Touch a cell and its games open up.'] },
    { id: 'ficha', camera: { es: [{ t: 1, x: 0.32, y: 0.3, s: 1.9 }, { t: 10.5, x: 0.85, y: 0.45, s: 1.7 }, { t: 13, x: 0.4, y: 0.3, s: 1.6 }, { t: 20, x: 0.3, y: 0.3, s: 1.7 }, { t: 24, s: 1 }], en: [{ t: 0.5, x: 0.3, y: 0.3, s: 1.9 }, { t: 3, x: 0.3, y: 0.5, s: 1.7 }, { t: 6.5, x: 0.3, y: 0.3, s: 1.7 }, { t: 9, s: 1 }] }, es: ['Jugar', 'Ficha y Jugar', 'Video, capturas, requisitos y qué tanto va con vos. Un botón y estás jugando.'], en: ['Play', 'Game page and Play', 'Video, screenshots, requirements and how well it suits you. One button and you are playing.'] },
    { id: 'miniaturas', plus: true, es: ['Personalizar', 'Miniaturas', 'Cada juego es una figura de mesa. Acercate a una y su mundo aparece bajo el arco.'], en: ['Customize', 'Miniatures', 'Every game is a tabletop figure. Get close to one and its world appears under the arch.'] },
    { id: 'biblioteca', plus: true, es: ['Personalizar', 'La biblioteca', 'Tus juegos como libros en un estante: sacá un lomo y mirá la tapa.'], en: ['Customize', 'The bookshelf', 'Your games as books on a shelf: pull a spine and see the cover.'] },
    { id: 'carreras', plus: true, es: ['Personalizar', 'Carreras', 'Tus juegos de autos en su propia parrilla: la elegida se abre a lo ancho y el resto espera su turno.'], en: ['Customize', 'Racing', 'Your driving games on their own grid: the chosen one opens wide while the rest wait their turn.'] },
    { id: 'dobledial', plus: true, es: ['Personalizar', 'Doble dial', 'Un dial elige el género y el otro recorre sus juegos. Cada género cambia el ambiente.'], en: ['Customize', 'Double dial', 'One dial picks the genre, the other runs through its games. Each genre changes the mood.'] },
    { id: 'parental', plus: true, es: ['Proteger', 'Control parental', 'Filtro de contenido adulto, funciones de padres bajo llave y una cuenta para tu hijo con horarios.'], en: ['Protect', 'Parental control', 'An adult content filter, parent features under lock and an account for your kid with schedules.'] },
  ];
  // Por ahora el recorrido termina en el video de Proteger. Sacar esta línea devuelve el resto.
  FEATURES.length = FEATURES.findIndex((f) => f.id === 'proteger') + 1;
  const WELCOME = {
    es: ['BIENVENIDO A', 'Game Access', 'Abrí el portón para empezar.'],
    en: ['WELCOME TO', 'Game Access', 'Open the gate to start.'],
  };
  // Mientras se abre el portón, la tarjeta cuenta qué es Game Access; cada verbo es un capítulo del recorrido.
  const INTRO = {
    es: { kicker: '¿Qué es Game Access?', text: 'Es tu herramienta definitiva para *descubrir*, *administrar*, *jugar*, *personalizar* y *proteger* tu colección de juegos.' },
    en: { kicker: 'What is Game Access?', text: 'It is your ultimate tool to *discover*, *manage*, *play*, *customize* and *protect* your game collection.' },
  };
  const SCROLL = { es: 'Bajá para seguir.', en: 'Scroll to continue.' };
  const PLUS = { es: 'PLUS', en: 'PLUS' };
  const GET = { es: ['Descargar gratis', 'Descargar'], en: ['Download free', 'Download'] };

  // Cada grupo empieza con su nombre grande, como una parada más del recorrido vertical: pantalla, palabra, pantalla.
  for (let i = FEATURES.length - 1; i >= 0; i--) {
    const f = FEATURES[i], before = FEATURES[i - 1];
    if (!f.names && !f.intro && f.es[0] !== before?.es[0]) FEATURES.splice(i, 0, { id: `grupo-${i}`, chapter: true, es: [f.es[0], f.es[0], ''], en: [f.en[0], f.en[0], ''] });
  }
  // Una palabra de grupo se dibuja con trazos SVG, como «GAME ACCESS» del portón, si están todas sus letras; si no, va como texto.
  const GL = window.GA_GLYPHS || {}, NS = 'http://www.w3.org/2000/svg', GAP = 7;
  function paintWord(el, text) {
    const cells = [...text.toUpperCase()];
    if (!cells.length || !cells.every((c) => GL[c])) { el.textContent = text; el.classList.remove('is-drawn'); return; }
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    let cursor = 0;
    cells.forEach((c, i) => {
      const xs = (GL[c].match(/-?\d+(\.\d+)?/g) || []).map(Number).filter((_, k) => k % 2 === 0);
      const min = Math.min(...xs), max = Math.max(...xs);
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'word-cell'); g.style.setProperty('--i', i);
      g.setAttribute('transform', `translate(${(cursor - min).toFixed(1)} 0)`);
      cursor += max - min + GAP;
      for (const kind of ['ghost', 'letter']) {
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('class', 'word-' + kind); path.setAttribute('d', GL[c]); path.setAttribute('pathLength', '1');
        if (kind === 'ghost') path.setAttribute('transform', 'translate(1.2 1)');
        g.append(path);
      }
      svg.append(g);
    });
    svg.setAttribute('viewBox', `0 6 ${(cursor - GAP + 2).toFixed(1)} 52`);
    el.setAttribute('aria-label', text);
    el.replaceChildren(svg); el.classList.add('is-drawn');
  }
  const tour = $('#tour'), card = $('#card'), body = $('#cardBody'), steps = $('#steps');
  const CLIPS_EN = new Set(['ficha', 'grilla', 'mazos', 'parental']);
  const sections = FEATURES.map((f) => {
    const s = document.createElement('section');
    s.id = f.id;
    if (f.flip) s.classList.add('is-flip');
    if (f.chapter) {
      s.className = 'is-chapter';
      const word = document.createElement('p');
      word.className = 'chapter-word';
      word.dataset.wEs = f.es[0]; word.dataset.wEn = f.en[0]; paintWord(word, f[lang][0]);
      s.appendChild(word);
    } else if (!f.names) { s.innerHTML = `<div class="shot"><video playsinline preload="none"></video></div>`; s.dataset.clip = f.id; setClip(s); }
    if (f.clean) { s.classList.add('is-clean'); window.GAKey?.(s.querySelector('video')); }
    if (reduced && !f.names && !f.chapter && !f.clean) s.querySelector('video').controls = true;
    tour.appendChild(s);
    return s;
  });
  // Al terminar cada video aparece en su base la rueda del mouse latiendo: se baja con ella o tocándola.
  const NEXT = { es: 'Siguiente', en: 'Next' };
  sections.forEach((s, i) => {
    const v = s.querySelector('video');
    if (!v) return;
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'next';
    next.innerHTML = '<svg viewBox="0 0 24 40" aria-hidden="true"><rect x="5" y="2" width="14" height="22" rx="7"/><path class="wheel" d="M12 7v5"/><path class="arrow" d="M6 30l6 6 6-6"/></svg>';
    next.addEventListener('click', () => go(i + 1));
    v.after(next);
    v.addEventListener('ended', () => {
      next.setAttribute('aria-label', NEXT[lang]); s.classList.add('is-done');
      // El inicio no es interactivo: al terminar, la secuencia sigue sola.
      if (FEATURES[i].intro) setTimeout(() => { if (current === i) go(i + 1); }, 250);
    });
    v.addEventListener('play', () => s.classList.remove('is-done'));
  });
  // Debajo del video, la charla por voz: la frase que se está diciendo, grande, se escribe palabra por palabra
  // al ritmo de alguien que habla; la anterior queda arriba, chica, como historial. Todo sigue el tiempo del clip.
  // Subtítulo: tramos (segundos) en los que el mouse o lo importante queda abajo en el video; ahí el cartel sube.
  const HIGH = { juegosnuevos: [[1, 3.5], [14.5, 17]], gustos: [[7, 11.5], [21, 25.5]] };
  // En pantalla ancha, un texto largo se dice en frases de una línea que cambian con el video: [segundo, es, en].
  const PHRASES = { gustos: [
    [0, 'Reunimos tus me gusta y no me gusta.', 'We gather your likes and dislikes.'],
    [15.5, 'Sumamos tu historial de Steam y lo que más jugás.', 'We add your Steam history and what you play most.'],
    [21.5, 'También podés escribir tus gustos con tus palabras.', 'You can also write your tastes in your own words.'],
    [25.5, 'Con eso armamos tu perfil y te recomendamos mejores juegos.', 'With that we build your profile and recommend better games.'],
  ] };
  const say = (id, at) => {
    const line = !narrow.matches && PHRASES[id]?.filter(([t]) => at >= t).pop();
    const text = $('#text'), words = line && line[lang === 'en' ? 2 : 1];
    if (!words || text.textContent === words) return;
    const part = document.createElement('span'); part.className = 'para'; part.textContent = words;
    text.replaceChildren(part);
  };
  // Narración (solo en español): cada audio arranca con su cartel, [segundo, archivo]. Si dura más que el video,
  // este queda en el último cuadro mientras termina de sonar.
  const NARRATION = { 'tienda-ga1': [[0, '01-tienda']], juegosnuevos: [[0, '02-juegos-nuevos']], gustos: [[0, '03-gustos-a'], [15.5, '03-gustos-b'], [21.5, '03-gustos-c'], [25.5, '03-gustos-d']] };
  const narration = new Audio();
  let told = 0, telling = null;
  function hush() { telling = null; told = 0; narration.pause(); }
  function narrate(v) {
    if (!telling || telling.v !== v || v.muted || lang !== 'es') return;
    if (!narration.paused && !narration.ended) return;
    const line = telling.lines[told];
    if (!line || (!v.ended && (v.paused || v.currentTime < line[0]))) return;
    told += 1; narration.src = `clips/narracion/${line[1]}.wav?v=1`; narration.play().catch(() => {});
  }
  narration.addEventListener('ended', () => { if (telling) narrate(telling.v); });
  sections.forEach((s, i) => {
    const v = s.querySelector('video');
    if (!v) return;
    if (NARRATION[s.id]) {
      v.addEventListener('playing', () => {
        if (current !== i) return;
        if (telling?.v !== v || v.currentTime < 0.5) { hush(); telling = { v, lines: NARRATION[s.id] }; narrate(v); }
        else if (narration.src && !narration.ended) narration.play().catch(() => {});
      });
      v.addEventListener('timeupdate', () => narrate(v));
      v.addEventListener('pause', () => { if (!v.ended) narration.pause(); });
      v.addEventListener('volumechange', () => { narration.muted = v.muted; });
    }
    const place = () => { if (current !== i) return; say(s.id, v.currentTime); card.classList.toggle('is-high', (HIGH[s.id] || []).some(([a, b]) => v.currentTime >= a && v.currentTime < b)); };
    ['timeupdate', 'seeked', 'play'].forEach((ev) => v.addEventListener(ev, place));
  });
  const WHO = { you: { es: 'Usuario', en: 'User' }, ai: { es: 'IA', en: 'AI' } };
  const WORDS_PER_SECOND = 2.6;
  const dialogs = [];
  FEATURES.forEach((f, i) => {
    if (!f.dialog) return;
    const v = sections[i].querySelector('video');
    const box = document.createElement('div');
    box.className = 'dialog';
    box.innerHTML = '<svg class="dialog-phone" viewBox="0 0 44 76" aria-hidden="true"><rect x="2" y="2" width="40" height="72" rx="9"/><line x1="16" y1="10" x2="28" y2="10"/><circle cx="22" cy="65" r="2.6"/></svg><p class="dialog-past"><b></b><span></span></p><p class="dialog-now" aria-live="polite"><b></b><span class="said"></span><span class="rest" aria-hidden="true"></span></p>';
    v.parentElement.appendChild(box);
    const past = box.querySelector('.dialog-past'), now = box.querySelector('.dialog-now');
    // Cuánto tarda cada frase: lo que dura su voz grabada o, sin voz, lo que se tarda en decirla.
    const spoken = (n) => f.dialog[n].dur?.[lang] ?? f.dialog[n][lang].split(' ').length / WORDS_PER_SECOND;
    // La voz de cada frase suena con el sonido prendido, cuando el clip llega a su segundo.
    const voice = new Audio();
    voice.preload = 'auto';
    let voiced = null;
    const speak = (said, at) => {
      const key = `${lang}:${said}`;
      const line = f.dialog[said];
      const inside = line && f.voice && at - line.t < spoken(said);
      if (!inside || v.muted || v.paused) { if (!voice.paused) voice.pause(); if (!inside) voiced = null; return; }
      if (voiced !== key) { voiced = key; voice.src = `${f.voice}${lang}-${said}.mp3`; voice.currentTime = Math.max(0, at - line.t); }
      if (voice.paused) voice.play().catch(() => {});
    };
    v.addEventListener('pause', () => voice.pause());
    v.addEventListener('volumechange', () => { if (v.muted) voice.pause(); });
    v.addEventListener('seeked', () => { voiced = null; voice.pause(); });
    let shown = null;
    const render = (force) => {
      const at = v.currentTime;
      let said = -1;
      f.dialog.forEach((line, n) => { if (at >= line.t) said = n; });
      const line = f.dialog[said], before = f.dialog[said - 1];
      const words = line ? line[lang].split(' ') : [];
      const progress = !line || reduced ? 1 : Math.min(1, (at - line.t) / spoken(said));
      const count = Math.ceil(words.length * progress);
      speak(said, at);
      const key = `${lang}:${said}:${count}`;
      if (key === shown && !force) return;
      const fresh = !shown || shown.split(':')[1] !== String(said);
      shown = key;
      past.hidden = !before;
      now.hidden = !line;
      if (fresh) {
        past.className = `dialog-past is-${before?.who}`;
        now.className = `dialog-now is-${line?.who}`;
        void box.offsetWidth;
        past.classList.add('is-moved'); now.classList.add('is-new');
      }
      if (before) { past.querySelector('b').textContent = WHO[before.who][lang]; past.querySelector('span').textContent = before[lang]; }
      if (!line) return;
      now.querySelector('b').textContent = WHO[line.who][lang];
      now.querySelector('.said').textContent = words.slice(0, count).join(' ');
      // Lo que falta decir ocupa su lugar sin verse: la frase no salta de renglón mientras se escribe.
      now.querySelector('.rest').textContent = count < words.length ? ' ' + words.slice(count).join(' ') : '';
    };
    let frame = 0;
    const tick = () => { render(false); frame = v.paused || v.ended ? 0 : requestAnimationFrame(tick); };
    v.addEventListener('play', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); });
    v.addEventListener('timeupdate', () => render(false));
    v.addEventListener('seeked', () => render(false));
    dialogs.push(render);
    render(true);
  });
  FEATURES.forEach((f, i) => {
    if (f.chapter || f.intro) return;
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.addEventListener('click', () => go(i));
    li.appendChild(b); steps.appendChild(li);
  });

  let preview = false; // en la web, el cartel aparece al tocar «Abrir» ya con el primer texto, sin pasar por el de bienvenida
  function write() {
    if (intro) { writeIntro(); return; }
    const t = open || preview ? FEATURES[current][lang] : WELCOME[lang];
    $('#kicker').textContent = t[0];
    $('#title').textContent = t[1];
    // El texto puede traer varias líneas; las que empiezan con «## » son un subtítulo.
    // Un texto largo se parte solo en párrafos cortos (de unas dos frases), para que no sea un muro de texto.
    const paragraphs = (line) => {
      if (line.length < 150) return [line];
      const out = []; let cur = '';
      (line.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) || [line]).forEach((sentence) => { cur += sentence; if (cur.trim().length >= 110) { out.push(cur.trim()); cur = ''; } });
      if (cur.trim()) { if (out.length && cur.trim().length < 50) out[out.length - 1] += ' ' + cur.trim(); else out.push(cur.trim()); }
      return out;
    };
    $('#text').replaceChildren(...(t[2] || '').split('\n').filter(Boolean).flatMap((line) => (line.startsWith('## ') ? [line] : paragraphs(line))).map((line) => {
      const part = document.createElement('span');
      if (line.startsWith('## ')) { part.className = 'sub'; part.textContent = line.slice(3); } else { part.className = 'para'; part.textContent = line; }
      return part;
    }));
    $('#text').hidden = !t[2];
    steps.hidden = !open;
    $('#download').hidden = !(open && current === FEATURES.length - 1);
    $('#advance').hidden = open || embed;
    $('#hint').textContent = open && current < FEATURES.length - 1 ? SCROLL[lang] : '';
    const plus = open && !!FEATURES[current].plus;
    $('#badge').hidden = !plus;
    $('#badge').textContent = PLUS[lang];
    $('#download').textContent = GET[lang][plus ? 1 : 0];
    const real = FEATURES.map((f, i) => i).filter((i) => !FEATURES[i].chapter && !FEATURES[i].intro);
    [...steps.querySelectorAll('button')].forEach((b, n) => {
      b.setAttribute('aria-label', FEATURES[real[n]][lang][1]);
      b.setAttribute('aria-current', String(real[n] === current || (FEATURES[current].chapter && real[n] === current + 1)));
    });
    body.classList.remove('is-in'); void body.offsetWidth; body.classList.add('is-in');
  }
  // La cámara: en algunos clips se acerca a lo que está pasando y pasea sobre la pantalla, según el segundo del clip.
  // Cada punto { t, x, y, s, rate } lleva el centro de la vista a (x, y) —de 0 a 1 sobre la pantalla— con el zoom s (sin x ni y, vuelve a la vista completa);
  // rate es la velocidad del clip desde ese punto (para ver con calma un cambio que pasa rápido).
  // El zoom nunca pasa de lo que el video tiene de resolución (2560 px): más allá se pixela, y la nitidez va primero.
  FEATURES.forEach((f, i) => {
    if (!f.camera || reduced) return;
    const v = sections[i].querySelector('video');
    let last = null;
    const view = (at) => {
      let k = null;
      ((narrow.matches && f.camera.m ? f.camera.m : f.camera)[lang] || []).forEach((p) => { if (at >= p.t) k = p; });
      const sharp = Math.max(1, (v.videoWidth || 2560) / (v.clientWidth * (devicePixelRatio || 1)));
      const z = Math.min(k && k.x != null ? k.s : 1, sharp * 1.1);
      const x = k && k.x != null ? k.x : .5, y = k && k.y != null ? k.y : .5;
      const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
      const tx = clamp((.5 - x * z) * 100, (1 - z) * 100, 0), ty = clamp((.5 - y * z) * 100, (1 - z) * 100, 0);
      const next = z <= 1 ? '' : `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) scale(${z.toFixed(3)})`;
      if (next !== last) {
        // Al arrancar el clip la vista ya está en su lugar, sin viaje.
        if (at < .05) { v.style.transition = 'none'; v.style.transform = next; void v.offsetWidth; v.style.transition = ''; } else v.style.transform = next;
        last = next;
      }
      v.playbackRate = k && k.rate ? k.rate : 1;
    };
    const cam = document.createElement('div'); cam.className = 'cam'; v.replaceWith(cam); cam.append(v); // el recuadro que corta el zoom en el celular
    cam.parentElement.classList.add('has-camera');
    let frame = 0;
    const tick = () => { view(v.currentTime); frame = v.paused || v.ended ? 0 : requestAnimationFrame(tick); };
    v.addEventListener('play', () => { last = null; cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); });
    ['seeked', 'timeupdate'].forEach((ev) => v.addEventListener(ev, () => view(v.currentTime)));
    v.addEventListener('ended', () => { v.playbackRate = 1; last = null; view(0); });
  });
  // En el celular la tarjeta se ajusta a su texto (sin scroll si entra) y la pantalla se acomoda debajo, según lo que mide.
  const narrow = matchMedia('(max-aspect-ratio: 1/1)');
  const fit = () => {
    const root = document.documentElement;
    if (!narrow.matches) { root.style.removeProperty('--card-h'); root.style.removeProperty('--card-fs'); return; }
    // Si el texto no entra en el lugar que hay, la letra baja de a poco (hasta 14 px) antes de usar el scroll.
    let size = 17;
    root.style.setProperty('--card-fs', size + 'px');
    while (card.scrollHeight > card.clientHeight + 1 && size > 14) { size -= 1; root.style.setProperty('--card-fs', size + 'px'); }
    root.style.setProperty('--card-h', card.offsetHeight + 'px');
    // Lo que sobra de alto se reparte entre los bloques (título, tarjeta, pantalla y control), en vez de dejarlos apretados arriba.
    const screenH = (innerWidth - 20) / 1.885, used = 64 + 76 + card.offsetHeight + screenH + 94 + 64;
    root.style.setProperty('--v-gap', Math.round(Math.min(60, Math.max(14, (innerHeight - used) / 3.5))) + 'px');
  };
  new ResizeObserver(fit).observe(card);
  narrow.addEventListener('change', fit);
  // El grupo en el que se está (Descubrir, Administrar…): su nombre y sus pantallas, para saltar entre ellas.
  const bar = document.createElement('nav');
  bar.className = 'groupbar'; bar.hidden = true;
  document.body.append(bar);
  let barGroup = null, barLang = null;
  function writeBar() {
    const f = FEATURES[current];
    if (f.intro || f.chapter || !open) { bar.hidden = true; barGroup = null; return; } // en la pantalla del capítulo el título ya se ve grande: no se repite arriba
    bar.hidden = false;
    if (barGroup !== f.es[0] || barLang !== lang) {
      barGroup = f.es[0]; barLang = lang;
      const name = document.createElement('b');
      name.className = 'chapter-word'; paintWord(name, f[lang][0]);
      bar.replaceChildren(name);
    }
  }
  const video = () => sections[current].querySelector('video');
  const startOf = (v) => Number(v.dataset.start || 0);
  let starting = 0;
  function play() {
    clearTimeout(starting);
    hush();
    sections.forEach((s) => s.querySelector('video')?.pause());
    const v = video();
    if (!open || !v || (reduced && !FEATURES[current].clean)) return;
    v.currentTime = startOf(v);
    v.muted = !withSound;
    // Arranca cuando la pantalla ya llegó al centro. Si el navegador no deja sonar sola, sigue en silencio.
    starting = setTimeout(() => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }), 650);
  }
  // En la palabra de un grupo, si se llegó bajando, se sigue sola a la primera pantalla del grupo.
  let onward = 0, layoutTimer = 0;
  function show(forward = true) {
    clearTimeout(onward);
    const chapter = !!FEATURES[current].chapter;
    document.documentElement.classList.toggle('is-chapter', chapter);
    // El inicio no lleva cartel y la pantalla va centrada; con el cartel (desde la tienda) se corre a su lugar.
    // Lo mismo un video limpio: solo, centrado y sin cartel.
    const intro = !!(FEATURES[current].intro || FEATURES[current].clean), root = document.documentElement;
    root.classList.toggle('is-intro', intro);
    clearTimeout(layoutTimer);
    if (intro) root.classList.add('is-closed'); else layoutTimer = setTimeout(() => root.classList.remove('is-closed'), 500);
    // El título de un grupo se muestra 2 segundos y sigue solo, hacia donde se venía yendo.
    if (chapter) onward = setTimeout(() => go(current + (forward ? 1 : -1)), reduced ? 1200 : sections[current].querySelector('.is-drawn') ? 2400 : 1000);
    tour.style.translate = `0 ${-current * 100}dvh`;
    sections.forEach((s, i) => s.classList.toggle('is-active', i === current));
    card.dataset.side = FEATURES[current].names ? 'center' : (current % 2 === 1) !== !!FEATURES[current].flip ? 'left' : 'right';
    document.documentElement.classList.toggle('has-dialog', !!FEATURES[current].dialog);
    const next = sections[current + 1]?.querySelector('video');
    if (next) next.preload = 'auto';
    write(); writeBar(); fit(); play();
  }
  function go(i) {
    if (!open) return;
    if (embed && i > FEATURES.length - 1) { leave('down'); return; }
    if (embed && i < 0) { leave('up'); return; }
    const to = Math.min(FEATURES.length - 1, Math.max(0, i));
    if (intro) { finishIntro(); return; }
    if (to === current) return;
    const forward = to > current;
    current = to; show(forward);
  }
  // Con un poco de scroll se pasa de página. El mismo envión del mouse o del touchpad no pasa dos.
  let pushed = 0, locked = false, quiet = 0;
  addEventListener('wheel', (e) => {
    e.preventDefault();
    clearTimeout(quiet);
    quiet = setTimeout(() => { locked = false; pushed = 0; }, 180);
    // Con el portón cerrado solo se puede entrar o volver hacia arriba; bajar queda bloqueado.
    if (!open) { if (embed && !locked && e.deltaY < -30) { locked = true; leave('up'); } return; }
    if (locked) return;
    pushed += e.deltaY * (e.deltaMode ? 40 : 1);
    if (Math.abs(pushed) < 50) return;
    locked = true; go(current + Math.sign(pushed)); pushed = 0;
  }, { passive: false });
  addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (step) { e.preventDefault(); if (!open) { if (embed && step < 0) leave('up'); return; } go(current + step); }
  });
  let touchY = null;
  addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (touchY === null) return;
    const moved = touchY - e.changedTouches[0].clientY; touchY = null;
    if (!open) { if (embed && moved < -40) leave('up'); return; }
    if (Math.abs(moved) > 40) go(current + Math.sign(moved));
  }, { passive: true });
  tour.addEventListener('click', (e) => {
    // Un clic en el cuerpo del slide avanza al siguiente (no repite ni pausa el video).
    const v = e.target.closest('video');
    if (v && !v.controls) { const i = sections.findIndex((sec) => sec.contains(v)); if (i === current) go(current + 1); }
  });

  document.documentElement.classList.add('is-closed');
  document.documentElement.classList.add('is-intro');
  // En el celular, con el portón ya a la vista, la cámara se acerca al centro (el logo y «Abrir»); al abrir, se ve cómo se abren las puertas y se aleja.
  let gateReady = false, entered = false, zoomTimer = 0, live = false;
  const gateZoom = (on) => document.documentElement.classList.toggle('gate-zoom', on);
  function maybeZoom() {
    clearTimeout(zoomTimer);
    if (!gateReady || entered || reduced || !narrow.matches || !inView || !live) { if (!entered) gateZoom(false); return; }
    zoomTimer = setTimeout(() => gateZoom(true), 900);
  }
  const actions = $('#gateActions'), toggle = $('#soundToggle');
  const handle = window.GAGate.mount($('#gateHost'), {
    onReady: () => { actions.hidden = false; gateReady = true; maybeZoom(); },
    onOpening: () => { if (embed) parent.postMessage({ ga: 'opening' }, location.origin); /* la página quita su fondo negro a la par que se abre el portón */ musicStarted = true; startAnalyser(); syncMusic(); tour.removeAttribute('aria-hidden'); document.body.classList.add('is-opening'); $('#glow').classList.add('is-on'); $('#crack').classList.add('is-on'); startIntro(); },
    onDone: () => {
      open = true; card.hidden = false;
      document.body.classList.remove('is-shut');
      actions.hidden = true; $('#gateHost').hidden = true;
      if (!intro) show();
    },
  });
  // La presentación: la frase se escribe palabra por palabra y los verbos se encienden al aparecer.
  let intro = false, introTimer = 0, introWords = 0;
  function writeIntro() {
    const t = INTRO[lang], words = t.text.split(' ');
    $('#kicker').textContent = t.kicker;
    $('#title').textContent = 'Game Access';
    const text = $('#text');
    text.hidden = false;
    text.replaceChildren(...words.flatMap((word, n) => {
      const verb = /^\*/.test(word);
      const el = document.createElement(verb ? 'em' : 'span');
      el.textContent = word.replace(/\*/g, '');
      if (verb) el.className = 'verb';
      if (n >= introWords) el.classList.add('is-unsaid'); else if (verb) el.classList.add('is-lit');
      return n ? [document.createTextNode(' '), el] : [el];
    }));
    steps.hidden = $('#download').hidden = $('#advance').hidden = true;
    $('#badge').hidden = true;
    $('#hint').textContent = '';
  }
  function startIntro() {
    if (embed) return;
    intro = true; introWords = 0;
    writeIntro();
    body.classList.remove('is-in'); void body.offsetWidth; body.classList.add('is-in');
    if (reduced) { introWords = 99; writeIntro(); introTimer = setTimeout(finishIntro, 2600); return; }
    const tick = () => {
      const total = INTRO[lang].text.split(' ').length;
      introWords++;
      const word = $('#text').children[introWords - 1];
      if (word) { word.classList.remove('is-unsaid'); if (word.classList.contains('verb')) word.classList.add('is-lit'); }
      introTimer = setTimeout(introWords >= total ? finishIntro : tick, introWords >= total ? 2600 : word?.classList.contains('verb') ? 520 : 230);
    };
    introTimer = setTimeout(tick, 500);
  }
  function finishIntro() {
    if (!intro) return;
    clearTimeout(introTimer);
    intro = false;
    if (open) show();
  }
  const enter = () => {
    entered = true; clearTimeout(zoomTimer); setTimeout(() => gateZoom(false), 1300);
    actions.classList.add('is-away');
    $('#advance').disabled = true;
    handle.open(withSound);
  };
  $('#rotateSkip').addEventListener('click', () => document.documentElement.classList.add('rotate-skipped'));
  $('#openGate').addEventListener('click', enter);
  $('#advance').addEventListener('click', enter);
  // Con el portón cerrado, un toque en casi cualquier parte de la pantalla lo abre (en el celular el botón es chico); los controles propios siguen funcionando.
  document.addEventListener('click', (e) => {
    if (!gateReady || entered || open || e.target.closest('button, a, .lang-switch, .sound-toggle, #rotate')) return;
    enter();
  });

  // Música de fondo: empieza cuando se abre el portón, suena baja debajo de las voces y sigue el interruptor de sonido.
  // Si el recorrido no está a la vista (en la web, al bajar o subir de él), se pausa.
  const music = new Audio('audio/ghostly-motif.mp3');
  music.loop = true; music.volume = .22; music.preload = 'auto';
  let musicStarted = false, inView = true;
  const syncMusic = () => {
    if (musicStarted && withSound && inView && !document.hidden) music.play().catch(() => {});
    else music.pause();
  };
  document.addEventListener('visibilitychange', syncMusic);
  sections.forEach((s, i) => {
    const v = FEATURES[i].audio && s.querySelector('video'); if (!v) return;
    const duck = () => {
      const silent = FEATURES[i].quiet?.[lang].some(([a, b]) => v.currentTime >= a && v.currentTime < b);
      music.volume = v.paused || v.ended || v.muted || silent ? .22 : .05;
    };
    ['play', 'pause', 'ended', 'volumechange', 'timeupdate', 'seeked'].forEach((type) => v.addEventListener(type, duck));
  });
  // Nivel de la música (graves, suavizado y normalizado) para que el fondo de la página lata con ella.
  // Se manda a la página cada cuadro mientras suena; el analizador nace con el primer toque (portón), cuando el navegador lo permite.
  let analyser = null, bins = null, peak = .05, floor = 0, level = 0, sent = 0;
  let bassNode = null, bassBins = null;
  const startAnalyser = () => {
    if (analyser || !embed || reduced) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const src = ac.createMediaElementSource(music);
      analyser = ac.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = .85;
      src.connect(analyser); analyser.connect(ac.destination);
      bins = new Uint8Array(analyser.frequencyBinCount);
      // Un segundo analizador, rápido, solo para los golpes de los graves (el «tum» de la música).
      bassNode = ac.createAnalyser(); bassNode.fftSize = 2048; bassNode.smoothingTimeConstant = .6;
      src.connect(bassNode); bassBins = new Uint8Array(bassNode.frequencyBinCount);
      ac.resume().catch(() => {});
      requestAnimationFrame(tick);
    } catch (e) { analyser = null; }
  };
  // Tres anillos como en el visualizador de referencia: el 1.º son los sonidos hasta ~5 kHz, el 2.º hasta ~10 kHz y el 3.º hasta ~15 kHz.
  // El botón para seguir respira con el 1.er anillo, solo con sus golpes más fuertes (por encima de un mínimo). La página dibuja el fondo con los tres.
  const RINGS = 3, POINTS = 36, BASS_MIN = .6; // BASS_MIN: fracción del pico reciente a partir de la cual el anillo cuenta
  const spec = new Uint8Array(RINGS * POINTS);
  let ringPeak = .1, pulseLevel = 0, lastLoud = 0, specSilent = true;
  const followBass = () => {
    const root = document.documentElement, now = performance.now();
    if (music.paused || !bassNode) {
      pulseLevel = 0; root.classList.remove('beat-sync'); root.style.removeProperty('--pulse');
      if (!specSilent) { specSilent = true; spec.fill(0); parent.postMessage({ ga: 'spec', s: Array.from(spec) }, location.origin); }
      return;
    }
    bassNode.getByteFrequencyData(bassBins);
    const n = bassBins.length;
    for (let r = 0; r < RINGS; r++) {
      const from = Math.floor(r * n / (RINGS * 1.5)), to = Math.floor((r + 1) * n / (RINGS * 1.5)), size = (to - from) / POINTS;
      for (let i = 0; i < POINTS; i++) {
        let sum = 0; const a = Math.floor(from + i * size), z = Math.max(a + 1, Math.floor(from + (i + 1) * size));
        for (let k = a; k < z; k++) sum += bassBins[k];
        spec[r * POINTS + i] = Math.round(sum / (z - a));
      }
    }
    specSilent = false; parent.postMessage({ ga: 'spec', s: Array.from(spec) }, location.origin);
    let ring0 = 0; for (let k = 0; k < Math.floor(n / (RINGS * 1.5)); k++) ring0 += bassBins[k];
    ring0 /= Math.floor(n / (RINGS * 1.5)) * 255;
    ringPeak = ring0 > ringPeak ? ring0 : Math.max(.1, ringPeak * .998);
    const target = Math.max(0, (ring0 / ringPeak - BASS_MIN) / (1 - BASS_MIN));
    if (target > .05) lastLoud = now;
    pulseLevel += (target - pulseLevel) * (target > pulseLevel ? .5 : .12);
    if (now - lastLoud < 1500) { root.classList.add('beat-sync'); root.style.setProperty('--pulse', pulseLevel.toFixed(3)); } // sin golpes fuertes por un rato: vuelve a su respiración de siempre
    else { root.classList.remove('beat-sync'); root.style.removeProperty('--pulse'); }
  };
  const tick = () => {
    requestAnimationFrame(tick);
    followBass();
    let target = 0;
    if (!music.paused && analyser) {
      analyser.getByteFrequencyData(bins);
      // Solo los sonidos electrónicos de la melodía (~700–4000 Hz): sin graves ni golpes.
      let sum = 0; for (let i = 33; i < 186; i++) sum += bins[i];
      const raw = sum / 153 / 255;
      // El piso y el techo siguen a la música unos segundos: el nivel mide cuánto sube y baja, no cuán fuerte suena.
      peak = raw > peak ? raw : peak + (raw - peak) * .003;
      floor = raw < floor ? raw : floor + (raw - floor) * .003;
      target = Math.pow(Math.min(1, Math.max(0, (raw - floor) / (peak - floor + .03))), 1.2);
    }
    level += (target - level) * (target > level ? .06 : .03); // suave: sube y baja en medio segundo o más
    const v = Math.round(level * 100) / 100;
    document.documentElement.style.setProperty('--beat', level.toFixed(3));
    if (v !== sent) { sent = v; parent.postMessage({ ga: 'level', v }, location.origin); }
  };
  const labelSound = () => toggle.setAttribute('aria-label', toggle.dataset[`${lang}${withSound ? 'On' : 'Off'}`]);
  // Un solo interruptor, en el encabezado junto al idioma: sirve desde el portón y en cualquier parada.
  toggle.addEventListener('click', () => {
    withSound = !withSound;
    toggle.setAttribute('aria-pressed', String(withSound));
    labelSound();
    const v = video(); if (v) v.muted = !withSound;
    syncMusic();
  });

  // Los clips donde se lee texto de la aplicación tienen una copia grabada con la aplicación en inglés (<id>-en.mp4).
  function setClip(section) {
    const v = section.querySelector('video'); if (!v) return;
    const id = section.dataset.clip, suffix = lang === 'en' && CLIPS_EN.has(id) ? '-en' : '';
    // Los videos de Seba de «Descubrir» están grabados en los dos idiomas y no llevan póster (se vería el fondo magenta).
    const own = id === 'descubrir' || id === 'ia' || id === 'manager' || id === 'jugar' || id === 'personalizar' || id === 'proteger';
    const src = ['manager', 'jugar', 'personalizar', 'proteger'].includes(id) ? `clips/${id}.mp4?v=4` : own ? `clips/${id}-${lang}.mp4?v=8` : `clips/${id}${suffix}.mp4?v=13`;
    if (v.getAttribute('src') === src) return;
    const resume = v.getAttribute('src') ? v.currentTime : 0, playing = v.getAttribute('src') && !v.paused;
    // En español la grabación trae antes del portón un cuadro suelto y negro: se arranca ya en el portón, sin tocar el archivo.
    v.dataset.start = id === 'descubrir' && lang === 'es' ? 0.27 : 0;
    if (!own) v.poster = `clips/${id}${suffix}.jpg?v=13`;
    v.src = src;
    if (resume) v.addEventListener('loadedmetadata', () => { v.currentTime = Math.max(startOf(v), Math.min(resume, v.duration || resume)); if (playing) v.play().catch(() => {}); }, { once: true });
  }

  // Idioma (mismo criterio que la web: atributos data-es / data-en)
  document.querySelectorAll('.lang-switch button').forEach((button) => button.addEventListener('click', () => {
    lang = button.dataset.lang; document.documentElement.lang = lang;
    document.querySelectorAll('[data-es][data-en]').forEach((el) => { el.textContent = el.dataset[lang]; });
    document.querySelectorAll('[data-es-label]').forEach((el) => el.setAttribute('aria-label', el.dataset[lang === 'es' ? 'esLabel' : 'enLabel']));
    document.querySelectorAll('.lang-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    document.querySelectorAll('.chapter-word[data-w-es]').forEach((w) => paintWord(w, lang === 'en' ? w.dataset.wEn : w.dataset.wEs));
    sections.forEach(setClip);
    labelSound(); write(); writeBar(); fit();
    dialogs.forEach((render) => render(true));
  }));
  if (embed && new URLSearchParams(location.search).get('lang') === 'en') document.querySelector('.lang-switch button[data-lang="en"]').click();
  if (embed) addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.ga === 'sound' && e.data.on !== withSound) toggle.click();
    if (e.data.ga === 'live') { live = !!e.data.on; document.documentElement.classList.toggle('is-focus', live); maybeZoom(); }
    if (e.data.ga === 'view') { inView = !!e.data.on; syncMusic(); maybeZoom(); }
    // Se volvió al recorrido desde arriba: vuelve a empezar por la primera pantalla.
    if (e.data.ga === 'restart' && open && !intro && current !== 0) { current = 0; show(false); }
    if (e.data.ga === 'lang' && e.data.lang !== lang) document.querySelector(`.lang-switch button[data-lang="${e.data.lang}"]`).click();
  });
  write();
})();
