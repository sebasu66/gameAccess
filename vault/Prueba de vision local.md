---
tipo: encargo
---
# Encargo: probar un modelo de visión local para elegir arte

> Para pasarle a otro agente (DeepSeek u otro). Escrito por Claude el 2026-11-22 a pedido de Seba.
> Contexto: [[IA en la app]] · [[Colmena]] · [[SteamGridDB]]

## Qué hay que averiguar

Game Access muestra el mismo juego en varias vistas con **huecos de forma distinta**: un hexágono en la colmena, un
panel apaisado en la ficha del juego. Para cada juego hay **varias imágenes candidatas** (las de Steam y las de
SteamGridDB), y cuál queda mejor **depende del hueco**, no del juego.

La pregunta de esta prueba es una sola: **¿un modelo de visión chico, corriendo local, puede elegir bien cuál
candidata va en cada hueco?** Si la respuesta es sí, ese análisis se corre una vez por juego en la PC de Seba y el
resultado se sube al servidor; los clientes solo leen la respuesta.

**No hay que integrar nada en la app.** Esto es una prueba aparte, con su carpeta y sus scripts.

## Modelos a probar, en este orden

Medidos en Hugging Face, contando el modelo **y su proyector de visión** (`mmproj`, que hace falta sí o sí):

| modelo | archivos | total |
|---|---|---|
| `ggml-org/SmolVLM-256M-Instruct-GGUF` | 328 MB (f16) + 104 MB (mmproj Q8) | **~430 MB** |
| `ggml-org/SmolVLM-500M-Instruct-GGUF` | 820 MB + 109 MB | **~930 MB** |
| `ggml-org/SmolVLM2-2.2B-Instruct-GGUF` | 1.113 MB (Q4_K_M) + 593 MB | **~1,7 GB** |
| `ggml-org/Qwen2.5-VL-3B-Instruct-GGUF` | 1.930 MB (Q4_K_M) + 845 MB | **~2,8 GB** |

**Empezar por el más chico.** Lo que interesa saber es cuál es el más chico que alcanza, no cuál es el mejor. Subir
de escalón solo cuando el anterior falle, y dejar anotado en qué falló.

Correrlos con `llama.cpp` (`llama-server` con `--mmproj`) o con Ollama, lo que sea más rápido de poner en marcha.
Lo único no negociable es que **corra local y sin clave**: de eso se trata la prueba.

## Cómo mostrarle las imágenes

Esta es la parte que importa y la idea es de Seba: **el modelo no tiene que ver la pantalla real, sino una maqueta
con la misma distribución**, donde lo ocupado se dibuja como cajas planas y lo libre queda para la imagen.

Por qué: la pantalla real trae texto, bordes, sombras y arte de fondo que distraen. Lo que se quiere preguntar es
geométrico —si el personaje queda centrado, si el logo cae en el hueco de la derecha, si sobra espacio vacío—, y eso
se ve mejor contra cajas planas.

**La geometría de la maqueta tiene que ser idéntica a la de la vista real.** Si no, la respuesta no sirve para nada.

### Maqueta 1 — hexágono de la colmena

Los números salen de `apps/desktop/src/library-hive/LibraryHive.tsx`:

- Hexágono **de punta al costado**: ancho `2S`, alto `√3·S`, con `S = 100`. Proporción 1,155.
- El dibujo ocupa el **88 %** de su celda (constante `FACE`).
- La carátula entra **apoyada en el borde de arriba** y más chica: caja de `1,4·S` de ancho por `0,84·√3·S` de alto,
  empezando a `0,12·√3·S` del borde de arriba, con `preserveAspectRatio="xMidYMin meet"`.
- Lo que sobra al costado se rellena con el color de los bordes de la propia imagen.
- **Abajo del hexágono** va el nombre del juego: dibujar esa franja como caja ocupada.

### Maqueta 2 — ficha del juego

Pedirle a Seba el detalle; a hoy la ficha está en `apps/desktop/src/library-manager/GameDetail.tsx` y hay que mirar
qué áreas quedan libres. Lo que se necesita de cada una: el rectángulo de la imagen, y encima las cajas de lo que la
tapa (título, botones, texto).

### Cómo se arma cada lámina

Para **cada candidata**, una imagen PNG con:

