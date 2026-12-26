// La cabeza robot de la aplicación (la que muestra lo que hace la IA) flota sobre los videos y dice qué se está viendo.
// Solo texto en un globo: no pisa el sonido del video. [segundo, frase]; los tiempos son los de cada copia de cada idioma.
(() => {
  const LINES = {"proteger": {"es": [[2, "¿Hay chicos en casa? Tú pones las reglas."], [8, "Decides cuánto filtrar, violencia incluida."], [18, "Tu hijo entra con su cuenta y sus horarios."], [40, "Solo ve los juegos que tú apruebes."], [56, "Y cada juego puede tener su propio límite."], [70, "Todo bajo tu clave de padres."]], "en": [[2, "Kids at home? You set the rules."], [8, "You decide how much to filter, violence included."], [18, "Your child signs in with their own account and hours."], [40, "They only see the games you approve."], [56, "And any game can have its own limit."], [70, "All locked behind your parent key."]]}, "descubrir": {"es": [[4, "¡Hola! Te acompaño en el recorrido."], [15, "Todo el catálogo, en un solo lugar."], [26, "Escribes y aparece: sin vueltas."], [44, "Tus pulgares afinan lo que la tienda te muestra."], [66, "Cada día con novedades queda en el calendario."], [93, "Tu gusto, dibujado en un mapa."], [104, "Se arma con lo que juegas y lo que escribas."]], "en": [[4, "Hi! Let me show you around."], [12, "The whole catalog in one place."], [19, "Type, and it's there."], [30, "Your thumbs tune what the store shows you."], [58, "Every day with new games stays on the calendar."], [83, "Your taste, drawn as a map."], [95, "Built from what you play and what you write."]]}, "ia": {"es": [[2, "Tu IA entra por MCP y trabaja en tu Game Access."], [46, "Ya sabe qué te gusta, no hace falta contárselo."], [84, "Cada recomendación llega con su porqué."], [112, "Un informe en profundidad hecho para vos, explicando por qué este juego te puede gustar."], [138, "Y con lo que opina la gente."]], "en": [[2, "Your AI comes in through MCP and works inside Game Access."], [36, "It already knows your taste."], [70, "Every pick comes with its reason."], [84, "An in-depth report made for you, explaining why you might like this game."], [96, "Plus what players are saying."]]}, "manager": {"es": [[1, "Ahora, el orden de la casa."], [10, "Lo instalado y lo de tus cuentas, todo junto."], [24, "Cada juego guarda su historial."], [42, "Lo que ya tenías en tus discos también entra."], [55, "De un vistazo: qué está ocupando tu espacio."], [68, "Lo que hace tiempo no abrís se comprime solo."], [99, "¿Un disco lleno? El juego se muda."], [107, "Y mientras tanto, sigues usando la app."]], "en": [[1, "Now, housekeeping."], [10, "What's installed and what's in your accounts, together."], [24, "Each game keeps its history."], [42, "Games already on your disks come in too."], [55, "At a glance: what's taking your space."], [68, "Games you haven't opened in a while compress themselves."], [99, "A full disk? Move the game."], [107, "And you keep using the app meanwhile."]]}, "jugar": {"es": [[2, "Mira tu colección de distintas maneras, según tu preferencia."], [46, "Cada lista tiene sus ventajas y vibra diferente."], [86, "Elige una vista o una colección como pantalla de inicio."], [117, "Modo Big Picture: siéntate en tu sofá y controla todo con tu mando."], [141, "Con distintos criterios para ordenar y filtrar."]], "en": [[2, "See your game collection in different ways, whatever you prefer."], [46, "Each list has its strengths and its own vibe."], [86, "Choose a view or a collection as your start screen."], [117, "Big Picture mode: sit back on your couch and control it all with your gamepad."], [141, "With different ways to sort and filter."]]}, "personalizar": {"es": [[1, "Agrupa tus juegos en colecciones, por los géneros que elijas."], [48, "Y dale a cada una su propio estilo."]], "en": [[1, "Group your games into collections, by the genres you choose."], [48, "And give each one its own style."]]}};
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
})();
