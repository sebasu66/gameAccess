// La cabeza robot de la aplicación (la que muestra lo que hace la IA) flota sobre los videos y dice qué se está viendo.
// Solo texto en un globo: no pisa el sonido del video. [segundo, frase]; los tiempos son los de cada copia de cada idioma.
(() => {
  const LINES = {"proteger": {"es": [[1, "Si tenés chicos en casa, sabés lo difícil que es"], [5, "controlar su tiempo de pantalla y sus horarios."], [10, "Y en Steam hay muchos juegos solo para adultos."], [16, "El control parental tiene un filtro configurable."], [22, "Podés crear una cuenta aparte para tu hijo,"], [30, "que solo funciona en los horarios que definas,"], [40, "con solo los juegos que vos elijas."], [52, "Ahí solo existe Game Access:"], [60, "no puede borrar el informe que entregás mañana."], [69, "La base es gratis. Esto es PLUS: probalo 15 días."]], "en": [[1, "If you have kids at home, you know how hard it is"], [5, "to control their screen time and schedules."], [10, "And Steam has plenty of adults-only games."], [16, "Parental controls include an adjustable filter."], [22, "You can create a separate account for your child,"], [30, "that only works during the hours you set,"], [40, "with only the games you choose."], [52, "In it, only Game Access exists:"], [60, "they can't delete the report you owe tomorrow."], [69, "The base is free. This is PLUS: try it for 15 days."]]}, "descubrir": {"es": [[2, "Jugar mejor implica poder encontrar los juegos adecuados para vos."], [9, "Con tantos lanzamientos, encontrar el tuyo no es fácil."], [16, "Game Access puede mostrarte juegos"], [20, "que quizá nunca habías oído nombrar."], [27, "Tenés filtros intuitivos."], [36, "Analiza qué juegos tenés y a cuáles jugás."], [46, "También tus pulgares arriba o abajo,"], [53, "y tus propias palabras, para conocerte."], [93, "Así arma tu perfil de gustos,"], [100, "para que lo uses con tu IA"], [106, "y encuentres juegos hechos para vos."]], "en": [[2, "Playing better means finding the right games for you."], [8, "With so many releases, finding yours isn't easy."], [13, "Game Access can show you games"], [17, "you may never have heard of."], [21, "You get intuitive filters."], [26, "It looks at what you own and what you play."], [33, "Also your thumbs up or down,"], [39, "and your own words, to get to know you."], [83, "That builds your taste profile,"], [89, "to use with your AI"], [95, "and find games made for you."]]}, "ia": {"es": [[2, "Tu IA entra por MCP y trabaja en tu Game Access."], [46, "Ya sabe qué te gusta, no hace falta contárselo."], [84, "Cada recomendación llega con su porqué."], [112, "Un informe en profundidad hecho para vos:"], [119, "por qué este juego te puede gustar."], [138, "Y con lo que opina la gente."]], "en": [[2, "Your AI comes in through MCP and works inside Game Access."], [36, "It already knows your taste."], [70, "Every pick comes with its reason."], [84, "An in-depth report made for you:"], [90, "why you might like this game."], [96, "Plus what players are saying."]]}, "manager": {"es": [[1, "Tener una colección de juegos implica trabajo."], [10, "Saber dónde está cada juego y a qué cuenta pertenece."], [24, "Cambiar de cuenta de Steam según el caso."], [42, "Aprovechar tus discos:"], [47, "cuáles para descargar y cuáles para jugar."], [55, "Hay archivos que borrar y espacio que aprovechar."], [68, "¿Tenés juegos instalados sin jugar?"], [73, "Te ayudamos a archivarlos,"], [99, "a cambiarlos de disco"], [106, "o a comprimirlos automáticamente."]], "en": [[1, "Keeping a game collection takes work."], [10, "Knowing where each game is and which account owns it."], [24, "Switching Steam accounts when you need to."], [42, "Making the most of your disks:"], [47, "which ones for downloads, which ones for playing."], [55, "There are files to delete and space to put to use."], [68, "Installed games you never play?"], [73, "We help you archive them,"], [99, "move them to another disk"], [106, "or compress them automatically."]]}, "jugar": {"es": [[1, "Tener cientos de juegos no sirve si no encontrás el de hoy."], [9, "Game Access te da distintas vistas de tu biblioteca,"], [14, "para que uses la que más te guste."], [19, "En grillas,"], [30, "en mazos,"], [88, "o en hexágonos."], [100, "Cada vista se puede configurar."], [119, "Y con el modo Big Screen,"], [125, "usás tu gamepad desde el sofá."]], "en": [[1, "Hundreds of games are no use if you can't find today's."], [9, "Game Access gives you different views of your library,"], [14, "so you can use the one you like best."], [19, "Grids,"], [30, "decks,"], [88, "or hexagons."], [100, "Every view can be configured."], [119, "And with Big Screen mode,"], [125, "you use your gamepad from the couch."]]}, "personalizar": {"es": [[1, "Pero las pasiones merecen más que una vista."], [8, "Merecen tus propias categorías y agrupaciones."], [15, "Son tus juegos: vos elegís cómo coleccionarlos."], [24, "Creá colecciones con distintos diseños."], [34, "Con SteamGridDB elegís la imagen de cada juego."], [47, "Hay colecciones de ejemplo:"], [52, "por ahora, de carreras y de RPG."], [72, "Y un lanzador moderno basado en dos diales,"], [100, "casi tan divertido como los juegos en sí."]], "en": [[1, "But passions deserve more than a view."], [8, "They deserve your own categories and groupings."], [15, "They're your games: you choose how to collect them."], [24, "Create collections with different layouts."], [34, "With SteamGridDB you pick each game's image."], [47, "There are example collections:"], [52, "so far, racing and RPG."], [72, "Plus a modern launcher built on two dials,"], [100, "almost as fun as the games themselves."]]}};
  const box = document.createElement('div');
  box.className = 'buddy';
  box.hidden = true;
  box.innerHTML = '<p class="buddy-say" role="status" aria-live="polite"></p><img class="buddy-head" src="../assets/robot-idle.png" alt="">';
  document.body.append(box);
  const say = box.querySelector('.buddy-say'), head = box.querySelector('.buddy-head');
  new Image().src = '../assets/robot-active.png';
  let calm = 0;
  const hide = () => { box.hidden = true; };
  const talk = (words) => {
    if (say.textContent === words) return;
    say.textContent = words;
    say.classList.remove('is-new'); void say.offsetWidth; say.classList.add('is-new');
    head.src = '../assets/robot-active.png';
    clearTimeout(calm);
    calm = setTimeout(() => { head.src = '../assets/robot-idle.png'; }, 2600);
  };
  document.querySelectorAll('#tour section').forEach((section) => {
    const v = section.querySelector('video'), lines = v && LINES[section.id];
    if (!lines) return;
    const update = () => {
      if (!section.classList.contains('is-active') || document.body.classList.contains('is-shut')) return;
      const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
      const n = lines[lang].filter(([t]) => v.currentTime >= t).length - 1, line = lines[lang][n];
      box.hidden = !line;
      if (!line) return;
      talk(line[1]);
    };
    ['timeupdate', 'seeked', 'play'].forEach((type) => v.addEventListener(type, update));
    // Al pasar de pantalla el video se pausa: la cabeza se va con él.
    v.addEventListener('pause', () => { if (!section.classList.contains('is-active')) hide(); });
  });
  // Un dato flotante mientras el robot habla del mercado: [desde, hasta] en segundos de cada copia.
  const FACT = { es: [[10, 34], 'Noviembre de 2026. Sumó 5.253 lanzamientos (unos 175 juegos por día)', 'Steam, según SteamDB'], en: [[9, 25], 'November 2026 added 5,253 releases (about 175 games a day)', 'Steam, via SteamDB'] };
  const fact = document.createElement('aside');
  fact.className = 'buddy-fact';
  fact.hidden = true;
  fact.innerHTML = '<p></p><small></small>';
  document.body.append(fact);
  const clip = document.querySelector('#descubrir video');
  if (clip) {
    const show = () => {
      const [[from, to], words, source] = FACT[document.documentElement.lang === 'en' ? 'en' : 'es'];
      fact.hidden = !(clip.closest('section').classList.contains('is-active') && !document.body.classList.contains('is-shut') && clip.currentTime >= from && clip.currentTime < to);
      fact.firstChild.textContent = words; fact.lastChild.textContent = source;
    };
    ['timeupdate', 'seeked', 'play', 'pause'].forEach((type) => clip.addEventListener(type, show));
  }
})();