1. El fondo de la maqueta, gris neutro.
2. La candidata, recortada y escalada **exactamente como la pondría la vista real**.
3. Encima, las zonas ocupadas como **cajas planas de color sólido** (un gris más oscuro), sin texto.

Y después **una sola lámina con todas las candidatas juntas**, numeradas 1, 2, 3…, del mismo tamaño y en fila.

## Qué preguntarle

**Preguntar comparando, no puntuando.** Los modelos chicos son mucho mejores eligiendo entre opciones a la vista que
dando una nota absoluta. Una sola llamada con la lámina de todas, no una por candidata.

Las preguntas tienen que ser **verificables**, no de gusto. Nada de «¿cuál es más linda?». Estas cuatro:

1. ¿En cuál se ve **entero el personaje o el motivo principal**, sin que lo corten los bordes ni las cajas?
2. ¿En cuál **el texto dibujado en la propia imagen** (el título del juego) queda entero y no tapado por una caja?
   Y por separado: **¿cuáles traen texto dibujado y cuáles no?**
3. ¿En cuál **sobra menos espacio vacío** dentro del hueco?
4. Con todo eso, **¿cuál conviene?**

Pedir la respuesta en JSON, con esta forma:

```json
{ "mejor": 2, "con_titulo": [1, 3], "motivo": "en la 2 el personaje queda centrado y no lo corta el borde" }
```

## Cómo saber si sirve

**Antes de correrlo sobre todo el catálogo**: elegir **20 juegos** y que Seba diga a ojo cuál candidata va en cada
hueco. Esa es la referencia. Después correr el modelo sobre esos mismos 20 y comparar.

- Si acierta **18 o más**, sirve y se puede escalar.
- Entre 14 y 17, probar el escalón siguiente de modelo antes de tocar el prompt.
- Menos de 14 con el chiquito, subir de modelo. Si falla también el de 3B, el problema es la pregunta, no el tamaño.

Anotar **en qué se equivoca**, no solo cuánto: no es lo mismo fallar en «tiene título» que en «queda centrado».

## Qué guardar

Un JSON **por juego y por vista**, porque la que gana en la colmena no es la que gana en la ficha:

```json
{ "292030": { "colmena": "<url>", "ficha": "<url>", "con_titulo": true } }
```

## Lo que ya está hecho y conviene reusar

No hace falta rehacer nada de esto; está en el repositorio:

- **Las candidatas**: `apps/desktop/src/library-hive/covers.ts` tiene el orden (la del jugador → SteamGridDB →
  `hero_capsule` → la del catálogo) y las direcciones de las imágenes de Steam.
- **SteamGridDB**: `apps/desktop/src-tauri/src/steamgriddb.rs` ya pide el arte cuadrado con la clave del usuario.
  Para esta prueba alcanza con pegarle a la API con `curl`; la clave la pone Seba.
- **Medir píxeles**: `apps/desktop/src/library-hive/edgeColours.ts` saca el color de los bordes achicando la imagen
  a una grilla chica. El mismo truco sirve para medir contraste y dónde está lo cargado de la imagen.
- **Lo que se puede medir, medirlo y no preguntarlo.** Si una candidata queda recortada en ese hueco, o no tiene
  contraste donde va el texto, se descarta sola. **El modelo entra para el empate y para «¿trae título?»**. Eso baja
  mucho cuántas llamadas hacen falta y hace la prueba más honesta: se mide al modelo en lo que de verdad no se puede
  calcular.

---

# Resultado (2026-11-23)

> Corrido por Claude en la PC de Seba, con red y con la 2080 Ti. Los scripts están en
> `tools/prueba-vision-local/` (ver su `README.md`); los números de acá salen de los JSON de `salida/`.
> **Falta la referencia de Seba**, así que esto todavía **no es un aprobado ni un desaprobado**: es lo que se puede
> decir sin ella, que resultó ser bastante.

Un intento anterior corrió en un entorno sin internet: no pudo bajar ninguno de los cuatro modelos ni traer arte
real, y armó la prueba alrededor de dos modelos que ya tenía instalados (que no son candidatos) y de imágenes
inventadas. Eso quedó descartado. Acá se bajaron los cuatro modelos del encargo, con arte real de Steam de 20 juegos.

## 1. Lo que se mide primero: casi no hay empate

