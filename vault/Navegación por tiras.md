# Navegación por tiras

Plan para reemplazar la navegación principal por el modelo de «tiras» (el *slice navigator*
que devolvió Stitch). La decisión está tomada (Seba, 2026-11-20); esto es cómo se hace y
quién hace cada parte.

---

## 1 · Por qué se cambia

La navegación de hoy no está fea, pero tiene tres defectos concretos:

1. **Es grande y le quita foco al contenido.**
2. **No tiene modo plegado:** es todo o nada.
3. **En ventanas que no son apaisadas y anchas se rompe:** las partes se apilan y no se entiende.

Y hay un cuarto, de fondo: el **tercer nivel de navegación** nunca quedó bien. La forma de copa
y lupa costó mucho tiempo y sigue sin convencer.

El modelo de tiras resuelve los cuatro, y además es **menos código del que hay hoy**.

---

## 2 · Hechos de arquitectura ya verificados

No hace falta volver a averiguarlos.

- `navigation/NavigationShell.tsx` son **tres zonas**: `SceneNavigation` (columna 1),
  `ga-nav-activity` (columna 3) y **el contenido, que queda FUERA de la capa del shell** —está
  escrito en el comentario de la línea 98—. Por eso **las pantallas de destino no se tocan**:
  siguen dibujándose en el centro igual que hoy. Esto es lo que hace que el cambio sea acotado.
- **Se mantienen tal cual** `navigation/navigationTree.ts` (el árbol de modos y secciones, 101
  líneas) y `navigation/navigationSelection.ts` (la lógica de selección, 114). Cambia cómo se
  dibuja, no la estructura.
- **Lo que este modelo reemplaza, cuando esté completo:**

  | Archivo | Líneas |
  |---|---|
  | `SceneNavigation.tsx` | 387 |
  | `scene-frame.css` | 307 |
  | `navigation-shell.css` | 257 |
  | `NavigationShell.tsx` | 144 |
  | `ModeBar.tsx` + `SceneModeDock.tsx` | 127 |
  | **Subtotal** | **1.222** |

- **El tercer nivel también está adentro del shell viejo:** `SubmodeLens.tsx` (236),
  `sectionSwap.ts` (155), `submode-lens.css` (79), `lensShape.ts` (38), `lensOpen.ts` (36) =
  **544 líneas**. La lupa se dibuja desde `SceneNavigation.tsx:380`, colgada del botón de
  sección, y el intercambio desde `SectionPanel.tsx`: las dos piezas que el modelo de tiras
  reemplaza. O sea que **esas 544 líneas se van con el shell**, sin necesidad de un paso aparte
  (Seba, 2026-11-20).
- **Atajos de teclado:** no existen en la navegación de escritorio (busqué Tab y Ctrl). Lo que
  sí existe es la capa de entrada de Big Picture —`gamepadInput.ts`, `InputSourceArbiter`,
  `BigPictureRail`—, que ya resuelve foco y navegación por mando y teclado. Hay de dónde copiar.
- **Los sabores no se ven afectados:** cambian colores, letras y formas por tokens, así que un
  shell nuevo que lea los mismos tokens los mantiene andando sin tocarlos.

---

## 3 · Cómo funciona

1. Al abrir, se ven las **cuatro tiras** (Catálogo, Librería, GameAccess, Ajustes). Es una
   **capa por encima**: mientras está, no se muestran la columna central ni la de actividad.
2. Cada tira tiene **dos estados**: *enfocada* (puntero o teclado encima: se extiende hasta la
   mitad) y *abierta de verdad* (clic), que se despliega como un acordeón.
3. Al abrir una de verdad: la capa se va, la **columna 1 pasa a ser esa tira semi-colapsada**
   con el nombre en vertical, el contenido aparece en el centro y la actividad queda a la
   derecha como ahora. La tira achicada se integra con el contenido con un fade.
4. **Los dos niveles van adentro de la tira** (Seba, 2026-11-20). Cada tira ocupa todo el alto y
   hasta un 25 % del ancho —menos si el monitor no da—, y en ese espacio caben los dos niveles,
   que es justamente lo que no entraba en el panel chico de hoy:
   - **Nivel 2, las secciones:** en el cuerpo de la tira, dentro del componente de navegación
     padre.
   - **Nivel 3, los subítems:** botones redondos **alineados en vertical sobre el lado
     izquierdo**, cerca de donde se colapsó el panel.
   - **Cómo se dibuja cada uno queda abierto** y se decide mirándolo en P2: botones con forma
     (hexágonos, círculos), un componente que se expanda con el puntero, o un tabset horizontal o
     vertical. El nivel 3 **no son secciones distintas**, son subdivisiones de una pantalla que
     concentraba demasiado (el Library Manager: categorías, descargas, espacio libre, multidisco),
     así que se comportan como pestañas de esa pantalla. Descartado el mini LED: es muy retro para
     esto.
   (En Librería el nivel 3 serían además las colecciones, que **hoy no están implementadas en
   absoluto**: o sea que esos botones no reemplazan nada, agregan algo que falta igual.)
5. Un **botón visible y accesible** vuelve al estado de las cuatro tiras. Transiciones baratas.
6. Cuando no hay ancho, las tiras inactivas **no se muestran**: alcanza con la tira actual en la
   columna 1 y el botón de volver. Tiene que verse bien en ventanas angostas y altas, que es
   justamente lo que falla hoy.

---

## 3b · Uso regular y secundario: la botonera del marco

**Decisión de Seba, 2026-11-20.** No todo lo que hoy es un modo tiene el mismo peso. Catálogo y Librería (con las
colecciones adentro) son **páginas de uso regular**: ahí se pasa el tiempo, se navega y se consume contenido; son el
propósito de la aplicación. Configuración, Soporte, Cuenta y las Novedades del proyecto son **secundarias**: se ven una
vez y se sale. Es la división de un videojuego entre el juego y los ajustes.

Configuración, además, no es una página como las otras: es una sección, no tiene contenido que mirar.

**Lo secundario sale de las tiras y pasa a `GaSmoke`**: un lugar al que entrás y del que salís, con su propio botón de
cerrar en la esquina, subsecciones adentro y barra de desplazamiento cuando una es larga. Las subsecciones se arman
**como las de la ficha de juego** (§4.43): paneles de distinto tamaño que se adaptan a su contenido, y los que no
tienen nada que mostrar ni se expanden. Ese patrón ya está hecho y mirado; no hay que inventarlo.

### La botonera

Va **arriba a la izquierda**, extendiendo el marco hacia adentro, como ya se hizo una vez. La derecha quedó descartada
con motivo: ahí están los botones de ventana (`--window-chrome-height`, 34 px), los avisos del catálogo
(`.ga-catalog-notices`, `top: chrome + 58px; right: 24px`) y la columna de Actividad entera. Un engranaje al lado del
botón de cerrar es un clic equivocado esperando, y Actividad es «qué pasa ahora», no «cómo es la app».

- **El marco tiene su propio estilo** (Seba): es otro tipo de hardware, no tiene por qué seguir el estilo gráfico de la
  pantalla de adentro. Por eso acá **sí van los mini LED**, que para el contenido quedaban demasiado retro.
- **Tira de LEDs**: marco rectangular, la esquina **angulada en el sentido opuesto** a las de los paneles (no
  redondeada). Adentro, **parantes** que separan cada botón sin cerrarlo del todo: delimitan sin encerrar.
- **Cuatro botones**: Ayuda · Cuenta · Configuración (engranaje) · Game Access (novedades del proyecto).
- **El componente ya existe**: `examples/matriz-led/icono-led.js` (idéntico al de `examples/colmena/`). Es un custom
  element de 550 líneas que dibuja un SVG o PNG como matriz de LEDs sobre canvas, con `pulse()` para el clic,
  `reveal-mode` para la entrada y `text=` para un rótulo que corre.

### Lo que quedó hecho (P7, 2026-11-20)

- **No es una pantalla LED, son cuatro botones físicos** (Seba): se probó la tira con una pantallita LCD adentro y
  quedaba peor; una pantalla táctil en el exterior de una tablet de metal no tiene sentido. Cada botón es la tecla de
  SVG que ya existía, `GaPadButton` (GUI_DESIGN §4.42), con el display de LEDs directo sobre su cara. Se probó también
  una ventanita de vidrio adentro de la tecla y se descartó: el display es opaco, así que el vidrio quedaba entero
  detrás y solo sumaba una línea.
- **El panel se funde con la esquina de verdad.** Para eso hubo que tocar `frameGeometry.ts`: `tabMerge` solo dejaba
  que una pestaña **de abajo** se tomara la esquina, así que las de arriba se recortaban a `inset + corner + join`
  (46 px) y quedaba un escalón al lado del vértice. Ahora arriba también, y la marca naranja grabada acompaña a la
  diagonal nueva, debajo del panel (`accentPath` en `DeviceFrame.tsx`). Ninguna esquina del panel es de 90°.
- **El contenido no se corre**: la pantalla dibuja como si la esquina no existiera y el panel tapa lo que haya detrás.
  Bajar la columna izquierda era perder superficie útil.
- **Medidas**: panel 194 × 52, teclas de 40, display 76 % de la cara, borde de la tecla 4,5 % de su alto y sombra
  angosta (2 px de caída, 3 de difuminado) para darle volumen contra el metal. Color de los LEDs, dorado cobrizo
  (`--ga-tools-led`, `#e0a44c`), pasado al componente por atributo.
