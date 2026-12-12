---
tipo: diseño
---
# La colmena

> Una forma de navegar los juegos, no una decoración. Sale del prototipo `examples/colmena`, que hasta ahora era una
> maqueta suelta (Seba, 2026-11-22).

## Qué es

Una vista de la biblioteca, al lado de la grilla y los mazos (el selector de vista de la barra de Jugar). En el
centro está tu biblioteca; alrededor, **seis hexágonos, uno por género**. Al abrir uno, el género **se extiende hacia
afuera en sus juegos**, cada uno en su propio hexágono con su imagen, y la cámara panea en esa dirección. Del centro
se vuelve tocando el centro o con Escape.

**No se usa la «flor» del prototipo**, donde cada hexágono se abría en un abanico de paneles. Acá lo que se abre son
juegos.

## Cómo se ve

Es un lugar donde mirar, así que ocupa todo lo que puede y se mira **en ángulo**: la perspectiva está en el escenario
y la inclinación en el tablero, de modo que la cámara sigue siendo un paneo plano del `viewBox` y las dos cosas no se
pelean.

Cada hexágono ocupa un poco menos que su lugar en el panal: ese aire es lo que separa una imagen de la otra.
Pegadas se leían como una sola mancha (Seba, 2026-11-22).

Las imágenes se ven **como a través de un vidrio**: un reflejo de arriba hacia abajo y una **sombra interior** que
entra desde todos los bordes. Las que no estás mirando van desaturadas y un poco apagadas; la que está abajo del
puntero toma color, se le enciende el borde y **recién ahí aparece su nombre**. Sin hover no hay etiquetas: la imagen
es el juego.

## La pieza de cada género

Cada hexágono de género es **una sola imagen** (`public/ga/colmena/generos/<género>.png`): el símbolo y el vidrio
vienen juntos, dibujados como una pieza de hardware. Debajo va una copia desenfocada que la enciende (el bloom) y
las dos crecen un poco al pasar el puntero; la pieza va algo más adentro que el hexágono.

El **símbolo va arriba y el nombre del género abajo**, sin pisarse, y el hexágono **no lleva número**: ese número
era de la maqueta, para nombrar las celdas.

**El panal es de punta al costado** (lado plano arriba) porque así está dibujada la pieza, y la pieza manda. El
nombre del archivo es el género sin acentos ni mayúsculas (`symbolOf` en LibraryHive.tsx normaliza lo que trae
Steam); el género que no tenga pieza muestra solo su nombre.

## Qué juegos entran

Como mucho **diez por género**: la colmena es una vista, no la grilla entera. Entran primero los que tienen ese
género **en primer lugar** —es su género principal— y después los que lo incluyen; dentro de cada montón, **los
jugados hace menos tiempo primero**, que es el criterio para cuando hay más de diez.

## El nombre del juego

El nombre se dibuja **en su propia capa, al final del dibujo**: adentro del grupo de su juego quedaba tapado por
los hexágonos que se dibujan después. Entra en dos renglones cuando es largo, y el encuadre de la cámara reserva
lugar abajo para que no quede cortado contra el borde.

Al pasar por encima aparece **solo el nombre, debajo del hexágono** —no encima: muchas carátulas ya traen su
título dibujado y poner otro arriba competía con él—. Una línea sola, con puntos suspensivos si no entra, en la
volanta que ya usa la app (`--ga-label-font` en mayúsculas con su espaciado), que es fina y está para informar, no
para componer, en la misma letra condensada y en
mayúsculas del título del panel de Actividad (`--ga-scene-word-family`). Sin marco, sin ficha, sin datos: detrás del
texto hay un desenfoque de lo que haya y una sombra negra que se desvanece hacia arriba —el humo—, y nada más.

El humo y el desenfoque **se apagan en todas las direcciones**, sin ningún borde recto. Están dibujados **en SVG**,
no en CSS: una máscara ovalada en unidades de la propia caja —una sola para todas las celdas— con la carátula
desenfocada y una mancha oscura adentro.

Hacerlo con `mask-image` y `backdrop-filter` sobre el texto **no funciona acá**: adentro de un `foreignObject` la
máscara se calcula pero no se pinta, así que el humo quedaba como un rectángulo con los tres lados filosos por más
que la máscara dijera lo contrario (Seba lo marcó tres veces, 2026-11-22). Si alguna vez hace falta este efecto en
otra parte del SVG, el camino es el de acá, no el de CSS.

