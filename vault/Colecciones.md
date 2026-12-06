---
tipo: nota
actualizado: 2026-11-19
---
# Colecciones — paquetes de vista para Librería › Jugar

> **Qué es.** Una colección es una **vista de juegos personalizada** que llega como un paquete (un zip con un JSON y sus imágenes), se valida al importarla y después aparece en Librería › Jugar como un modo de vista más, al lado de los que ya hay: «Juegos de carreras», «Deportes», «Supervivencia». El paquete dice la distribución, dónde va cada imagen, qué transiciones usa y el color; no trae código.
> **Plan.** Importar una colección, crearla y asignarle juegos es **PLUS**, como toda la personalización del contenido (label, portada, mazo). Importar juegos y cambiarles idioma y ejecución es **BASE**.
> Decisiones de diseño y orden de implementación: ver más abajo, [[Tareas]] y [[Log]].

## Decisiones tomadas (Seba + Claude, 2026-11-19)

1. **El género del catálogo no se toca.** Es dato de la base, de solo lectura. El campo local que ya existe (`gameCard.genre`) solo decide **en qué mazo** aparece el juego en Jugar › Por género, así que en la interfaz se llama **Mazo**, no «Género principal». Las colecciones son el otro eje, el curado.
2. **v1 del paquete es declarativo: sin llamadas a funciones.** Banner, fondo, variante de distribución y transiciones son dato. La API invocable desde el JSON se agrega después, con lista blanca, cuando haya un caso que la pida: es justo la parte que puede romper la ventana.
3. **CSS con lista blanca, no CSS libre.** El paquete declara un juego fijo de variables nuestras que la plantilla lee (`--col-*`). Nada de hojas de estilo abiertas: un paquete con CSS libre puede tapar la aplicación entera o llamar afuera por un `url()`. Las imágenes salen **solo de dentro del zip**; ninguna dirección web.
4. **Cada vista de colección se dibuja dentro de un límite de error**, para que un paquete malo se apague solo y no se lleve la ventana.
5. **Pertenencia en dos capas.** El paquete trae la plantilla, el arte y *opcionalmente* qué juegos (por app id de Steam o por concepto de género); la asignación local del usuario suma y resta encima. Así sirve igual un paquete que viene con juegos y uno vacío que el usuario llena desde el Manager.
6. **El importador valida antes de guardar.** Una colección existe en la aplicación solo después de pasar la validación.

## Cada colección es una página de Jugar (2026-11-27)

> «La aplicación siempre está en una página y el menú tiene que coincidir con eso» (Seba). Las vistas de Jugar
> —grilla, mazos, colmena— ya eran páginas hermanas; las colecciones y el asistente que las crea entran al mismo
> nivel. Esto corrige lo que decía el árbol el 26: las colecciones **no** son nivel 3.

Cómo quedó:

- `collections/collections.ts` es el almacén de la **capa local** (la del punto 5 de las decisiones): nombre y
  juegos asignados a mano, guardado en el navegador. El paquete importado —plantilla, arte, sus propios juegos—
  todavía no existe; cuando llegue, se guarda al lado y una colección pasa a tener, además, de dónde salió.
- `navigationTree.ts` deja de ser del todo estático: `placeSections(place, collections)` devuelve las secciones
  escritas más una por colección (`col:<id>`), y «+ Colección» queda siempre al final. La barra, el título del
  contenido y la selección usan esa función, no el árbol pelado.
- `CollectionWizard.tsx` es «+ Colección»: el asistente de la casa (`components/ga/Wizard.tsx`) con dos pasos
  —el nombre y los juegos—. Al crearla, la aplicación se va a la colección nueva, que ya es otra página.
- Mirar una colección es la grilla con sus juegos nada más (`LibraryRoom.tsx`). En una colección el bento **no**
  agrega las carpetas sueltas que el Manager marca con problemas: ahí la lista es la que armó el jugador.
- Crear una colección pide PLUS (`planLocks.ts`), como dice el encabezado de esta nota; mirar una ya creada, no.