- **Definición: 16 LEDs.** `density` es *cuántos* LEDs, no de qué tamaño, y el componente rehace la grilla en cada
  cambio de tamaño y de DPR. Medido: el display mide 30 px de CSS, que con DPR 1,5 son 46 px de lienzo; a 38 LEDs cada
  uno queda en 1,2 px y se funden (la «i» se volvía una mancha), a 16 miden 2,9 px y se cuentan. Para más LEDs
  visibles hay que agrandar la tecla, y eso se descartó.
- **Íconos**: perfil y engranaje salen de `examples/iconos-game-access/` (`usuario.png`, `configuracion.png`); la «i»
  sola y el signo de pregunta se dibujaron acá (`public/ga/botonera/info.svg` y `pregunta.svg`), porque los del set
  traen el círculo pegado y la matriz lo encendía entero. Los cuatro con el lienzo ajustado al dibujo, para que pesen
  igual.
- **Dos parches a nuestra copia** (`public/ga/icono-led.js`, cargada desde `index.html` con una versión en la URL
  porque el navegador la cachea):
  1. `brightness` no se aplicaba con un color fijo, solo con `color-mode="source"`; con un ícono de trazo fino la
     matriz quedaba apagada.
  2. El latido tardaba: la onda nacía en el centro y tardaba **1,6 s** en llegar al borde, con una subida de 240 ms.
     Ahora, 260 ms de recorrido y 100 de subida, así sale con el clic.
- **Sin animación de entrada** (`reveal-ms="0"`): es un control permanente, y el «reveal» se queda a medias cuando la
  ventana no está al frente, porque depende de cuadros que el navegador no entrega en segundo plano.
- **Un detalle de montaje que costó encontrar**: la botonera iba dentro de la capa del shell (`z-index: 50`), que es un
  contexto de apilado, así que el metal del bisel la tapaba entera por más z-index que tuviera adentro. Va por portal
  al `body`, como el resto del marco.

### Novedades del proyecto contra avisos de la aplicación

Son **dos cosas distintas** y no se mezclan (Seba):

- **Novedades del proyecto** (Game Access, en la botonera): lo que publicamos para los suscriptores —qué se va a
  implementar pronto, cambios en las condiciones—. No son avisos: son publicaciones.
- **Avisos de la aplicación** (la campanita de la barra de estado, abajo a la derecha): actividad de la app, de la
  familia de la columna de Actividad. Se queda donde está.

«Ayuda», que hoy vive en la barra de estado, se muda a la botonera para no quedar duplicada.


---

## 3d · Navegación por verbos y tiras como composición (Seba, 2026-11-21)

**Los modos se nombran por lo que el jugador va a hacer**, no por dónde vive el contenido:

| Modo | Subsecciones |
|---|---|
| **Explorar** | Catálogo · Búsqueda smart · Sugerencias de la guía · Juegos nuevos · Perfil de gustos |
| **Jugar** | Todos (grilla) · Vistas (mazos, hexágonos) · Colecciones y por género |
| **Administrar** | Juegos (lista-detalle) · Descargas · Espacio y discos |
| **Control parental** | Juegos · Tiempo · Filtro |

- **Librería se parte en dos**: Jugar sube a modo propio; Descargas y el Manager pasan a Administrar.
- **El perfil de gustos va en Explorar**, al lado de las sugerencias: es la materia prima que se le manda a la guía
  (historial y gustos), así que sin guía no significa nada. Además deja juntas las tres funciones de PLUS.
- ~~**Control parental sube a primer nivel**~~ **dado de baja el 26/11**: ver «Los pilares y la portada de
  información», al final de esta sección. El motivo de entonces —argumento de venta para los padres, y enterrado en
  Configuración no se encuentra— sigue en pie; lo que cambió es por dónde se resuelve.
- **El panel del personaje no se borra. Rescatado el 26/11**, antes de barrer el shell viejo:
  `collections/FigureStage.tsx` + `collections/figure-stage.css`. Se llevó el resplandor, la palabra parada, el
  anillo, las partículas, la figura, el humo y el paralaje del puntero, con sus cuatro animaciones (vivían en
  `scene-frame.css`, que se va). No se llevó la gota del menú ni la lupa: eso es navegar, no decorado. Se mira en el
  navegador con `?figureDemo`, igual que la hoja de íconos con `?iconDemo`. Queda para que el jugador arme una
  colección: elige el personaje, el fondo y cómo se reparten los juegos en el medio.

**Sin estado intermedio.** El hover que extendía una tira hasta media pantalla se saca: al apuntar, el blanco se movía
y las otras tiras se corrían solas. Las tiras dejan de ser el selector y pasan a ser la columna del modo abierto.

**El selector es otra botonera del marco**, abajo al centro, con las mismas teclas de LED que la de la esquina
(§3b): acceso directo a cada uno de los cuatro modos. Hecha (`components/ga/FrameModes.tsx`, 2026-11-22): el bisel la
envuelve como una pestaña más (`DeviceFrame.tsx`) y la tecla del modo en el que estás queda encendida.

Los íconos, y por qué:

| Tecla | Ícono | Por qué |
|---|---|---|
| Explorar | un mapa plegado | La brújula se leía como un **reloj** (Seba, 2026-11-22). La lupa queda descartada porque es el dibujo de Catálogo, una de sus secciones. |
| Jugar | play, en verde | Es el modo al que el jugador vuelve siempre. Verde dice «andá»; el rojo diría «pará». |
| Administrar | la llave inglesa del set de la app (`herramienta.png`) | El disco es el dibujo de **Espacio**, sección suya; la lista, de Inventario, y la flecha de bajada, de Descargas. Los libritos dirían «librería», que ahora es Jugar, y el engranaje, configuración. |
| Control parental | la cabeza de un osito | El nene del set se leía **igual que el usuario**, y a esta resolución una cara no entra. Las dos orejas hacen la silueta inconfundible. |

**Dos reglas para cualquier ícono de LED que venga después**, las dos aprendidas a los golpes:

1. **El ícono de un modo no puede ser el de una de sus secciones.** Si no, el padre dice lo mismo que uno de sus hijos.
2. **A ~13 LEDs de lado solo se entiende una silueta maciza.** Nada de anillos (se leen como relojes), líneas finas,
   caras ni detalles. Antes de meter un ícono conviene bajarlo a 13 × 13 y mirarlo: así se descartaron la brújula, los
   binoculares (quedaban como una «H»), las huellas, el cohete y el nene.

**Las teclas son un bloque, no cuatro botones sueltos** (Seba, 2026-11-22). Las de los extremos redondean su lado de
afuera, las del medio son cuadradas, y entre todas forman un volumen, como la botonera de un aparato de los noventa.
Sale de recortar el bloque entero (`overflow: hidden`) y separar las teclas con un surco. Dos razones: se recupera el
espacio que se iba en separaciones y bordes —el ícono entra casi del tamaño de la tecla, y a esta resolución cada
píxel se nota— y las cuatro quedan **del mismo alto**: una más alta que las otras quedaba rara.

### Apagada (Seba, 2026-11-27)

La botonera del marco **quedó apagada**: con la barra de navegación contra el borde izquierdo
(`navigation/NavRail.tsx`) era redundante. De las cuatro teclas se rescató **Big Picture**, que ahora vive al pie de
la barra, al lado del botón que la pliega; no va entre los modos porque no es un lugar del árbol —no se «está» en
Big Picture, se entra y se sale—.

El componente, su CSS y sus íconos siguen en el repositorio hasta decidir si se borran del todo. Con la botonera
fuera, el hueco del centro de la barra de estado se cierra solo: su ancho lo mide el marco y sin ella da cero.

Lo de abajo es cómo quedó mientras estuvo en uso.

### Las cuatro teclas (Seba, 2026-11-22)

**Las funciones son fijas**: inicio, jugar, menú y Big Picture. Esa es la regla y no se negocia por pantalla. La
razón: lo único que justifica una tecla física al borde de la pantalla es que siempre haga lo mismo; en cuanto cambia
según el contexto se pierde la memoria muscular, y entonces es peor que un botón en pantalla, porque además está
lejos del contenido. Las teclas blandas de los celulares viejos murieron por eso. Quedaron descartadas, por lo mismo,
las ideas de que las teclas fueran 1-2-3-4 en la capa de tiras, o anterior/siguiente y play/pausa según el contenido:
esos son controles del contenido y van pegados al contenido.

| Tecla | Qué hace | Ícono |
|---|---|---|
| Inicio | Vuelve a las cuatro tiras. **Antes no había forma de volver ahí**: una vez que entrabas a un modo, no se salía. | una casita (dibujada acá: la del set tiene chimenea y a 13 LEDs queda como un bulto en el techo) |
| Jugar | Acceso directo al modo. | el play, en verde |
| Menú | Abre las secciones de la pantalla en la que estás. | tres rayitas |
| Big Picture | Entra y sale del modo. La botonera **no** se esconde en Big Picture, así que la misma tecla es la salida, y sale por el mismo camino que F11 y el botón de la barra: preguntando antes. | los cuatro vértices |

**Lo único contextual es qué hay adentro del menú.** Cuando esa lista cambia, el ícono se vuelve a dibujar rayita por
rayita para avisarlo; donde no hay menú (la capa de tiras, por ejemplo) la tecla se apaga y queda un punto. El aviso
va solo en el cambio, no en cada navegación: avisar siempre es no avisar nada.

