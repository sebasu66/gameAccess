// Debajo de la frase de los verbos: el título «Descubrir» y, más abajo, la aplicación con el portón cerrado.
// Es el recorrido de presentacion.html dentro de la página. Mientras la página baja, el recorrido no recibe la rueda del mouse;
// cuando ocupa la pantalla se enciende, y al salir por abajo o por arriba devuelve el scroll a la página.
(() => {
  // El inicio en escritorio escala con la ventana: el menor entre lo que crece el ancho y lo que crece el alto (así no se dispara en un monitor ultra ancho).
  // Con una ventana de 1440 × 810 queda a su tamaño de siempre (1); en una más chica, por ancho o por alto, se achica en proporción; en una más grande crece un poco. Entre 0,6 y 1,3.
  const heroScale = () => {
    const k = innerWidth > 860 ? Math.min(1.3, Math.max(.6, Math.min(innerWidth / 1440, innerHeight / 810))) : 1;
    const root = document.documentElement;
    root.style.setProperty('--hero-zoom', k.toFixed(3));
    // Solo en la vista de escritorio (861–1799 px): el margen de arriba, entre el encabezado y el primer bloque, iguala al de los costados. El ultra ancho no se toca.
    root.style.removeProperty('--hero-pt');
    const hero = document.querySelector('.stage > .hero'), panel = hero && hero.querySelector('.hero-panel'), bar = document.querySelector('.site-header');
    if (innerWidth > 860 && innerWidth < 1800 && panel && bar) {
      const side = Math.min(panel.getBoundingClientRect().left, innerHeight * .12), top = panel.getBoundingClientRect().top - hero.parentElement.getBoundingClientRect().top - bar.getBoundingClientRect().height; // medido dentro del inicio: vale igual si la página está bajada
      const pt = parseFloat(getComputedStyle(hero).paddingTop) || 0;
      if (side > 0) root.style.setProperty('--hero-pt', Math.max(0, pt + (side - top) / k).toFixed(1) + 'px');
    }
  };
  heroScale(); addEventListener('resize', heroScale);
  // Al recargar, empieza siempre arriba: el navegador, si no, devuelve la página a donde estabas (el portón).
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (location.hash && performance.getEntriesByType('navigation')[0]?.type === 'reload') history.replaceState(null, '', location.pathname + location.search);
  if (!location.hash) scrollTo(0, 0);
  const stage = document.getElementById('recorrido'), title = document.querySelector('.chapter-stop');
  // Si se cambia el tamaño de la ventana con el recorrido en marcha, lo de arriba cambia de alto y el recorrido se corre: se vuelve a centrar en la ventana.
  let realign = 0;
  addEventListener('resize', () => { if (!stage.classList.contains('is-live')) return; clearTimeout(realign); realign = setTimeout(() => stage.scrollIntoView({ behavior: 'auto' }), 120); });
  if (!stage || !('IntersectionObserver' in window)) return;
  // Girar el teléfono cambia el alto de todo lo que hay arriba: si se estaba en la demo, se la vuelve a poner en pantalla hasta que
  // el navegador termine de acomodarse, y mientras tanto no se la da por abandonada (ni se reinicia ni salta de pantalla).
  let inTour = false, turning = false, width = innerWidth, turned = [];
  addEventListener('scroll', () => { if (!turning && innerWidth === width) inTour = Math.abs(stage.getBoundingClientRect().top) < innerHeight * .5; }, { passive: true });
  addEventListener('resize', () => {
    if (innerWidth === width) return; // la barra del navegador que aparece o se esconde no es girar
    width = innerWidth;
    if (!inTour) return;
    turning = true;
    turned.forEach(clearTimeout);
    turned = [0, 120, 400, 900].map((ms) => setTimeout(() => stage.scrollIntoView({ behavior: 'instant' }), ms));
    turned.push(setTimeout(() => { turning = false; stage.classList.add('is-live'); }, 1100));
  });
  const frame = stage.querySelector('iframe'), html = document.documentElement;
  const say = (msg) => { try { frame.contentWindow.postMessage(msg, location.origin); } catch (e) { /* el recorrido todavía carga */ } };
  const lang = () => (html.lang === 'en' ? 'en' : 'es');
  const load = () => { if (!frame.src) { frame.src = frame.dataset.src + '&lang=' + lang(); } };

  // «Descubrir» se dibuja con trazos SVG, letra por letra, como «GAME ACCESS» en el portón de la aplicación, y después se rellena.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const heading = title && title.querySelector('.chapter-title');
  const GL = window.GA_GLYPHS || {}, GAP = 7, NS = 'http://www.w3.org/2000/svg';
  let watching = false, onward = 0, finishing = 0;
  const mutations = new MutationObserver(() => { if (watching && !heading.querySelector('svg')) draw(); });
  function draw() {
    const word = heading.textContent;
    const cells = [...word.toUpperCase()].filter((c) => GL[c]);
    if (!cells.length) return;
    heading.setAttribute('aria-label', word);
    watching = false; mutations.disconnect();
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    // Cada letra ocupa lo que mide su trazo, con el mismo espacio entre una y otra.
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
    heading.replaceChildren(svg);
    mutations.observe(heading, { childList: true }); watching = true;
  }
  // Ya dibujada, «Descubrir» se queda un momento a la vista y la cámara sigue sola al portón.
  function advance() {
    onward = setTimeout(() => {
      if (Math.abs(title.getBoundingClientRect().top) < innerHeight * .25) stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    }, reduced ? 1200 : 1000);
  }
  function start() {
    if (title.classList.contains('is-seen')) return;
    title.classList.add('is-seen');
    finishing = setTimeout(() => { title.classList.add('is-done'); advance(); }, reduced ? 0 : 2600);
  }
  function reset() { clearTimeout(finishing); clearTimeout(onward); title.classList.remove('is-seen', 'is-done'); }
  if (heading) {
    draw();
    new IntersectionObserver((entries) => {
      const r = entries[0].intersectionRatio;
      if (r >= .6) start(); else if (r < .1) reset();
    }, { threshold: [0, .1, .6] }).observe(title);
  }

  // Cada paso de la rueda lleva a la siguiente parada, como si la cámara bajara sola: la frase, «Descubrir» y el portón.
  const stops = ['que-es', 'recorrido'].map((id) => document.getElementById(id));
  let busy = 0, lastWheel = 0, jumping = false;
  addEventListener('wheel', (e) => {
    if (jumping || stage.classList.contains('is-live') || Math.abs(e.deltaY) < 4 || e.ctrlKey) return;
    const vh = innerHeight, tops = stops.map((s) => s.getBoundingClientRect().top);
    if (tops[0] > vh * .5 || tops[2] < -vh * .2) return; // fuera de esta parte: scroll normal
    const dir = Math.sign(e.deltaY);
    let target = null;
    if (dir > 0) target = stops.find((s, i) => tops[i] > vh * .15);
    else { for (let i = stops.length - 1; i >= 0; i--) if (tops[i] < -vh * .15) { target = stops[i]; break; } }
    if (!target) return;
    e.preventDefault();
    // El envión del mouse o del touchpad que sigue después de llegar no cuenta: hace falta una pausa antes del siguiente paso.
    const now = Date.now(), gap = now - lastWheel; lastWheel = now;
    if (now < busy || gap < 350) { if (now < busy) busy = Math.max(busy, now + 350); return; }
    busy = now + 1400;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }, { passive: false });

  // El recorrido se carga con tiempo, antes de que se llegue a él.
  new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) load(); }, { rootMargin: '150% 0px' }).observe(stage);

  // Se enciende cuando ocupa casi toda la pantalla; para volver a encenderse tiene que haberse alejado antes.
  let armed = true, fromAbove = false;
  // La secuencia entera es una sola visita: al salir de ella (bajando, subiendo, por el menú) el video se corta y todo vuelve a empezar,
  // con el portón cerrado; no queda nada para retomar. Un cambio de tamaño de la ventana (pantalla completa, girar el celular) no es salir.
  let started = false, resizedAt = 0;
  addEventListener('resize', () => { resizedAt = Date.now(); });
  const resetTour = () => {
    if (!started) return;
    started = false; armed = true;
    stage.classList.remove('is-live', 'gate-open');
    frame.src = frame.src;
  };
  addEventListener('pageshow', (e) => { if (e.persisted) resetTour(); }); // volver con «atrás» no retoma el video
  new IntersectionObserver((entries) => {
    if (turning) return;
    const ratio = entries[0].intersectionRatio;
    stage.classList.toggle('is-near', ratio > .5); // en pantallas táctiles el recorrido ya recibe toques cuando está casi a la vista
    if (ratio < .4) { armed = true; fromAbove = entries[0].boundingClientRect.top > 0; stage.classList.remove('is-live'); if (Date.now() - resizedAt > 600) resetTour(); }
    else if (ratio > .8 && armed && !jumping) {
      armed = false; stage.classList.add('is-live');
      if (fromAbove) say({ ga: 'restart' }); // se llega desde arriba (subió con el botón, cambió de idioma…): el recorrido vuelve a la primera pantalla
      stage.scrollIntoView(); frame.focus(); try { frame.contentWindow.focus(); } catch (e) { /* aún cargando */ }
    }
  }, { threshold: [0, .4, .6, .8, .92, 1] }).observe(stage);

  // Con el portón cerrado y el recorrido sin encender, el iframe no recibe clics: el primero llega acá, lo enciende y lo abre.
  stage.addEventListener('click', () => {
    const doc = frame.contentDocument, actions = doc && doc.getElementById('gateActions');
    if (stage.classList.contains('is-live') || !actions || actions.hidden || actions.classList.contains('is-away')) return;
    armed = false; stage.classList.add('is-live'); stage.scrollIntoView(); frame.focus();
    doc.getElementById('openGate').click();
  });

  addEventListener('message', (e) => {
    if (e.origin === location.origin && e.data && e.data.ga === 'opening') { started = true; stage.classList.add('gate-open'); return; } // el fondo negro solo es del portón cerrado
    if (e.origin === location.origin && e.data && e.data.ga === 'level') { window.gaLevel = e.data.v; return; } // la música del recorrido hace latir el fondo
    if (e.origin !== location.origin || !e.data || e.data.ga !== 'leave') return;
    stage.classList.remove('is-live');
    (e.data.dir === 'down' ? document.getElementById('funciones') : title || document.getElementById('que-es')).scrollIntoView();
  });

  // El recorrido avisa cuándo queda trabado en pantalla: recién ahí (y no mientras se llega o se sale) el portón del celular se acerca.
  let wasLive = false;
  new MutationObserver(() => { const on = stage.classList.contains('is-live'); if (on !== wasLive) { wasLive = on; say({ ga: 'live', on }); } }).observe(stage, { attributes: true, attributeFilter: ['class'] });
  frame.addEventListener('load', () => { if (wasLive) say({ ga: 'live', on: true }); });
  // El sonido y el idioma de la página mandan también en el recorrido.
  const toggle = document.getElementById('soundToggle');
  let sound = true;
  const label = () => toggle.setAttribute('aria-label', toggle.dataset[`${lang()}${sound ? 'On' : 'Off'}`]);
  toggle.addEventListener('click', () => { sound = !sound; toggle.setAttribute('aria-pressed', String(sound)); label(); say({ ga: 'sound', on: sound }); say({ ga: 'view', on: stage.getBoundingClientRect().top < innerHeight * .7 && stage.getBoundingClientRect().bottom > innerHeight * .3 }); });
  // Cambiar de idioma empieza todo de nuevo: la página vuelve arriba, al encabezado, con las transiciones y el portón desde cero.
  // El idioma elegido ya quedó guardado (i18n.js), así que alcanza con recargar sin el ancla.
  const shown = lang();
  document.querySelectorAll('.lang-switch button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.lang === shown) return;
    history.replaceState(null, '', location.pathname + location.search);
    scrollTo({ top: 0, behavior: 'instant' });
    location.reload();
  }));
  // Los dos botones fijos: aparecen mientras el recorrido está a la vista.
  const jump = document.getElementById('pageJump');
  const dock = document.getElementById('tourDock');
  new IntersectionObserver((entries) => { jump.hidden = entries[0].intersectionRatio < .3; if (dock) dock.hidden = jump.hidden; }, { threshold: [0, .3, .6] }).observe(stage);
  const smooth = reduced ? 'auto' : 'smooth';
  // Mientras el salto está en marcha, la presentación no se engancha al pasar por encima.
  const glide = (go) => {
    jumping = true; stage.classList.remove('is-live'); go();
    let idle = 0; const stop = () => { jumping = false; removeEventListener('scroll', bump); };
    const bump = () => { clearTimeout(idle); idle = setTimeout(stop, 200); };
    addEventListener('scroll', bump); idle = setTimeout(stop, 700);
  };
  // Al volver al inicio, el recorrido se reinicia: portón cerrado, primera pantalla y nada de lo ya mostrado.
  const restartTour = () => { clearTimeout(restartTour.t); restartTour.t = setTimeout(() => { if (frame.src) frame.src = frame.src; stage.classList.remove('is-live'); armed = true; }, 900); };
  document.getElementById('jumpTop').addEventListener('click', () => { restartTour(); glide(() => scrollTo({ top: 0, behavior: smooth })); });
  // El logo y los enlaces del encabezado saltan por encima del portón sin que los enganche; el logo, además, reinicia el recorrido.
  document.querySelectorAll('.site-header a[href^="#"]').forEach((link) => link.addEventListener('click', (e) => {
    const id = link.getAttribute('href').slice(1), to = document.getElementById(id);
    if (!to) return;
    e.preventDefault();
    if (id === 'top') restartTour();
    glide(() => (id === 'top' ? scrollTo({ top: 0, behavior: smooth }) : to.scrollIntoView({ behavior: smooth })));
  }));
  // Los controles que laten llevan a la siguiente parada, a una distancia fija.
  document.querySelectorAll('.scroll-cue').forEach((cue) => cue.addEventListener('click', (e) => {
    e.preventDefault();
    const to = document.querySelector(cue.getAttribute('href'));
    if (to) glide(() => to.scrollIntoView({ behavior: smooth }));
  }));
  document.getElementById('jumpPast').addEventListener('click', () => glide(() => document.getElementById('funciones').scrollIntoView({ behavior: smooth })));
  dock?.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => glide(() => {
    if (b.dataset.go === 'top') { restartTour(); scrollTo({ top: 0, behavior: smooth }); } else document.getElementById(b.dataset.go).scrollIntoView({ behavior: smooth });
  })));
  // La música del recorrido solo suena mientras está a la vista.
  new IntersectionObserver((entries) => say({ ga: 'view', on: entries[0].intersectionRatio > .3 }), { threshold: [0, .3, .6] }).observe(stage);
  frame.addEventListener('load', () => { stage.classList.remove('gate-open'); say({ ga: 'lang', lang: lang() }); say({ ga: 'sound', on: sound }); });
})();