Antes de preguntarle nada a un modelo, se midió cada candidata en cada hueco con la geometría real
(`geometria.py`, sacada de `LibraryHive.tsx` y de `GameDetail.tsx` + `list-detail.css`), y se descartó por cálculo
lo que se puede descartar: lo que el hueco recorta (medido sobre **el detalle** de la imagen, no sobre el área: no
es lo mismo perder cielo que perder la cara del personaje), lo que deja de hueco a relleno plano, y la luz de la
imagen justo donde va el nombre.

Con las candidatas de Steam (sin SteamGridDB, que necesita la clave), sobre 20 juegos:

| hueco | candidatas por juego | quedan después de medir |
|---|---|---|
| **colmena** (hexágono) | 3 o 4 | **1 en 14 juegos, 0 en 6** |
| **ficha** (panel apaisado) | 3 o 4 | **2 en los 20** |

**En la colmena no hay empate.** La medición sola decide: gana `hero_capsule` siempre que exista (es la única
parecida a un cuadrado, 0,83 contra 2,14 y 3,10). Las apaisadas dejan entre el 58 % y el 72 % del hexágono a relleno
plano, y la vertical de 600 × 900, el 32 %. **Para la colmena el modelo no hace falta.**

Y sale un dato que no era la pregunta pero importa: **en 6 de 20 juegos no existe `hero_capsule`**, y ahí ninguna
candidata de Steam pasa. En esos juegos el hexágono hoy se ve con un parche grande de color liso. Es justo el agujero
que taparía el arte cuadrado de [[SteamGridDB]].

**El único empate real es la ficha, y es siempre el mismo**: `header_image` (460 × 215, trae el logo del juego)
contra `hero_image` (1920 × 620, es un fondo ancho). Los números no lo deciden —el ancho entra entero porque es más
apaisado que el hueco, y eso habla de su proporción, no de si se le lee el motivo—. Lo decide el contenido: si el
título se lee, si el personaje queda entero. **Ahí es donde entra el modelo, y en nada más.**

## 2. La escalera, del más chico al más grande

Motor: `llama.cpp` (`llama-server --mmproj`, compilación Vulkan) en la 2080 Ti. Todo local, sin clave.

Antes de dejar que ninguno juzgue arte, el filtro de agudeza: diez láminas con una forma de un color sobre gris, y
que las nombre. La forma se pregunta con las opciones en los dos órdenes, porque estos modelos tienden a contestar
**la última de la lista** y así ese sesgo se ve en vez de pasar por acierto.

| modelo | agudeza (formas · colores) | arte, 4 candidatas | arte, el empate de la ficha (2) |
|---|---|---|---|
| **SmolVLM-256M** | 8/10 · **8/10** → **no pasa** | — | — |
| **SmolVLM-500M** | 10/10 · 10/10 → pasa | **0 de 40** respuestas utilizables | 0 de 20 |
| **SmolVLM2-2.2B** | 10/10 · 10/10 → pasa | JSON 40/40, pero **12/40** firmes | **0/20 firmes, 20/20 por posición** |
| **Qwen2.5-VL-3B** | 10/10 · 10/10 → pasa | JSON 40/40, **21/40** firmes | **14/20 firmes** |

«Firme» quiere decir que contesta **la misma candidata** cuando se le da la misma lámina con las candidatas en el
orden inverso. No es un capricho: si la respuesta cambia al mover las imágenes de lugar, el modelo contestó por
posición y no por imagen, y una de las dos respuestas está mal seguro.

### En qué se equivocó cada uno

- **SmolVLM-256M (430 MB)**: no pasa la agudeza. Dijo **«rojo» por naranja y «rojo» por blanco**. Además la forma le
  cambia con el orden de las opciones (2 de 10). El que confunde colores no puede juzgar arte: no siguió.
- **SmolVLM-500M (930 MB)**: ve bien (colores 10/10), pero **no contesta la pregunta**. Con el ejemplo de JSON en el
  prompt lo copiaba palabra por palabra; sacado el ejemplo, devuelve listas sueltas («1. 2 / 2. 3 / 3. 1») o un
  número suelto. Preguntándole de a una cosa y pidiendo un dígito, contesta **«1» a todo**, y sigue contestando «1»
  con la lámina al revés: elige por posición, no mira.