El menú es un rectángulo del ancho exacto del bloque, apoyado encima, como parte del BIOS de la tablet. Vale la pena
saber que **donde la tira-columna está a la vista, el menú repite lo que ella ya muestra**: su razón de ser es donde
la columna no está —ventana angosta, Big Picture, adentro de la ficha de un juego—.

La botonera no es la única forma de navegar: las tiras y las filas de la columna siguen funcionando igual.

**La barra de estado se abre al medio.** La pestaña de esta botonera no cuenta para cuánto entra el bisel por abajo
(`DeviceFrame.tsx`): está al centro, y subir toda la barra por ella dejaba un hueco muerto contra el borde. En vez de
eso la barra baja hasta el bisel como siempre y se parte en dos mitades con un hueco del ancho de la botonera en el
medio (`--ga-modes-w`, que mide el marco), así no se imprime nada detrás de ella (Seba, 2026-11-22).

### Abrir un modo es un movimiento (Seba, 2026-11-22)

El orden lo definió Seba y es lo que hace que se lea como **una sola pieza que se transforma**:

1. **Primero el relevo, invisible.** El fondo del modo (`.ga-slice-stage`) se pone exactamente donde está la tira
   elegida. Son el mismo dibujo —mismo degradé, mismo satinado, mismo tamaño—, así que no se nota: una se volvió la
   otra. La capa de tiras **se queda montada** y la elegida se esconde.
2. **Después, todo a la vez.** Las tres que no se eligieron se van: primero hacia el centro y después hacia los
   costados hasta salir. Son columnas de una misma tabla, así que las de más al centro van **por encima** de las de
   afuera. Al mismo tiempo el fondo del modo **se estira hasta ocupar toda la pantalla**: esa superficie pasa a ser
   el fondo de la aplicación, y lo que lleva el título y los subítems queda donde va la primera columna.

Alto no se anima: la tira y el fondo ocupan la misma franja vertical, así que solo viajan el ancho y el lugar.

**Cuatro cosas que costaron, todas del mismo tipo —el cuándo, no el qué—:**

1. **Flip entre las dos pantallas no sirve.** React desmonta la capa de tiras y monta la columna en el mismo paso,
   así que a la hora de animar las tiras ya no están en el DOM: desaparecía todo de golpe.
2. **El cambio de tira y el de pantalla no llegan en el mismo paso.** El efecto que anima corre una primera vez
   cuando el fondo del modo todavía no existe. Si ahí se descarta la medida de la tira, el viaje se queda sin punto
   de partida. Se espera a la vuelta siguiente, con un plazo de 1,5 s para no quedar nunca trabado.
3. **La cola de transiciones pisa el `onComplete` de la timeline** (`transitions.ts` hace
   `eventCallback("onComplete", …)`). Lo que haya que hacer al final va en el `.then()` de `queueTransition`, nunca
   en la timeline.
4. **El fondo del modo no puede vivir adentro del shell.** El shell es una capa en `z-index: 50` por encima de la
   aplicación; ahí adentro, el fondo tapaba el contenido. Va al `body`, en `z-index: -1`, que es donde va un fondo.

Y una menor: mientras la capa de tiras se queda para animarse, **su propio fondo tiene que apagarse**, o cubre la
pantalla entera.

Con el movimiento reducido no se anima nada: el cambio es instantáneo.

Para que la palabra no dé un salto, **la de la columna se dibuja igual que la de la tira**: vertical, misma letra y
mismo color, grande contra el borde izquierdo, como en la barra de Escena.

### El fondo provisorio de cada tira (Seba, 2026-11-22)

Hasta que esté el arte de cada modo, la tira se pinta sola: **el degradé de su propio color** —un halo arriba y una
caída en diagonal hacia el vacío— y encima una **capa satinada**, dos barridos anchos en diagonal y un tejido apenas
insinuado, para que no sea un plano muerto y se pueda juzgar la composición antes de tener imágenes.

Dos cosas aprendidas ahí, las dos del mismo tipo:

- **Un token del tema no puede nombrar adentro una variable que solo existe en el elemento.** Puse el degradé en
  `:root` con `var(--ga-mode)` adentro y se perdió el color: esa variable se resuelve contra `:root`, donde no está,
  y quedaron las cuatro tiras grises. El degradé se arma en `slice-nav.css`, que es donde `--ga-mode` existe.
- **`soft-light` casi no se ve sobre un color oscuro saturado.** El satinado es luz que se suma, así que va con
  `screen`.

### Las tiras como composición

Con cuatro modos y el selector afuera, cada tira tiene espacio para mostrar **una imagen por subsección**, como un
layout de revista: composición libre, no una lista. Al navegar entre paneles se corren, se agrandan y se colapsan
(animación tipo Slide Revolution), y puede haber secciones con videítos integrados.

Dos cosas a tener en cuenta, que no son el movimiento:

1. **El movimiento es barato; el arte no.** GSAP Flip ya está en la app y hace exactamente esto. Lo caro es que cuatro
   modos por cuatro o cinco subsecciones son unas **dieciocho imágenes**, y la ficha de medidas del Modelo B (§6,
   tarea 4) estaba escrita para cuatro.
2. **Los videos, de a uno.** Solo en el panel abierto, en pausa al colapsarse y locales (la CSP permite `media-src
   'self'`, nada de afuera). Ya hubo un parpadeo por tener tres desenfoques grandes por cuadro ([[Log]], 2026-10-23):
   varios videos a la vez son la misma trampa.

### La barra reemplaza a las tiras (Seba, 2026-11-26) — hecho

Las tiras obligan a **volver a la portada** para cambiar de lugar. Ese paso de más no se nota al mirarlas, se nota al
usarlas, y la pantalla a la que el jugador vuelve siempre es Jugar. Así que las tiras salen y la columna 1 pasa a ser
una barra con el árbol entero: niveles 1 y 2 siempre a la vista, y el 3 colgando de la sección elegida. Se sabe dónde
se está parado y se salta a cualquier lado sin pasar por ningún lado.

**Angosta es como está normalmente** (Seba, 2026-11-26): una tira de dibujos del ancho de un ícono contra el borde,
con el nombre en el tooltip, y el lugar desplegado muestra sus subdibujos, un escalón más chicos, debajo del suyo.
Ancha —la tecla de abajo— agrega los nombres y nada más: es el mismo menú, no otro. Lo que elija el jugador se
recuerda.

Tres estados, **independientes a propósito** —mezclarlos es el error que después no se encuentra—: **desplegado** es
el contorno del lugar; **pertenencia**, la franja de color de cada fila; **elegido**, el relleno, y lo lleva una sola
fila. El lugar donde se está se despliega solo.

**Un solo ítem elegido.** El relleno lo lleva una fila y nada más. Puede haber varios lugares desplegados a la vez
—eso es el contorno— y no se confunde con estar parado ahí.

**El tercer nivel no va en la barra**: se resuelve en la sección que se expande o adentro de la página, según el caso.

**Dónde va la barra**: pegada al borde izquierdo **de adentro del marco** (`--ga-frame-left`), de alto completo hasta
el borde de abajo, y arrancando debajo de la tira de teclas del marco, que no se tapa. Sin los márgenes del shell:
esos eran del layout anterior y la tenían encuadrada. El contenido y la barra de estado empiezan donde ella termina.

**La paleta es de tierra** (`--ga-rail-*` en el sabor): los colores de la escena, sobre el fondo oscuro y en
superficies chicas, salen pastel, así que cada uno se mezcla con el ocre del sabor. Y las filas son **cuadradas**:
tan altas como ancha es la barra.

**La barra no vive adentro de nada** (Seba, 2026-11-26). Se fue también `.ga-slice-stage`, el panel grande que era la
tira estirada haciendo de fondo de la aplicación, y con él `slice-nav.css` entero. La barra es una columna finita
contra el borde izquierdo y nada más; ese panel, si vuelve, será el fondo de la columna 2 cuando exista, no el
contenedor del menú. La chapa del plan se corrió al borde derecho del contenido: sobre una columna del ancho de un
ícono no entra.

Qué quedó en el código:

- Nuevo: `navigation/NavRail.tsx` y `navigation/nav-rail.css`, con sus medidas en `templates/base.css`
  (`--ga-rail-*`). El color de cada lugar sale de los tokens que ya tenía cada modo.
- Los dibujos: `sceneSectionIcons.tsx` ahora tiene **todas** las secciones y también los lugares. Antes faltaban
  nueve (catálogo, todos, vistas, colecciones, inventario, espacio y las tres de parental), que se dibujaban vacías.
- Se fueron, y con ellas unas 1.200 líneas: `SliceLayer`, `ModeSlice`, `SceneNavigation`, `SubmodeLens`,
  `SceneModeDock`, `ModeBar`, `useSceneModeExit`, `submode-lens.css` y `sliceNav.ts`. Casi todo eso ya estaba muerto
  desde el arreglo del engranaje; la barra fue la excusa para barrerlo.
- Se fue también **la animación de abrir una tira**: sesenta líneas de GSAP con una red de seguridad de 1,5 segundos
  y un comentario que listaba lo que no funcionaba. No estaba mal hecha: peleaba contra React, que desmonta la capa
  de tiras en el mismo paso en que monta la columna. Sin dos pantallas que intercambiar, el problema no existe.