## Cambiar una colección: un panel que flota (2026-11-27)

Primero se probó en **una segunda columna pegada a la barra** de navegación (la columna 2 del prototipo
`examples/GA Arbol de Navegacion`). Seba la vio y la bajó: *«se mete en el medio»*. Quedó, en su lugar,
`components/ga/FloatPanel.tsx`: **un panel chico que flota y se puede mover**, sin humo, sin fondo oscuro y sin
atrapar el foco, que se agarra de su barra y se corre a donde no moleste. Es la pieza para cualquier trabajo que se
haga **sobre** el contenido, no en vez de él; dónde lo dejaron se recuerda por panel.

Con el panel abierto, la página de la colección muestra **toda la biblioteca** con los suyos encendidos: los juegos
se ponen y se sacan **tocándolos en la grilla**. Se guarda al toque; no hay botón de guardar. El panel tiene el
nombre, la distribución, el panel del costado y su imagen, y abajo borrar la colección, que pregunta antes.

De paso se sacó el dibujo enorme de GAME / ACCESS al costado del contenido (`BrandWall.tsx`): se comía una columna
y quedaba en el medio (Seba, 2026-11-27).

## La distribución y el panel del costado

Las cinco distribuciones son **las maquetas que ya están en el repositorio**, `examples/colecciones` (el Encargo 2
de esta nota, que estaba hecho): mosaico, barras diagonales, fila horizontal, mazos y estante. El modelo ya las
nombra y el panel ya las ofrece; **todavía se dibujan todas como el mosaico**, y traerlas de esas maquetas —con su
banner, su paginado y su selección— es el trabajo que sigue.

Aparte de la distribución, una colección puede mostrar **el panel vertical de la izquierda**, el que antes usaba la
navegación de escena (`collections/CollectionScene.tsx`): la imagen que el jugador le ponga, el humo y el
resplandor de la escena —los mismos tokens, no valores nuevos— y el nombre escrito de abajo hacia arriba. La imagen
se guarda adentro de la colección, en el navegador, así que tiene tope (900 KB) y, si no entra, se avisa.

## La página de una colección es del jugador (2026-11-27)

- **El panel del costado ocupa su propio lugar.** La página pasa a dos columnas mientras está puesto —el panel y el
  resto— y corre los juegos hacia la derecha; antes flotaba encima con posición absoluta y le pasaba por arriba a
  la primera columna de carátulas.
- **Abre siempre con alguien.** Los personajes que vienen con la aplicación van en
  **`apps/desktop/src/assets/personajes/`**: lo que esté ahí aparece solo, sin lista que mantener (el empaquetador
  los recoge con `import.meta.glob`, les pone su huella y los mete en el instalador). Sirven `.webp`, `.png`,
  `.jpg` y `.avif`, mejor verticales y recortados. Mientras la carpeta esté vacía se usan las cuatro figuras de la
  escena que ya trae la aplicación. En el panel flotante hay una fila de caritas para elegir, y además se puede
  poner una imagen propia, que le gana al personaje.
- **No se muestra arriba ni el camino ni el título**: la columna de la izquierda ya dice cuál es la colección, y
  acá el lienzo es del jugador, así que no se lo invade con interfaz genérica (Seba). De la barra de siempre queda
  **la lupa**: el campo aparece solo si la tocás, y al lado está el lápiz para cambiar la colección.
- En el resto de la aplicación, ese encabezado —el lugar y la sección— quedó **chico y en una línea**, pegado
  arriba, a la altura de la barra de búsqueda.

## La primera distribución: barras diagonales

`collections/CollectionRace.tsx`, traída de `examples/colecciones/carreras.html`: cinco barras inclinadas y
pegadas, con la carátula adentro; la que está bajo el puntero se ensancha, muestra su nombre grande y saca sus dos
botones, jugar y la ficha. Las flechas pasan de a cinco. El ángulo (−14°), cuántas entran y cuánto se ensancha la
elegida son los parámetros de la maqueta y viven en `templates/base.css`.

