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
- **Control parental sube a primer nivel** porque es argumento de venta para los padres, y enterrado en Configuración
  no se encuentra. En BASE se va a ver con candado en la botonera principal: es el precio de que esté a la vista.
- **El panel del personaje no se borra.** Ese componente con el humo y el cartel al costado (hoy adentro de
  `SceneNavigation.tsx`) se reusa como plantilla de colecciones: el jugador arma una colección, elige el género y
  puede cambiarle el personaje. Hay que rescatarlo **antes** de que P5 barra el shell viejo.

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