- **Dónde se está lo dice la pantalla puesta** (`shellMode`), no un estado aparte. `sliceNav.ts` guardaba un segundo
  lugar que podía discrepar del primero, y discrepaba: la barra decía Jugar mientras el contenido mostraba
  Novedades. Una sola fuente.

Lo que todavía no hace: imágenes, movimiento y personalización. Eso va en la columna 2, cuando haya arte.

Lo que falta decidir aparte: **con qué pantalla abre la aplicación**. Ya hay mecanismo —`startupPreferences.ts`,
Configuración › Apariencia, `home | catalog | library`—, así que el check «abrir en información» es ponerle el
nombre nuevo y cambiar el valor por omisión.

---

### La paleta manda el color (Seba, 2026-11-26) — hecho

**Los colores por modo ya no existen.** Cada modo traía el suyo fijo en el sabor —el ámbar del catálogo, el rojo de
la librería, el celeste, el verde menta— y de ahí salía todo el resalte de la aplicación: los bordes, las fichas,
los botones, la columna de Actividad. Eran de la versión Escena y chocaban con cualquier fondo que no fuera negro.

Ahora manda la **paleta** (`navigation/paletteLook.ts`), que son **dos degradés**: el del **fondo**, que pinta toda
la aplicación de un solo difuminado, y el del **resalte**, que es con lo que se dibuja lo elegido y lo activo.
Escribe `--ga-app-center/-edge`, `--ga-mode`, `--ga-mode-start/-end` y `--ga-accent` en el documento.

- **Por ámbito**: la aplicación entera, la ficha de juego, y cada vista de Jugar (`play:<sección>`); las colecciones
  tienen su forma reservada (`collection:<id>`) para cuando existan. Lo que no tiene paleta propia usa la de la
  aplicación, y un botón copia la que estás viendo al ámbito de la aplicación.
- **La barra de navegación va aparte**: el color de cada lugar se elige uno por uno, porque ahí el color no es
  decoración, dice de qué lugar es cada fila. De fábrica, Jugar en verde.
- Seis paletas armadas de arranque; la de fábrica es la de fósforo ámbar.
- Se edita en Configuración › Apariencia › Estilo (`navigation/PaletteSettings.tsx`).

Lo que quedó sin tocar: `sceneLook.ts` sigue guardando los degradés por modo del modelo viejo. No lo borré porque
todavía lo usan la pantalla de Apariencia vieja y las figuras; hay que barrerlo cuando esa pantalla se rehaga.

---

### Los pilares y la portada de información (Seba, 2026-11-26)

**Control parental se va de las tiras.** No porque sobre, sino porque **no es un modo de uso: es una configuración**.
La regla de esta sección dice que los modos se nombran por lo que el jugador va a hacer, y «control parental» no es
algo que el jugador vaya a hacer: es algo que deja puesto una vez y no vuelve a tocar. Ponerlo de cuarta tira
contradecía la política de navegación que esta misma sección fija. La intención era que se viera y se llegara; el
lugar estaba mal.

Entonces **la portada queda con tres tiras**: Explorar, Jugar, Administrar. Tres verbos.

**Las pantallas del control parental pasan a Configuración, de primer nivel** (Seba, 2026-11-26): un acceso en la
columna izquierda de Configuración, **al mismo nivel que General, Apariencia y Plugins** —no colgado adentro de
ninguna de ellas—. En el árbol es una sección más de `settings` en `SECONDARY` (`navigationTree.ts`), con sus
pestañas: Juegos, Tiempo, Filtro.

Queda repartido en dos lugares, y cada parte donde le toca: **lo que se configura, en Configuración; lo que explica
qué es y para qué sirve, en información.**

**Y lo que estaba a la vista pasa a verse donde corresponde: la pantalla de información**, la que se abre con la
tecla **i** de la botonera del marco. Hoy es Novedades. Pasa a ser **qué es Game Access**: un artículo con una
sección ilustrada por cada pilar de funcionalidad —un infográfico, no una lista de texto—, y cada una con un enlace
que lleva a esa función. El control parental es uno de esos pilares, de los mayores. Ahí se vende, y desde ahí se
llega.

Los pilares, que son las categorías de funciones que ofrece el programa:

| Pilar | Qué incluye |
|---|---|
| **Personalización gráfica** | Portadas intercambiables con SteamGridDB · colecciones propias · el modo mazo de cartas · el modo colmena |
| **Gestión de la colección** | El gestor de inventario · descargas · espacio en los discos · congelar juegos |
| **Descubrimiento asistido por IA** | La búsqueda asistida y las sugerencias de la guía |
| **Control parental** | El control de tiempo de los chicos |

Dos consecuencias de código, las dos chicas:

- La botonera de modos del marco (`components/ga/FrameModes.tsx`) queda con **tres** teclas, y el ícono de la
  cabeza de osito sale de la tabla de arriba. La regla del bloque de teclas (mismo alto, extremos redondeados) no
  cambia.
- La capa de las tiras es flex y el `zIndex` sale de `NAVIGATION.length` (`SliceLayer.tsx`): con tres anda sin tocar
  CSS, y los números se renumeran solos 01–03 (`sliceNumber`).

**Que se instale o no es otra cuestión**, y queda aparte: que el instalador pueda no traer el modo niños sigue
teniendo sentido (ver abajo), pero ya no es lo que resuelve el problema de la portada. La portada se resolvió
sacándolo de ahí.

- La casilla que **ya existe** en el instalador no es esa: dice «Activar el control parental (oculta los juegos para
  adultos)» y escribe `ParentalDefault`, que lee `parental_lock.rs`. Decide si el **filtro de juegos para adultos**
  arranca prendido, no si el modo niños se instala.
- «No instalar los módulos» casi no existe: la aplicación es un ejecutable y un bundle, así que `KidWizard`,
  `KidScreen`, `KidTime` y los demás viajan adentro se usen o no. Lo único que de verdad puede no copiarse es
  `runtime\kid-account.ps1` y el gancho de desinstalación que limpia las cuentas de los chicos.
- Si se hace, va como `GuideRedirect`: una llave en `HKLM\Software\gameAccess` con el valor por defecto del
  instalador, **y que se pueda dar vuelta desde Configuración**. El de 28 años sin hijos a los 33 tiene uno: una
  decisión de un minuto en el instalador no puede quedarle clavada para siempre.

---

---

## 3c · Una sola interfaz viva (Seba, 2026-11-21)

Había **tres generaciones** conviviendo: la anterior a Escena, Escena, y las tiras. La primera no vivía en una carpeta
sino en 24 ramas condicionales repartidas en 11 archivos, colgando de `navigationShellEnabled()`, con pantallas
duplicadas enteras (dos fichas de juego, dos paneles de actividad). No la usaba nadie —en la app compilada la bandera
estaba siempre encendida— y solo servía para que las vistas previas de navegador mostraran una interfaz vieja.

**Se borró entera el 2026-11-21**, con la bandera. Escena es ahora el único camino y la vista previa ya no necesita
`?navigationShell=1`. Lo que queda por barrer está en el [[Log]] de ese día: nueve clases de CSS huérfanas entreveradas
con las que la ficha nueva usa, y `CooptimusDetails`, que quedó sin quien lo dibuje.

Queda una sola generación de más, Escena, y tiene fecha: P5.

---

## 4 · Reglas que no se negocian

- **Los tres niveles** (`AGENTS.md`, «Plantillas de diseño»): componentes de `components/ga`,
  tokens del sabor en `templates/flavor-*.css`, y un CSS de pantalla **solo con distribución**.
  Ni colores, ni fuentes, ni radios, ni márgenes, ni altos escritos a mano. Si falta un valor,
  se agrega como variable a `templates/base.css` o al sabor.
- **De la salida de Stitch se toma la distribución y los eventos, nunca el CSS**: son 594
  atributos de clase de Tailwind con valores a mano (ver `vault/Stitch.md`).
- **Se descarta** la barra superior que inventó Stitch con FPS, latencia y Direct3D: es
  decoración de herramienta de desarrollo, no va.
- **`GaSmoke` no sirve para moverse entre páginas de contenido** (Seba, 2026-11-20; una sesión
  anterior lo había puesto como tercer nivel de la navegación principal y estaba mal). La
  navegación de lo que se usa todo el tiempo es permanente y vive en la pantalla, no en una capa
  que hay que cerrar: los dos niveles de Catálogo y Librería van adentro de la tira (§3.4).
  **Sí sirve para un lugar al que se entra y del que se sale**, con su propio botón de cerrar:
  Configuración, Soporte, Cuenta y las Novedades del proyecto (§3b). La diferencia no es el
  componente, es si se está navegando contenido o visitando algo secundario.
- El material de referencia está en `examples/stitch_gameaccess_style_settings_screen.zip`
  (`code.html` y `screen.png`). El nombre del archivo dice «settings», pero es una pantalla de
  navegación.

---

## 5 · Tareas principales — lógica y código

En orden. Se empieza por P2, que es la primera.

**P1 · No existe** (Seba, 2026-11-20). Era «migrar el tercer nivel de la lupa a `GaSmoke`» como
paso suelto, y no tenía sentido: la lupa vive adentro del shell que las tiras reemplazan (§2), así
que arreglarla primero es trabajo que se borra en P5 de todos modos. El tercer nivel se resuelve
adentro de la tira (§3.4), como parte de P2. Se conserva el número vacío para no renumerar lo
demás.