## Una sexta distribución, anotada: el «domo» (2026-11-27)

Seba encontró un componente de React —una galería en domo— y preguntó si es fácil de integrar. **La mitad sí, y es
la mitad buena.** Queda anotado para cuando le toque; sería una distribución más de colección, nunca la grilla de
la biblioteca.

Qué es: una pared infinita de carátulas sobre un campo de alturas —un cuenco cóncavo, así se mira *hacia adentro*
del domo— con una lupa gaussiana bajo el puntero que levanta esa zona hacia el jugador. Se arrastra, tiene inercia,
las baldosas se reciclan al dar la vuelta y cada una se inclina según la pendiente del campo.

**Lo que hay que tirar de ese paquete:**

- `components.json`, el registro de AlignUI/shadcn y su `src/index.css`: reemplaza nuestros tokens de color, los
  radios, la tipografía (Geist) y las escalas de texto. Es lo contrario de los tres niveles.
- Sus clases: están escritas para **Tailwind v4** (`@import "tailwindcss"`, `@theme inline`, `size-full`,
  `bg-linear-to-t`, variantes `data-dragging:`) y acá hay **3.4.19**; varias no existen.
- Usa `ref` como prop común, que es **React 19**; estamos en **18.3.1**, así que todo eso va con `forwardRef`.
- `project-modal*`: duplica la ficha del juego y la confirmación de Big Picture, que ya tenemos.

**Lo que sí vale y no hay que reescribir:**

- `lib/dome.ts`: matemática pura, sin dependencias —el cuenco, la lupa, la escala por perspectiva, el envolvimiento
  infinito y el descarte de lo que sale de pantalla—. Unas 150 líneas.
- `use-infinite-drag`, `use-pointer-focus`, `use-viewport`: no re-renderizan, mutan un ref y avanzan desde un solo
  ticker, que es como ya trabajamos con GSAP.
- `dome-tile`: baldosas recicladas a las que se les cambia el contenido por fuera de React.
- GSAP y lucide ya están: no suma ninguna dependencia.

**Trabajo**: portar cuatro archivos, `Project` → `CatalogGame`, su `<img>` → nuestro `SteamCover`, las clases a un
`collection-dome.css` con nuestros tokens, los `forwardRef`, y que el clic abra la confirmación de siempre. Medio
día.

**Lo que hay que resolver antes de darlo por bueno:**

1. **La grilla es infinita y repite.** Con 12 juegos el mismo aparece cuatro veces en pantalla. Para una colección
   de 10 a 30 eso miente: o se acepta como «pared», o se le toca la matemática para que no repita y rebote.
2. **Costo**: carátulas grandes con transformaciones 3D, encima de nuestro fondo, humo y marco. Hay que medirlo.
3. Se come la rueda y el arrastre de su área, así que va a pantalla completa, no conviviendo con la barra de
   filtros.

Lo que falta: las otras cuatro distribuciones (mosaico, fila horizontal, mazos y estante), asignar juegos desde el
Manager y desde el clic derecho de la grilla, y el orden de las colecciones entre ellas.

## Las barras de carreras, como plantilla (2026-11-29)

Seba pasó una imagen de referencia y dos fotos de rally (`examples/colecciones/carreras-arte/`). `CollectionRace.tsx`
ahora dibuja: banner ancho con emblema, de 6 a 8 barras inclinadas sobre fondo oscuro con reflejo, clic para abrir
(nombre, descripción, marca de Steam, Jugar y ficha), color y dibujo por barra. Lo editable (`raceTemplate.ts`, panel
`RaceTemplatePanel.tsx`): banner, cantidad de barras y, por juego, imagen, color y dibujo; se guarda con la colección.
Sin banner propio se usa la ilustración de Steam del juego abierto. La marca de Steam es un dibujo propio, no el
archivo oficial. Falta: la foto del banner (la pasa Seba) y probarlo en la app compilada.