- **SmolVLM2-2.2B (1,7 GB)**: agudeza perfecta y JSON perfecto —40 de 40 bien formados—, y ahí se termina lo bueno.
  Eligió la posición 1 en 23 de 40, y en el empate de dos candidatas **contestó la misma posición las 20 veces**, con
  la lámina derecha y con la invertida. El «motivo» que da es la pregunta repetida («the title is complete and not
  covered by a grey box»), no algo de la imagen. Y en «¿cuáles traen título?» nombró **siempre exactamente dos** y
  **nunca las mismas** al invertir el orden (0 de 40).
- **Qwen2.5-VL-3B (2,8 GB)**: el único que parece mirar. Reparte las elecciones entre las cuatro posiciones
  (13/12/8/7, sin sesgo), acierta la colmena donde la medición también dice `hero_capsule`, y en el empate de la
  ficha es firme **14 de 20** y elige casi siempre `header_image`, que es lo razonable. Pero las otras **6 cambian de
  respuesta con solo mover las imágenes de lugar**. En «¿cuáles traen título?» coincide consigo mismo 8 de 40.

### Lo que ya se puede decir sin la referencia

La firmeza es techo de acierto: en las 6 comparaciones donde la respuesta se da vuelta sola, una de las dos está mal.
Con 14 firmes de 20, **Qwen2.5-VL-3B no llega al 18 de 20 del criterio más que por suerte** (esperado ≈ 17). Los tres
más chicos no están cerca. Dicho de otro modo: **de la escalera del encargo, ninguno alcanza para elegir arte**, y el
más chico que al menos mira la imagen es el de 3B, el más grande de los cuatro.

Eso **no cierra la pregunta**, porque el criterio es la referencia de Seba y porque el encargo dice que si falla
también el de 3B «el problema es la pregunta, no el tamaño». Lo de arriba es compatible con las dos cosas.

## 3. Lo que quedó sin probar

- **La referencia de Seba.** Está preparada: `salida/laminas/referencia.html` muestra los 20 juegos con sus
  candidatas ya puestas en la maqueta de cada hueco, se elige con un clic y el botón baja un `referencia-seba.json`.
  Con eso, `python comparar.py referencia-seba.json` puntúa el filtro de medición y cada modelo, y dice en qué
  falla cada uno. **Sin eso no hay aprobado ni desaprobado, y no me invento un criterio propio.**
- **SteamGridDB.** La prueba corrió **solo con las candidatas de Steam**: hace falta la clave de Seba, y se pide
  por un archivo fuera del repositorio (`~/.gameaccess-steamgriddb-key`), nunca por el chat. Es la candidata que más
  podría cambiar el resultado de la colmena, sobre todo en los 6 juegos sin `hero_capsule`.
- **La imagen que pone el jugador**, primera de la cadena de `covers.ts`: no existe en una prueba automática.
- **Tocar la pregunta.** El encargo dice probar el escalón siguiente antes de tocar el prompt, y se respetó: todos
  los modelos recibieron la misma pregunta. Queda sin probar si al de 3B se le puede sacar más preguntando de a una
  cosa, con las candidatas de a dos y promediando los dos órdenes.
- **Modelos de fuera de la escalera** (Gemma 3 4B, Qwen3-VL): el encargo nombra cuatro y la pregunta era cuál es el
  más chico que alcanza, no cuál es el mejor.

## 4. Trampas que encontramos y conviene no volver a pisar

1. **El ejemplo de JSON en el prompt se copia.** SmolVLM-500M devolvía el ejemplo tal cual, con sus números y su
   «short reason», para todas las láminas. Parecía que contestaba y no miraba nada.
2. **Preguntar con las opciones en un solo orden regala el resultado.** Estos modelos contestan la primera o la
   última. Hay que preguntar las dos veces y contar como válido solo lo que no cambia; las candidatas van barajadas
   con semilla por juego.
3. **Medir el recorte adentro del lienzo da siempre cero**: lo que el lienzo recorta ya no existe ahí. El detalle
   perdido se mide **en coordenadas de la imagen**, con el hueco corrido a su sistema.
4. **Verificar que la imagen de verdad llega al modelo** antes de creerle: dos láminas distintas tienen que dar dos
   respuestas distintas (`cliente.verificar_vista`). Si una respuesta vuelve sospechosamente rápido, desconfiar.
5. **El Python de esta PC no tiene certificados**: todo `https` desde `urllib` falla. Las descargas van con `curl`.