**P2 · La tira de Ajustes, de punta a punta.**
Una sola tira completa, para medir el costo real antes de hacer las otras tres. Incluye la capa
de las cuatro tiras, los dos estados, el acordeón, la columna 1 semi-colapsada, los botones
redondos y el botón de volver.
**Y los dos niveles de navegación adentro de la tira** (§3.4), porque Ajustes es justamente el
modo que los ejercita: cuatro secciones —General (5 subítems), Apariencia (2 visibles), Plugins
(ninguno) y Control parental (3)—. Se arma con una forma concreta, se mira en la app compilada y
**ahí se decide con Seba** cómo queda representado el último nivel; lo que salga se anota acá.
La lupa no se toca: no se migra ni se adapta, se borran sus cinco archivos en P5 con el resto del
shell.
*Listo cuando:* desde las cuatro tiras se abre Ajustes, se llega a sus cuatro secciones y a los
subítems de cada una —que siguen dibujando las pantallas actuales sin cambios—, el botón vuelve, y
se ve bien en ventana angosta. Al terminar, **anotar acá abajo cuánto costó de verdad** y qué
forma quedó para el nivel 3.

*Hecho el 2026-11-20 (Claude), sin commit.* Costó **una sesión**, bastante menos de lo temido, por lo del §2: el contenido vive
fuera de la capa del shell, así que no hubo que tocar ni una pantalla de destino. Son cuatro archivos nuevos —`sliceNav.ts` (el
estado: qué modo está abierto, o ninguno), `SliceLayer.tsx` (las cuatro tiras), `ModeSlice.tsx` (la tira abierta, columna 1) y
`slice-nav.css`— más los tokens `--ga-slice-*` en `base.css` y el enganche en `NavigationShell.tsx`. Ningún sabor hizo falta
tocar: la tira lee los roles que ya existían (`--ga-mode`, `--ga-nav-display-family`, `--ga-nav-panel-corner`).

Los dos estados de la capa son **de CSS, no de React**: la tira bajo el puntero o con el foco crece con `flex-grow` y las otras
se quedan con lo suyo. Sale gratis y no hay estado que mantener.

**Qué quedó para mirar y decidir:**
- El nivel 3 son botones redondos con un número adentro (1, 2, 3…). El número es provisional: hay que ver si va un ícono, una
  abreviatura o el nombre al costado.
- El riel arranca arriba del todo, no a la altura de la sección a la que pertenecen los subítems.
- El arte de las tiras es, por ahora, la imagen del panel de secciones de cada modo (`/styles/estilo-N/panel-N.jpg`). En la capa
  de las cuatro casi no se ve: queda para la Tarea 3 del Modelo B.
- Ventana angosta: las tiras se apilan en horizontal. Funciona, pero el §3.6 en serio es P4.

**P3 · Las tiras que quedan.**
Catálogo y Librería, con lo aprendido en P2. **Ya no son tres** (Seba, 2026-11-20): Game Access y Configuración salen
de las tiras y pasan a la botonera del marco (§3b), así que la capa pasa de cuatro tiras a dos. Lo hecho en P2 para
Ajustes no se tira: la tira abierta, los dos niveles adentro y el botón de volver son los mismos; lo que cambia es
quién los usa.

**P4 · Plegado y tamaños.**
El comportamiento del §3.6 en serio, probado en varias formas de ventana.

**P5 · Limpieza.**
Borrar lo que quedó sin uso del §2 y sacar la pantalla vieja de `templates/flavor.test.ts`,
metiendo la nueva. Actualizar `docs/GUI_DESIGN.md`: §4.53 (la lupa) deja de existir y §595 dice
que las colecciones se eligen con ella.

**P7 · La botonera del marco** (§3b). **Hecha el 2026-11-20** (Claude), sin commit.
Los cuatro botones arriba a la izquierda, fundidos con la esquina. «Ayuda» se mudó de la barra de estado y la
campanita quedó donde estaba. Lo que salió distinto de lo pensado está en el §3b: son teclas físicas y no una tira de
LEDs, y sin parantes, porque cada tecla ya se delimita sola.

**P8 · Configuración y Game Access como `GaSmoke`** (§3b).
Con sus subsecciones al modo de la ficha de juego, botón de cerrar en la esquina y desplazamiento vertical donde haga
falta. Las pantallas de hoy se reusan; lo que cambia es dónde viven.
*Listo cuando:* las cuatro secciones de Configuración y las tres de Game Access se abren desde la botonera y se cierran,
y ninguna de las dos aparece ya en las tiras.

**P6 · Atajos de teclado y mando.**
Reusando la capa de Big Picture. Seba lo marcó como *nice to have*: va al final y si no entra,
entra después.

**Estimación:** 4 a 5 sesiones para P2–P5, más P7 y P8 (sin estimar todavía). P6 aparte, media sesión.

---

## 6 · Tareas del Modelo B — arte, textos y trabajo mecánico

Son autónomas: no dependen de P2–P6 ni entre sí, y no tocan la lógica de navegación. Cada una
tiene que poder hacerse leyendo este documento y el repositorio, sin más contexto.

**Modelo B · Tarea 1 — Depurar el código de Stitch a una referencia limpia.**
Tomar `examples/stitch_gameaccess_style_settings_screen.zip` y dejar en
`examples/tiras-referencia/` una versión reducida que conserve **estructura, eventos y
transiciones** y saque todo lo demás: la barra de FPS/latencia/Direct3D, los textos inventados,
los datos de ejemplo de más y cualquier decoración que no explique el comportamiento. No
convertir a React ni a tokens: es material de lectura, no código a integrar.
*Listo cuando:* abre en el navegador, se entiende el comportamiento de las tiras, y pesa una
fracción del original.

**Modelo B · Tarea 2 — Inventario de textos nuevos.**
Recorrer el diseño y listar cada cadena que la interfaz nueva necesita (nombres de las tiras,
rótulos de los botones redondos, el botón de volver, etiquetas de accesibilidad para lectores de
pantalla). Agregar las claves a `apps/desktop/src/locales/es.ts` y `en.ts` siguiendo la
convención que ya usan los archivos.
*Listo cuando:* `npm run check:i18n` pasa y no hay ninguna cadena escrita a mano en los
componentes nuevos.

**Modelo B · Tarea 3 — Arte de marcador de posición.**
Cuatro imágenes de fondo, una por tira, para trabajar hasta que Seba provea las definitivas.
Verticales, oscuras, que no compitan con el texto encima. **No tienen que ser personajes**: para
Ajustes, por ejemplo, un panel de control o un diagrama abstracto. Dejarlas en
`apps/desktop/public/styles/tiras/` como `.webp`, con el mismo tamaño y relación entre sí, y
anotar en este documento cuánto pesa cada una.
*Listo cuando:* las cuatro existen, pesan poco y se ven bien detrás de texto claro.

**Modelo B · Tarea 4 — Ficha de medidas para el arte definitivo.**
Escribir en `vault/` una ficha corta que diga qué necesita una imagen de tira: proporción exacta,
tamaño en píxeles, zona segura donde no puede haber nada importante porque va tapada por el
texto y los botones, peso máximo y formato. Es lo que Seba va a usar para generar las buenas.
*Listo cuando:* alguien puede producir una imagen válida leyendo sólo esa ficha.

**Modelo B · Tarea 5 — Revisión de contraste y accesibilidad.**
Sobre la tira de Ajustes ya hecha (después de P2): verificar contraste del texto sobre el arte,
que todo control tenga nombre accesible, que el foco de teclado se vea y que el orden de
tabulación sea razonable. Reportar hallazgos; no corregir lógica.
*Listo cuando:* hay una lista de problemas concretos con su ubicación en el código.

---

## 7 · Arte

Las imágenes definitivas **las provee Seba**, cuando pueda verlas bien. Mientras tanto se trabaja
con los marcadores de posición de la Tarea 3. Son **cuatro piezas, una por tira**, no una por
sección: ese fue el presupuesto que se acordó.

El modelo de tiras es barato de personalizar justamente por esto: el fondo es una imagen con un
efecto, y esa imagen puede ser un panel de control, un diagrama o algo abstracto. Se cambia en
dos segundos.

---

## 8 · Fuera de alcance

- `examples/colmena/`: la plantilla «retro» de colección, que es otra cosa y está en pausa. Ahí
  vive también el panel con personaje, parallax y humo, que **no va en la navegación** —un
  personaje para Ajustes no significa nada— sino en las colecciones de juegos, donde el
  personaje sí representa un género.
- Rediseñar las pantallas de destino. No se tocan.


## Las vistas de Jugar son páginas (Seba, 2026-11-27)

«La aplicación siempre está en una página y el menú tiene que coincidir con eso. No puede no haber ningún ítem
seleccionado.» De ahí sale esto: **la grilla, los mazos y la colmena dejaron de ser un botón de la barra y pasaron a
ser páginas hermanas** dentro de Jugar, cada una con su lugar en el menú.

El árbol ya las tenía (Seba lo editó el 2026-11-26); lo que faltaba era el cableado: la vista la guardaba la propia
pantalla (`useState` en `LibraryRoom`) y la navegación ni se enteraba. Por eso el menú no podía marcar nada: esas
páginas no estaban en él.

Ahora **la vista la manda el árbol** (`playLayout` en `navigationSelection.ts`, igual que `managerView` para el
Manager), y **el selector de íconos salió de la barra de búsqueda**: lo que se vuelve página se va de ahí, o vuelve
a haber dos lugares que dicen lo mismo —el mismo error que la botonera del marco—.