## El editor de la plantilla (2026-11-30)

Pedido de Seba: crear una colección como la de carreras sin tocar nada por fuera. «Editar plantilla» (en el banner, o
desde el lápiz de la colección) abre un diálogo (`collections/studio/CollectionStudio.tsx`) con la muestra a la
izquierda y tres partes: **Franjas** (primero la categoría, que filtra los juegos instalados; un juego por franja; logo
y descripción automáticos; imagen del juego, de las incluidas o de un archivo; color, número, texto), **Banner**
(fondo, recortes, posición, profundidad, movimiento, humo, parallax) y **Ajustes** (nombre, inclinación, alto del
banner, qué se muestra). Se trabaja sobre un borrador y se guarda con «Guardar». Reemplaza a `RaceTemplatePanel.tsx`.

- **Diseños de plantilla:** `collections/templates.ts`. Hoy hay uno, `carreras`; otro género es una entrada nueva y su
  carpeta de imágenes. Falta elegir entre diseños en el editor (hoy usa siempre el primero).
- **Imágenes incluidas:** `src/assets/colecciones/<diseño>/{fondos,recortes,juegos}/`; entran en el instalador y se
  guardan como referencia `gallery:…` (`collections/gallery.ts`).
- Los recortes tienen que venir con transparencia: la aplicación no recorta.
- Falta: guardar un diseño propio como plantilla y probarlo en la app compilada.

## Orden de implementación

| # | Qué | Quién |
|---|---|---|
| 1 | Manager lista-detalle (layout, limpieza de comandos de espacio, grupos colapsables, propiedades en el detalle con candado PLUS) | Claude |
| 2 | **Especificación del paquete** (`collection.json`) | ChatGPT — *Encargo 1* |
| 3 | **Maquetas de las variantes de distribución**, HTML suelto | ChatGPT — *Encargo 2* |
| 4 | **Paquetes de ejemplo**, buenos y rotos a propósito | ChatGPT — *Encargo 3* |
| 5 | Store + importador + validador + límite de error | Claude |
| 6 | La colección como un modo de vista más en Jugar | Claude |
| 7 | «Asignar colección» en el Manager (campo en el detalle y botón para varios marcados) | Claude |
| 8 | Editor nativo de colecciones | Claude |
| 9 | **La skill** para que un modelo arme paquetes solo | ChatGPT — *Encargo 4* |

Lo que **no** va a ChatGPT: el importador, el store, el límite de error y cualquier cosa que toque las plantillas de diseño o las stores de la app. Ahí el contexto del repositorio es el trabajo.

---

# Encargos para ChatGPT

> Para Seba: pasale **Encargo 1** primero y solo. Los encargos 2 y 3 pueden ir en paralelo con el 1 pero son más útiles después de que el 1 esté firme; el 4 va al final, cuando el formato no se mueva más.
> Cada encargo está escrito para que se entienda **sin ver nuestro código**: no hace falta darle nada más.

## Encargo 1 — La especificación del paquete de colección

Contexto que le das: *Game Access es una aplicación de escritorio (Windows) que organiza la biblioteca de juegos de PC. Queremos que el usuario pueda instalar «colecciones»: vistas personalizadas de sus juegos, que llegan como un paquete y aparecen en la aplicación como un modo de vista más. El paquete es un zip con un `collection.json` y sus imágenes. No contiene código.*

Lo que tiene que entregar: **un documento de especificación en Markdown** (en español) del formato, con esto dentro.