Antes había una ficha al costado con nota, jugadores y última partida; se sacó porque tapaba el panal y porque lo
que hace falta mientras recorrés es reconocer el juego, no leer su ficha (Seba, 2026-11-22). **Tampoco hay reflejo
en el hover**: cruzaba la carátula y la hacía más difícil de leer, que es lo contrario de lo que se busca.

**Un clic pregunta antes de jugar**, con la misma pieza que usa Big Picture (`BigPlayConfirm`): no es una copia, es
el mismo componente, así que la pregunta se ve y se contesta igual en los dos lados.

**La carátula se ve entera.** Recortada al hexágono se perdía parte del título que viene dibujado en ella (Elden
Ring, The Witcher), que es justo lo que sirve para reconocer el juego. Lo que queda arriba y abajo se rellena con
**el color del borde de la propia carátula**: `edgeColours.ts` achica la imagen a una grilla chica —que es la manera
barata de promediar— y lee la primera y la última franja, y con esos dos colores se arma el degradé de la celda. En
Baldur's Gate da azul grisáceo arriba y casi negro abajo, que es lo que corresponde.

Dos cosas tapaban ese color aunque estuviera bien calculado, y conviene recordarlas: **una regla de CSS con `fill`
le gana al atributo del SVG**, así que el degradé no llegaba a pintarse; y la sombra interior de la celda estaba
tan cargada que apagaba los bordes. Además, el borde de arriba y el de abajo de la carátula **se desvanecen**, así
el relleno continúa la imagen en vez de cortarse con una línea.

Antes se probó estirar la imagen y agrandarla: las dos sacaban el color del centro y no del borde, y por eso Baldur's
Gate se rellenaba de gris y Elden Ring, de dorado. **No alcanza con deformar la imagen: hay que mirar los píxeles**
(Seba, 2026-11-22). Si el servidor de la imagen no deja leerla (sin CORS), la celda se queda con su color de siempre.

**Cuál imagen.** Medidas sobre el CDN de Steam (Seba preguntó, 2026-11-22):

| archivo | tamaño | proporción |
|---|---|---|
| `capsule_231x87` | 231 × 87 | 2,66 |
| `library_hero` | 1920 × 620 | 3,10 |
| `header` | 460 × 215 | 2,14 |
| `capsule_616x353` | 616 × 353 | 1,75 |
| **`hero_capsule`** | **374 × 448** | **0,83** |
| `library_600x900` | 600 × 900 | 0,67 |

La colmena usa **`hero_capsule`**, la más parecida a un cuadrado y la que la tienda muestra en su ficha: contra el
`header` deja mucho menos hueco alrededor del hexágono y trae el arte principal del juego en vez de una franja.

**No viene en los datos del catálogo**: se arma por convención desde el app id, así que se prueba antes de usarla y,
si no está, se cae a las que sí trae la ficha (`covers.ts`). En los 22 juegos de la maqueta existe en todos.

**Por encima de todo manda la imagen que el jugador le puso al juego** (la portada de su ficha, `gameCard.ts`,
que se cambia en Personalización › Portada). Con eso cualquiera arregla por su cuenta un juego con mal arte, sin
que tengamos que resolverlo nosotros (Seba, 2026-11-22).

**Las tres capas que apagaban la imagen** y cuánto quedó cada una, porque sumadas no se notaba de dónde venía
(Seba, 2026-11-22): el filtro del grupo cuando no está bajo el puntero (`saturate` .86, el oscurecido se sacó
del todo), la opacidad de la propia imagen (estaba en .9, ahora 1) y la sombra interior de la celda (de .34 a .16,
y empieza al 68 % del radio en vez de a la mitad). Antes de tocar el brillo de nada conviene mirar las tres.

La carátula **se apoya en el borde de arriba** del hexágono: los títulos vienen dibujados arriba, y centrada se
cortaban. Lo que sobra queda abajo, y entra **un poco más chica y despegada del borde**: ahí arriba el hexágono se angosta
—su lado de arriba mide la mitad que su ancho— y le cortaba las puntas al título. Por eso los huecos están **a los
costados**, y de ahí se leen los colores: de
las columnas de la izquierda y de la derecha, no de las filas de arriba y abajo.

## El clic y el foco