Como efecto, la colmena ya no necesita dejar el selector a la vista para poder salir: su barra queda solo con la
búsqueda.

**Lo que falta:** «Colecciones» todavía apunta a la grilla, y «+ colección» y cada colección creada no existen. Eso
necesita que las secciones de un modo **dejen de ser fijas**, porque las colecciones son datos del jugador. Los
modos siguen fijos —que es lo que está tipado—; lo que se vuelve variable es la lista de secciones.

## La barra, afinada (2026-11-27)

Cuatro cosas que Seba vio usándola:

- **Tiene su propio fondo**: gris oscuro liso, apenas más ancho que una fila (unos pocos píxeles a cada lado) y con
  un filo tenue. Antes flotaba sobre el fondo de la aplicación y no se veía dónde empezaba ni dónde terminaba.
- **El contenido arranca al lado**, no a media pantalla. El hueco grande no era un margen: la barra marca el
  documento con `data-ga-rail`, y en desarrollo React monta dos veces, así que la limpieza del primer montaje
  borraba la marca que había puesto el segundo. Sin la marca ganaba la hoja vieja de la escena y el contenido
  empezaba 600 px a la derecha. La marca ya no se borra al desmontar.
- **Como mucho dos lugares abiertos**: el activo, que no se cierra, y uno más para mirar; al abrir otro, el
  invitado anterior se cierra. Con todos abiertos eran demasiadas filas y en una ventana baja se encimaban con las
  teclas del pie. Si aun así no entran, la lista se desliza, y **solo entonces**: una caja que se desliza recorta el
  globo con el nombre, que sale hacia la derecha.
- **Las secciones también tienen globo**. Siempre lo tuvieron en el HTML; lo recortaba el `overflow: hidden` que
  necesita la animación de abrir. Abierto, la lista deja de recortar.

## El pie, el encabezado y los avisos (2026-11-27)

- **La chapa del plan bajó a la barra de estado**, con su recuadro: se nota y es de la barra. Arriba era lo único
  que ocupaba una franja del alto de un encabezado entero.
- **El resumen del encabezado se fue.** «Sin leer 0» no le decía nada a nadie y dejaba esa franja ocupada. Donde no
  hay buscador de pantalla, no hay encabezado y el contenido arranca donde termina el marco.
- **Del pie salió el estado del catálogo**: eso es un aviso y va con los demás, no en la barra. Las descargas y el
  espacio libre **solo aparecen cuando hay algo que decir** (una descarga en curso, un disco bajo).
- **Todas las columnas terminan en la misma línea**, 2 px por encima de la barra (`--ga-nav-status-clear`).
- **Se fue la columna de actividad.** Reservar todo ese ancho para avisos era demasiado: ahora son **toast** arriba
  a la derecha, apilados, que se van solos; lo que está en curso se queda mientras dure. La pila la hace
  **sonner** (`sonner@2.0.8`, pedido de Seba: no a mano) y el contenido es nuestro, **uno por tipo de aviso** y no
  uno por aviso. La campanita de la barra queda encendida mientras haya algo sin ver, y el historial completo sigue
  en Game Access.
- **La página de una colección no se escapa**: el panel del personaje y su distribución se dibujan solo cuando la
  pantalla es la de Jugar. El árbol recuerda en qué página de Jugar quedaste, así que sin esa condición se colaban
  en Explorar.

## Los mazos, sobre una sola mesa (2026-11-28)

- **Un solo fondo para toda la pagina**: antes cada mazo tenia su estera y se veia como un tablero de parches.
  Ahora es **una sola superficie** —obsidiana pulida, oscura y sintetica— con una luz tendida que la cruza y un
  grano finisimo. Plana: ni relieve ni biseles.
- El elemento de la estera se queda (adentro viven el nombre del mazo y el anillo) pero no pinta nada. Al
  esconderlo con `display: none` desaparecia tambien la palabra: ese fue el primer intento.
- **El nombre del mazo** mantiene su lugar al costado y pasa a **Archivo Black**, llena y sin contorno, en tinta
  de titanio: se lee de un saque. El cuerpo se calcula para que entre entera; con el factor anterior se cortaba
  la primera letra («UZLES», «PG»).
- **Las cartas tienen un reflejo** tendido, como el vidrio de una lamina, que se enciende al pasar por encima.

## La columna de avisos vuelve, y el pie cede por falta de lugar (2026-11-28)

- **La campanita abre la columna de la derecha**, donde estaba antes, no un panel que flota. Sin pestanas de
  filtro, sin encabezado y sin aspa —se cierra con la misma campanita—; abajo, borrar lo terminado, en voz baja.
  Son **las mismas tarjetas** que pasan arriba, una debajo de la otra y con su imagen.
- Cuando hay que desplazar, la barra es **la de la casa** (`CircularScrollbar`): la linea fina con la perilla
  redonda, no la del navegador.
- En el pie, las etiquetas **se esconden solo si no entran**: se mide lo que la fila querria medir y, si no hay
  lugar, lo primero que se va es el espacio libre de los discos, porque lo que esta pasando tiene prioridad.
  Mientras entre, se quedan los dos con su separador.
- **Los mazos quedaron planos**: fuera la sombra de relieve y los biseles de la estera. La aplicacion es plana y
  no simula volumen.
- **La paleta deja de ser fluor**: el verde a salvia, el rojo a ladrillo, el amarillo a ocre y el celeste de los
  discos a uno apagado. Siguen leyendose sobre el fondo oscuro sin gritar al lado de las caratulas.
- Al achicar el encabezado del contenido se le encimaba la barra de busqueda: ahora el encabezado publica su
  ancho y la barra empieza despues de el.

## Los tiempos del aviso y el progreso en el pie (2026-11-28)

- **Ningun aviso se queda para siempre**: 5 s lo normal, 8 s un aviso, 10 s un error. Una descarga avisa **que
  empezo** y despues **que termino**, bien o mal; el durante no es un aviso.
- El durante se mira en el pie: **una barra de doce celdas** que se van llenando con lo que lleva la descarga que
  se esta moviendo (`readActiveDownloads` ahora devuelve `progress`).
- **Lo que esta pasando tiene prioridad**: con una descarga en curso, el espacio libre de los discos cede su
  lugar en la barra.
- Para que una descarga no levante un aviso nuevo en cada tramo, mientras algo esta en curso **su texto no entra
  en la firma** del aviso: cambia el numero, no el cartel.
- Las chapas del plan: **PLUS dorada**, con un brillo que la recorre despacio (7 s, sutil), y **BASE plateada**.

## El aviso, afinado (2026-11-28)

- **El borde es un hilo con degrade**: la luz entra por la esquina de abajo y se apaga hacia los costados (token
  `--ga-note-ring` en el tema). Se dibuja con el relleno recortado por mascara, que es como estan hechas las demas
  piezas de vidrio: un borde de CSS no acepta degrade con esquinas redondeadas. En un error, esa luz toma el rojo.
- **Relleno de vidrio** (fondo translucido con desenfoque detras) y **apenas una sombra**.
- **Entra y sale con GSAP**, como el resto de la aplicacion. Al salir cierra su propio alto, asi las de abajo suben
  en el mismo movimiento en vez de pegar un salto. Ojo: un `gsap.from` cortado por el doble montaje de desarrollo
  deja la tarjeta invisible; va con `fromTo`.
- **Dos errores de grilla que Seba vio y yo no**: el circulo del estado tenia `grid-row: 1 / -1` **sin filas
  declaradas**, y ahi `-1` no es «hasta abajo» sino la primera linea, asi que ocupaba solo la primera fila y la
  estiraba a sus 34 px; y el texto era un `<p>`, que traia el margen de la regla general. Ahora las filas viven
  adentro de la segunda columna y el texto es un bloque sin margen: la fila mide 21, el titulo queda centrado en
  su renglon y entre filas hay 3 px de aire a proposito.

## Lo que dice el pie (2026-11-28)

- Los discos van **en la tinta apagada** de la barra, como las descargas, y separados entre si; antes gritaban en
  blanco fuerte y pegados. Dicen «C: Sistema · 3 % libre», que antes era «C: Sistema 3 %» y no se entendia.
- Las descargas dicen «2 descargando» y **solo agregan la velocidad cuando hay**: «· 0 B/s» no es una noticia.
- Los plugins **solo aparecen si hay alguno**, y dicen «1 de 3 plugins» en vez de «Plugins —».
- El estado del servidor **ya no se encoge**: encogido quedaba del ancho del puntito y su palabra se salia por
  encima de los discos, que es lo que se veia como texto encimado en el pie.

## Los avisos, rehechos como corresponde (2026-11-28)

Seba freno la primera version: no se puede hacer a mano un diseno profesional de toast, y ademas yo habia
instalado sonner para despues tirarle el diseno con `unstyled`, que es pelearla en vez de usarla. Como quedo:

- **react-hot-toast en modo headless** (`react-hot-toast/headless`, 2.6.1) en lugar de sonner. La libreria lleva la
  cola, los tiempos, la pausa al pasar por encima y el ciclo de vida; **el dibujo es nuestro**. Se eligio headless
  porque lo que hace falta no es un widget de toast sino **un centro de avisos con dos caras**: la pila de arriba a
  la derecha y el que abre la campanita son **la misma tarjeta** y la misma lista.