1. **El zip.** Qué archivos lleva y con qué nombres (`collection.json` obligatorio en la raíz; una carpeta `img/` para las imágenes). Rutas siempre relativas y siempre dentro del zip: nada de `..`, rutas absolutas ni direcciones web. Topes: tamaño del zip (propone uno, del orden de 20 MB), cantidad de imágenes, tamaño de cada imagen, formatos aceptados (webp, png, jpg).
2. **El `collection.json`,** campo por campo, con tipo, si es obligatorio, valor por defecto y un ejemplo. Como mínimo:
   - identidad: `id` (slug), `nombre`, `version` (semver), `autor`, `descripcion`, `idiomas` (los textos del paquete en varios idiomas: por lo menos `es` y `en`);
   - `plantilla`: el nombre de la variante de distribución (ver Encargo 2) y sus parámetros;
   - `arte`: qué imagen va en cada lugar (banner, fondo, adorno de los costados), cada una apuntando a un archivo del zip, y qué hacer cuando falta;
   - `colores`: el juego fijo de variables (`--col-fondo`, `--col-tinta`, `--col-acento`, `--col-radio`, `--col-borde`…). **Vos propone la lista cerrada**: cuáles son, qué tipo de valor acepta cada una (color, largo en px o rem, número) y los límites. Nada fuera de esa lista se acepta.
   - `transiciones`: nombres de un conjunto cerrado (por ejemplo `ninguna`, `fundido`, `deslizar`, `crecer`, `inclinar`) con su duración en milisegundos, con topes mínimo y máximo.
   - `juegos`: la pertenencia que trae el paquete, opcional. Dos formas que se suman: `app_ids` (números de Steam) y `generos` (conceptos como `racing`, `sports`, `survival`). Si no hay ninguna, la colección arranca vacía y el usuario le asigna los juegos.
3. **Las reglas de validación**, como lista de comprobaciones concretas y en orden, cada una con **el mensaje de error que le mostraríamos al usuario, en español, explicando qué arreglar** (no códigos ni jerga). Ejemplos de lo que tiene que cubrir: el JSON no parsea, falta un campo obligatorio, la versión del formato no la entendemos, una imagen declarada no está en el zip, una imagen del zip que nadie declara, una ruta que se escapa del zip, un color que no es color, una duración fuera de rango, una variable de color que no está en la lista, un nombre de plantilla desconocido, el zip pasado de tamaño.
4. **`formato_version`**: cómo versionamos la especificación y qué hace la aplicación con un paquete de una versión más nueva de la que conoce (rechazarlo con un mensaje claro) o más vieja (aceptarlo).
5. **Un ejemplo completo y comentado** del `collection.json` de la colección de carreras que describimos abajo.

Lo que **no** tiene que hacer: nada de JavaScript, ni de nuestra aplicación, ni tests, ni código de validación. Solo el documento del formato. Si algo no está decidido, que **proponga** un valor y lo marque como propuesta en vez de dejarlo abierto.

## Encargo 2 — Las maquetas de las variantes de distribución

Lo que tiene que entregar: **un archivo `.html` independiente por variante** (todo dentro: HTML, CSS y, si hace falta para el hover, un poco de JS propio), que se abra con doble clic y se vea funcionando con 12 juegos de mentira. Cada archivo lleva arriba, en un comentario, qué parámetros necesitaría del `collection.json`.

Reglas para las maquetas:

- Fondo oscuro, nada de librerías ni fuentes de internet (fuentes del sistema), nada de imágenes externas: un rectángulo de color con el nombre del juego hace de portada.
- Todo medido con variables CSS al principio del archivo, para que después se puedan reemplazar por las nuestras.
- Que funcione de 1000 px de ancho hasta 1920 px.

Las variantes que queremos ver:

1. **Carreras** (la que describió Seba, la más importante): un **banner ancho arriba** con la imagen que el usuario elija (un auto, una pista, cualquier cosa) y, debajo, los juegos acomodados en **barras diagonales** que muestran solo una parte de la imagen; al pasar el cursor, la barra **se expande** y se ve la imagen completa, **todavía en diagonal**, con los botones de **Jugar** y uno o dos más. Simple: sin profundidad 3D ni rotaciones raras, la diagonal se mantiene siempre.
2. **Con banner arriba** y los juegos en mosaico normal.
3. **Con imagen de fondo** a toda la vista y los juegos en una fila que se desliza de costado.
4. **En mazos**: grupos con un título cada uno y los juegos apilados como cartas.
5. **En estante**: los juegos de canto, como cajas en una repisa, y el elegido se adelanta.