Lo que recibe el clic y el foco **no es el grupo del SVG sino un botón de HTML con forma de hexágono**, puesto
encima de cada celda y recortado con `clip-path`. Dos razones:

1. **Chromium le dibuja a los elementos del SVG su propio anillo de foco, un rectángulo, y `outline: none` no lo
   apaga.** Al volver de la pregunta de jugar el foco vuelve a la celda y aparecía un recuadro naranja alrededor del
   hexágono (Seba, 2026-11-22). En un botón de HTML el `outline` sí se apaga, y lo que marca el foco pasa a ser el
   borde del propio hexágono.
2. El recorte hace que el área sensible siga la forma del hexágono, así ninguno le roba los clics al de al lado.

## Vista inmersiva

La colmena no muestra los controles de la grilla: se van los filtros, el orden, las fichas de estado y las cuentas.
Quedan dos cosas y por una razón cada una: **la búsqueda**, porque filtra los juegos que entran al panal y entonces
sí sirve acá, y **el selector de vista**, porque es por donde se sale. Se hace con una clase en el `body` mientras la
vista está puesta, como el modo Big Picture.

## Personalizar

Simple a propósito: **se elige el género de cada hexágono y nada más**. Se llega desde el menú de la botonera del
marco, y se elige con fichas en un `GaSmoke`, que es justo para esto: corto y finito. Lo elegido se guarda en el
navegador; los hexágonos sin elección toman los géneros con más juegos.

## El menú de la pantalla

Esta vista es el primer caso de `navigation/screenMenu.ts`: una pantalla con navegación propia adentro publica su
menú y la tecla del medio de la botonera lo muestra en lugar de las secciones del árbol
([[Navegación por tiras]] §3d). Acá son los seis géneros y, al final, personalizar. **La tecla sigue haciendo lo
mismo de siempre; lo único que cambia son los ítems.**

## El buscador: apunta, no filtra (2026-11-27)

Seba buscó «Doom» —que tiene en la biblioteca— y no lo encontró. La vista recibía la lista **ya filtrada** por el
buscador de la barra, así que escribir rehacía el panal con los resultados: los seis géneros se calculaban sobre un
solo juego, cinco hexágonos quedaban «Sin género» y el juego no aparecía en ninguna parte. Y aunque el panal
quedara entero, un juego que es el once de su género tampoco se ve, porque cada hexágono muestra diez.

Entonces el buscador pasó a ser **un localizador**:

- La colmena recibe **toda** la biblioteca (`libraryGames`, en `LibraryRoom.tsx`: con el nombre que le puso el
  jugador y sin los juegos que escondió, pero sin el filtro de la búsqueda). El panal no se mueve nunca.
- Lo escrito arma una **lista de a dónde ir** al costado derecho (`hiveMatches`). Cada fila dice el juego y en qué
  hexágono está; tocarla abre ese género, la cámara panea hasta ahí y el juego queda señalado con su nombre puesto.
- El juego al que se fue **entra siempre, y entra primero** (`gamesOfGenre`, parámetro `pin`), aunque por antigüedad
  quedara afuera de los diez. Si no, llegar al hexágono y no encontrarlo era el mismo problema de antes.
- El hexágono es el de su **género principal** si está puesto; si no, el primero de los seis que incluya. El que no
  entra en ninguno queda listado y apagado, diciendo que no está en estos seis géneros: un botón que no lleva a
  ningún lado es peor que decir la verdad, y el camino es personalizar.

## Una fuente mejor, pendiente de permiso

[[SteamGridDB]] publica arte **cuadrado** (512 × 512 y 1024 × 1024), que es lo más parecido que existe a un
hexágono, y logos con fondo transparente. Resolvería de raíz el recorte y el relleno. El obstáculo no es técnico:
sus términos de uso lo limitan al uso personal y no comercial, y Game Access se cobra. Está todo anotado ahí.

## Lo que falta

- El panal de fondo llega hasta dos anillos; con diez juegos el abanico entra, pero si alguna vez se suben los
  juegos por género hay que ampliarlo.
- Los géneros salen de la ficha de Steam tal como vienen. Si aparecen géneros casi vacíos o repetidos (Indie contra
  Aventura), conviene una lista propia antes que ensuciar la personalización.
- Las imágenes son las del catálogo (`hero`, `header` o `capsule`, en ese orden). Falta ver cómo se porta con un
  juego sin ninguna.