- **La tarjeta** (`ActivityCard.tsx`) la dibujo Seba: una **grilla invisible de dos columnas**, el estado a la
  izquierda ocupando el alto, y a la derecha las filas —que pasa con la hora, el texto, la imagen ancha del juego,
  los botones—. Las filas vacias no se dibujan y el dibujo del estado nunca se mueve. Lo que separa son los huecos
  de la grilla, nunca un margen a mano.
- **El estado es un circulo liso de color con el simbolo blanco en el medio** (Seba): rojo error, naranja aviso,
  verde terminado, color del modo lo que esta en curso.
- El titulo es **que esta pasando** —Descarga, Biblioteca, Catalogo— con la cuenta al lado, no el nombre del grupo.
- **La imagen es la apaisada** (`header.jpg`), no la caratula vertical: en una tarjeta ancha la vertical obliga a
  una fila altisima. En la pila va solo en la primera; en el centro, en todas.
- **El centro** (`ActivityCenter.tsx`) tiene **pestanas por tipo** que salen de los tipos que hay, no de una lista
  escrita a mano: el dia que haya mensajes entre jugadores aparece su pestana sola.
- Lo que arma las tarjetas es uno solo (`activityFeed.ts`), pensado para que un mensaje de chat sea otro aviso con
  el avatar en la imagen y Responder en los botones.

Probado en la maqueta: cuatro tipos a la vez, agrupados y con su color; la descarga en curso se queda y late; las
terminadas se van solas; la campanita abre el centro y el filtro por pestana deja solo su tipo.

Un tropezon para la proxima: al cambiar de libreria, Vite sirve 504 «Outdated Optimize Dep» y la aplicacion queda
en blanco. Se arregla borrando `node_modules/.vite` y levantando el servidor de nuevo.

## Los avisos, primera version (2026-11-27)

La primera versión era un cartelito y Seba la bajó: «me pusiste una cosa súper básica, igual que si no tuviera
ningún componente». Cómo quedó:

- La pila la hace **sonner** y va **desplegada** (`expand`): las cuatro se ven enteras, una debajo de la otra.
  Amontonadas solo se leía la de adelante, y justamente lo que importa es que son de tipos distintos.
- La tarjeta tiene **chapa redonda con el dibujo** teñida del color de lo que pasó, **nombre del tipo y cuántos**,
  **cuándo fue** («recién», «hace 10 min», «hace 2 h», «ayer 20:11»), el texto hasta tres renglones, **la carátula
  del juego** cuando el aviso es de uno, y «+N más» cuando el grupo trae varios.
- **Se distinguen de lejos**: el error lleva el filo más grueso, el triángulo y el título en rojo; el aviso, el
  triángulo ámbar; lo que salió bien, el tilde verde; lo que está en curso, el aro girando y el color del modo.
- **Se van solos**: 7 s lo normal, 11 s un aviso, 14 s un error; lo que está en curso se queda mientras dure.
  Probado: a los 17 s quedaba solo la descarga en curso.
- **La campanita** quedó rellena, más grande que el resto de la barra, con el número de avisos sin ver al lado y
  latiendo despacio mientras haya alguno. Al tocarla se abre **el historial completo en el panel que flota**
  (`FloatPanel`), que es donde fue a parar el panel de actividad cuando se quitó su columna.

## El contenido es del modo, y una biblioteca que pese (2026-11-28)

Seba: «en los modos de navegación de modo play, los fondos de la pantalla deberían ocupar todo el contenido.
Actualmente hay bordes por donde se ve el fondo marrón. Que cada modo sea como que gobierne todo el diseño,
excepto las partes que son navegación».

- **La mesa de Jugar** es el panel del contenido entero: misma caja, mismo corte de esquina abajo a la derecha.
  Antes la obsidiana era una placa dentro de la grilla de mazos y por los cuatro bordes asomaba el fondo de la
  aplicación. Ahora la pone el modo (`navigation-shell.css`, `[data-ga-nav-mode="play"]`) y los mazos solo se
  acomodan encima; `library-decks.css` no tiene ni un color.
- **El contenido llega al marco**: pegado al riel por la izquierda (se le quitó `--ga-rail-gap` al cálculo), hasta
  el borde del marco por la derecha y por arriba. El aire que había afuera pasó a ser relleno adentro
  (`--ga-nav-content-pad-top`), así que los controles no se movieron ni se meten debajo de la moldura del centro.
- Un efecto de paso: el grano de la mesa pintaba **por encima** de las cartas y de sus títulos. La luz y el grano
  quedaron detrás del contenido, que va en su propia capa.
- **La muestra pesa**: el catálogo pasó de 22 a 89 juegos reales (con su app id, así que bajan las tapas de
  Steam) y la biblioteca instalada, de 23 carpetas a 84. El reparto por género es a propósito disparejo —Acción
  26, RPG 10, Simulación 7, Disparos 6, Aventura 5, Puzles 5, Estrategia 3, Carreras 2, Terror 2, Deportes 1 y dos
  sin género—, para ver el mazo gordo al lado del flaco. Con nueve juegos no se medía nada.
  `?uiDemo=1&demoLibrary=N` recorta la biblioteca; la muestra se vuelve a sembrar sola cuando cambia de tamaño,
  porque antes quedaba pegada en el almacenamiento del navegador.

## El cambio de página (2026-11-28)

Seba: «es como sucede cuando hay un overlay y empieza otro: el nuevo viene de abajo y empuja el de arriba. Sucede
en un segundo. La navegación debe ser snappy, pero con transiciones». Y: «el modo de transición debería poder
elegirse en los settings de apariencia».

- Lo hace **la transición de vistas del navegador** (`document.startViewTransition`, `pageTransition.ts`): saca
  una foto de lo que hay, React cambia el contenido y el navegador anima las dos fotos. No hay que clonar nada,
  que con ochenta tapas costaría caro.
- Solo se mueve el contenido: el riel, la cabecera y la barra de estado quedan quietos, que para eso son la
  navegación. Tres décimas (`--ga-page-time`), curva de salida.
- Cuatro recorridos en **Configuración › Apariencia**, al lado del estilo: **Empuja** (el que pidió), **Sube**,
  **Funde** y **Seco**. Se guarda con el resto de la apariencia (`shellLook.ts`, `PAGE_MOTIONS`) y llega al CSS
  como `data-ga-page-motion`.
- Si el navegador no la tiene, se cambia de página igual, seco: navegar nunca depende de que la animación ande.

## Mazos, avisos y arranque (2026-11-28, segunda vuelta)

- **La mesa es de todas las vistas de Jugar; el material, de cada una.** La idea de que el modo tome toda la
  pantalla se mantiene en la grilla, la colmena y las colecciones; la obsidiana con reflejo era solo para los
  mazos. El sabor tiene la mesa de base (el paño del modo) y `--ga-play-deck-*` aparte, que entra con
  `html[data-ga-nav-mode="play"][data-ga-nav-section="decks"]`. La sección va en la raíz como `data-ga-nav-section`.
- **En el mazo se fueron** el círculo con el punto (y el pulso que contestaba el clic: ahora lo contesta el
  reparto), la cruz de cerrar (se cierra tocándolo de nuevo o con Esc, que ya andaba) y el «+22», que decía lo
  mismo que «26 juegos» y con el color del modo parecía un aviso. La línea sobre el mazo quedó, pero en un hilo
  semitransparente (`--ga-deck-rule`).
- **La columna de la campanita cuelga del cuerpo.** Se dibujaba dentro de la barra de estado, que esconde lo que
  se le sale, y la columna quedaba cortada por el borde derecho de la barra: las tarjetas se veían con el texto y
  la imagen comidos. En la pila de arriba el texto va a tres renglones con puntos suspensivos; en el centro se lee
  entero (`--ga-note-lines`).
- **Un aviso de cada tipo en la vista previa** (`devDemo/demoActivity.ts`): error, aviso, hecho, en curso y al
  pasar, con textos de distinto largo. Se siembran una vez; `?uiDemo=1&demoNotices=1` los vuelve a tirar.
- **La aplicación abre donde tiene que abrir, de una.** Antes empezaba en los juegos y después se iba a la
  pantalla elegida con su animación: se veía Explorar y enseguida un salto a Novedades. La pantalla de arranque se
  decide en `appScreen.ts` antes de dibujar, y la pantalla del arranque nace visible (ningún cambio de modo la
  trae). `resetAppScreen()` deja la aplicación en una pantalla sin animar, para los tests.

### Lo que falta: los pasos de más al cambiar de mazo

Con el diagnóstico prendido (Ctrl+Shift+L o `?debug_log=1`) cada paso de la cola de animaciones queda registrado
(`motionLog`, en `motion/transitions.ts`, también en la consola en desarrollo). Medido al pasar de Acción a RPG:

```
9450ms  pedido de=action a=rpg
9450ms  empieza deck-close
10431ms cierra action · los demás se acomodan (0,5 + 0,55)
11453ms termina deck-close → empieza deck-open
11481ms abre rpg · los demás se acomodan otra vez (0 + 0,55)
13653ms termina deck-open
```

**4,2 segundos y la grilla se reacomoda dos veces**: vuelve al tablero cerrado y enseguida se abre de nuevo. Lo
que corresponde es que ir de un mazo a otro sea **una sola transición**: juntar las cartas del primero, un solo
Flip de «A abierto» a «B abierto» —los demás se mueven una vez, la mesa de A se achica y la de B crece a la vez— y
repartir. Queda pendiente.

## El cambio de mazo en un solo paso: intentado y revertido (2026-11-28)