## Encargo 3 — Paquetes de ejemplo

Cuando el Encargo 1 esté entregado, que arme los zips de ejemplo **según esa especificación**:

- **Tres buenos**: carreras, deportes y supervivencia. Las imágenes pueden ser placas de color generadas por él (no hace falta arte real), con el tamaño y el formato que diga la especificación.
- **Siete rotos a propósito**, uno por cada clase de error, con una línea que diga qué está mal en cada uno: JSON que no parsea, campo obligatorio ausente, imagen declarada que no está, ruta que se escapa del zip (`../`), color inválido, variable de color que no está en la lista, plantilla desconocida.

Son el material con el que probamos el importador.

## Encargo 4 — La skill para armar colecciones

Al final, cuando el formato no se mueva más: **un archivo que un modelo pueda leer para armar paquetes de colección solo**, a partir de lo que pida el usuario («quiero una colección de juegos de terror con fondo oscuro y las portadas en mosaico»). Lleva el formato entero, la lista cerrada de variables y transiciones, las variantes de distribución con sus parámetros, los límites, los errores frecuentes y dos o tres ejemplos completos. Que termine diciendo cómo se empaqueta el zip y cómo se importa en Game Access.

---

## La colección de carreras (lo que pidió Seba, 2026-11-19)

Es el caso de referencia para la especificación y la primera maqueta:

- **Arriba, un banner ancho** con una imagen que pone el usuario: un auto, una pista, lo que sea.
- **Debajo, los juegos en barras diagonales.** Cada barra muestra solo una parte de la imagen del juego.
- **Al pasar el cursor, la barra se expande** y muestra la imagen completa, **sin salir de la diagonal**, con los botones de Jugar y alguno más.

Nada más que eso: la gracia está en la diagonal y en que se expanda.

---

## Diseño de la página de una colección como JSON (Seba, 2026-12-05)

La página de un mosaico se describe con **un documento JSON** (`collections/design.ts`): `{format, version, name, layout:"mosaico", grid, mosaic:{banner,left,right,grid}}`, con los mismos datos que cambia el editor (marcos con fondo, borde, tamaño y elementos con todas sus propiedades). Se guarda y se carga desde el inspector (grupo «Diseño en archivo» de la raíz) y **la IA lo escribe por MCP** sin tocar la pantalla.

- **Archivos:** `%LOCALAPPDATA%\gameAccess\collections\designs\<nombre>.json` y las imágenes subidas en `...\collections\assets\` (`src-tauri/src/collection_designs.rs`; en la vista previa del navegador lo guarda en el almacenamiento de la página, `collections/designStore.ts`). Lo que se instala con la app y no se puede cambiar: los ejemplos y la guía, en `public/collection-designs/` (`index.json`, `carreras.json`, `minimo.json`, `GUIDE.md`).
- **Imágenes:** `gallery:<juego>/<tipo>/<nombre>` (las de `src/assets/colecciones/`, que entran en el instalador) o `asset:<archivo>` (subidas). Una ruta de un archivo de una PC no viaja en un diseño.
- **Herramientas MCP** (`mcp/designTools.ts`, sin modo desarrollador): `collection_design_guide` (leer primero), `collection_design_list`, `collection_design_get`, `collection_design_check`, `collection_design_set` (aplica a una colección o crea una, abre la página y devuelve `warnings`), `collection_asset_upload` y `collection_preview` (captura de la ventana).
- **Cómo aprende la IA:** la guía la sirve la propia herramienta (versionada con la app, sirve a cualquier cliente MCP, no una skill aparte) más un ejemplo real: `carreras`, hecho solo con la galería incluida.
- **Pendiente:** otros layouts (carreras con franjas, portada, domo) como plantillas del mismo árbol; efectos reales de la grilla de evento y fondo `game`/`image`; el paquete ZIP de [[Formato de paquetes de colección]] podría envolver este JSON más adelante.