Se probó que ir de un mazo a otro fuera una sola transición —juntar las cartas del primero y un único Flip de «A
abierto» a «B abierto», con el tablero moviéndose una vez—. **Funcionó en los tiempos y rompió el dibujo**: el
mazo que se deja quedaba desarmado, con sus cartas tiradas fuera de su celda. Dos correcciones (sacar los dos
mazos en juego del Flip del tablero; matar el tween que junta las cartas antes de limpiarlas) no alcanzaron, así
que **se revirtió**: vale más la animación lenta y correcta que la rápida y rota.

Medido antes de revertir: el cambio bajaba de 4,2 s a 2,7 s y el tablero se acomodaba una sola vez. O sea que el
camino es el bueno; lo que falta es cómo está armada la coreografía.

**Lo que hay que hacer primero** (Seba, 2026-11-28): **separar las animaciones en piezas**. Hoy abrir y cerrar son
dos funciones largas que mezclan el tablero, la mesa, el vuelo de la pila y el reparto, y cada una rehace lo suyo
de punta a punta; por eso un cambio son dos coreografías enteras y por eso meter una tercera las descoloca. Con
una pieza por movimiento —el tablero, la mesa, la pila que viaja, el reparto, el juntado— cerrar es el inverso de
abrir y un cambio es componerlas en otro orden, sin escribir una tercera coreografía.

- **El nombre del mazo va pegado arriba de su columna.** Estaba centrado, así que al abrirse el mazo la columna
  crecía y el nombre viajaba hasta el nuevo centro: un movimiento que no dice nada. De paso dejaron de recortarse
  los nombres largos, que es lo que hacía «N GÉNERO» de «SIN GÉNERO».
- **La barra de desplazar** volvió adentro: la regla vieja la sacaba 34 px afuera del contenido, que antes era
  aire de la aplicación y ahora es el borde del marco.

## La fila reservada (2026-11-28)

La idea es de Seba y resuelve lo que el intento anterior no pudo: **el mazo abierto va siempre a la primera
fila**, y los demás quedan todos debajo. Antes se abría donde estaba, así que el tablero tenía que pensarse de
nuevo en cada apertura; al pasar de un mazo a otro se deshacía y se rehacía, y por eso un cambio eran dos
coreografías enteras. Con la fila de arriba reservada nadie tiene que correrse hacia arriba para hacerle lugar.

Primero se pensó la fila **del medio**, y Seba lo corrigió: un mazo de veinte cartas se lleva varias filas, así
que no tiene sentido pensarlo como una fila entre las demás. Es la primera, y punto (`grid-row: 1`).

**Al cambiar de mazo la fila no se suelta.** Se le sostiene el alto (`data-holding` + `--ga-deck-hold-h`, medido
con el primero todavía abierto) mientras el primero se cierra y el segundo se abre; recién cuando terminó el
intercambio se suelta y el tablero se acomoda. Cerrar y abrir siguen siendo **las mismas dos animaciones**: no
hizo falta una tercera, que es lo que había roto el intento anterior.

Con la fila reservada, dos esperas dejaron de tener sentido y se sacaron en un cambio: el cierre ya no aguarda a
que los demás vuelvan, y la apertura no aguarda a que el tablero se acomode, porque no se acomodó nada. Medido de
Acción a RPG: **de 4,2 s a 3,2 s**, sin un solo rastro en las cartas y con el tablero intacto. Probado también
encadenando tres mazos seguidos.

## La secuencia de los mazos, completa (2026-11-28)

Seba escribió la coreografía paso por paso y así quedó:

1. **El mazo abierto deja su hueco.** Un elemento vacío (`.ga-deck-slot`) le guarda la celda mientras está arriba.
   Sin eso, al subir a la primera fila los que venían detrás corrían un lugar cada uno. Medido: al abrir, los
   demás **mantienen su columna** y solo bajan una fila; al cambiar de mazo **se mueven exactamente dos**, porque
   los dos canjean lugares. No hay un segundo acomodamiento.
2. **Primero se reserva el espacio, después se expande.** La fila de arriba empieza midiendo un mazo cerrado y
   **crece hasta el alto final** mientras se reparten las cartas (`--ga-deck-hold-h`, animado), así los de abajo
   bajan con ella en vez de quedar tapados. Un mazo de veintiséis se lleva tres filas de cartas y ese alto no se
   adivina: se mide el contenido ya dibujado. Medido abriendo Acción: 322 px durante todo el viaje, después 827 →
   915. En un cambio se queda en 322 de punta a punta y recién al final crece.
3. **Se reparten todas las cartas.** Antes se repartían las primeras veinticuatro y el resto aparecía
   fundiéndose, ya puesto en su lugar: en un mazo de veintiséis se veía cómo las dos últimas se salteaban la
   repartida. Ahora vuelan las veintiséis; lo que se achica para que un mazo largo no tarde es el paso entre carta
   y carta (`dealStagger`, la repartida entera nunca pasa de 1,1 s).
4. **Vuelo de carta, no de panel.** Salen de la pila giradas (±22°) y chicas, y aterrizan en tres tiempos: la
   posición frena (`power4.out`), el giro se endereza de más (`back.out(2.2)`) y el tamaño se planta con un
   golpecito (`back.out(3)`). Los tres pisan la misma propiedad, así que se limpia **una sola vez** al final: con
   un `clearProps` por tween, el que terminaba antes dejaba su valor escrito y las cartas quedaban con
   transformaciones puestas.

## El camino, al nivel general (2026-11-28)

El breadcrumb vivía solo en la ficha ancha del juego. Pasó a ser una pieza del nivel general
(`components/ga/Breadcrumb.tsx` + `crumbs.css`, tokens `--ga-crumb-*`), para que ninguna pantalla invente el
suyo: el triangulito, los lugares separados por barras y el último en blanco, que es dónde estás parado. La ficha
la usa y su CSS se quedó solo con dónde va.

**La cabecera del contenido también la usa** (Seba dijo que sí, 2026-11-28). Donde antes iba el nombre del modo
chiquito y el de la sección grande, ahora va el mismo camino: «▶ JUGAR / MAZOS», «▶ GAME ACCESS / NOVEDADES»,
«▶ ADMINISTRAR / INVENTARIO». El título ocupa mucho menos a lo ancho —de unos 400 px a 150—, así que la barra de
la grilla, que empieza después de él (`--ga-scene-title-w`), gana todo ese lugar.

## El contenedor maestro del contenido (2026-11-28)

Seba: «mientras cada página siga teniendo su propia y diferente estructura, esto va a seguir pasando… todas las
que muestran texto y grillas y la exploración, los settings, la ayuda, todo eso debería compartir un mismo
contenedor maestro». Medido antes: **28 px** las pantallas de Inicio, **32** el Manager, **34** los mazos, y cada
uno venía de un lugar distinto —el relleno del contenedor, el del marco que se desplaza, el de la pantalla—.

- **Una pieza**: `components/ga/Content.tsx` + `content-area.css`, con un solo valor, `--ga-content-air: 32px`
  (el del Manager, que es el que Seba señaló como correcto).
- **Toda pantalla pasa por ella**: `GaScreen` envuelve su cuerpo en `GaContent`, así que configuración, ayuda,
  novedades, soporte e inicio la usan sin tocar una por una.
- **El contenedor no pone aire**: la zona de contenido del shell dejó de tener relleno a los costados. El aire es
  del contenido, no del contenedor, que es lo que permite que un banner, el fondo o la tira del personaje de una
  colección lleguen al borde: eso es adorno y enmarca, no contenido.
- Lo que todavía no pasa por la pieza —el Manager, la grilla de secciones y las vistas de Jugar— toma el mismo
  aire por su clase, para que no quede ninguna con el suyo.

Medido después, en Novedades, Soporte, Inventario y Mazos: el contenido arranca a **32 px** de los dos bordes en
todas.

## El botón rojo, la imagen ancha y el solapamiento (2026-11-28)

- **El botón destructivo se veía biselado.** No tenía regla propia —solo se le pisaba el color— y al no decir
  `border-style` el navegador le ponía el suyo, `outset`. Ahora es **el mismo botón que el principal pintado de
  rojo**: mismo alto, mismo relleno, misma esquina cortada, plano.
- **La ficha del Manager muestra la imagen ancha y le guarda el lugar.** Usa `library_hero.jpg` (1920 × 620), la
  apaisada grande de Steam, y la caja lleva su proporción, así que mide lo mismo con imagen, mientras baja o sin
  ninguna. El lugar se guarda con **relleno de arriba en porcentaje**, no con `aspect-ratio`: con la proporción
  en la caja, la fila de la grilla se medía en cero y la imagen se salía por abajo, encima del nombre; con la
  proporción en el hijo, pasaba lo mismo al revés. El relleno en porcentaje se mide contra el ancho y la fila lo
  cuenta siempre.
- **Descargas se montaba sobre el camino.** El camino está colocado por encima del contenido y las pantallas
  arrancaban a la altura del marco; en la mayoría no se notaba porque su primera tarjeta trae margen, pero ahí la
  tarjeta es grande y arranca pegada. Ahora toda pantalla empieza debajo del camino, que ella misma mide. Las
  secciones de juegos quedan afuera a propósito: ahí el camino comparte renglón con la barra de la grilla.
  Se cambia **la medida y no el relleno**, porque una variable puesta en el elemento le gana a un `!important`
  más específico sin pelear.
