---
tipo: investigación
---
# SteamGridDB

> Lo encontró Seba (2026-11-22) mientras peleábamos con el arte de los juegos en [[Colmena]]. Leído de la
> especificación oficial (`https://www.steamgriddb.com/static/openapi.yml`) y de los términos de uso, no de memoria.

## Qué tiene, y por qué importa acá

Una base comunitaria de arte de juegos. Lo que la hace valiosa para nosotros es **en qué medidas lo publica**:

| tipo | medidas |
|---|---|
| **grids** | 460 × 215 · 920 × 430 · 600 × 900 · 342 × 482 · 660 × 930 · **512 × 512** · **1024 × 1024** |
| heroes | 1920 × 620 · 3840 × 1240 · 1600 × 650 |
| logos | el logo del juego, con fondo transparente |
| icons | el ícono, cuadrado |

**Hay arte cuadrado.** Un hexágono de punta al costado tiene proporción 1,15, así que un cuadrado es lo más
parecido que existe —mucho mejor que el `hero_capsule` de Steam (0,83), que es lo que usamos hoy—. Con eso el hueco
alrededor casi desaparece y no hay que recortarle nada arriba.

Y los **logos con fondo transparente** abren otra puerta: hoy el nombre del juego compite con el título que viene
quemado en la carátula. Con el logo aparte se puede elegir dónde ponerlo.

## Cómo se usa

- Base: `https://www.steamgriddb.com/api/v2`
- Por juego de Steam: `/grids/steam/{appid}`, `/heroes/steam/{appid}`, `/logos/steam/{appid}`, `/icons/steam/{appid}`
- También `/games/steam/{appid}` y `/search/autocomplete/{term}`
- Filtros: `styles`, `dimensions`, `mimes`, `types`, `nsfw`, `humor`, `epilepsy`, `oneoftag`, `page`, `limit`
- Autenticación: `Authorization: Bearer <token>`, **una clave por cuenta**, que se saca en las preferencias del sitio
- La especificación **no documenta límites de pedidos**

## El problema, que es de permisos y no técnico

Los términos de uso (vigentes desde 2019-07-31) dicen que no se puede:

- «access the Service for any reason other than your **personal, non-commercial use**»
- «use the Site or the Service … **in connection with a commercial enterprise**»
- «make any **automated use** of the Site, the Service or the related systems»

**Game Access es un producto que se cobra.** Eso quiere decir que poner una clave nuestra en la app, o un proxy en
nuestro servidor, va contra los términos tal como están escritos. La licencia que dan los que suben el arte es a
«each user of the Service», o sea a la persona, no a una aplicación que lo redistribuya.

El camino que sí se sostiene es el de **Steam Art Manager** (GPL-3, listado por ellos mismos entre los proyectos que
usan la API): **cada usuario pone su propia clave** y el arte se baja para su propia biblioteca. Aun así, como lo
nuestro se cobra, lo correcto es **escribirles y preguntar** antes de publicarlo; mantienen una lista de proyectos
que usan la API y son accesibles.

## Cómo quedó hecho (2026-11-22)

Seba eligió el camino de **la clave de cada usuario**.

- **Todo pasa por Rust** (`src-tauri/src/steamgriddb.rs`). No es por gusto: la API **no manda cabeceras de CORS**, así
  que desde la ventana el pedido ni sale —probado: `Failed to fetch` y el aviso de CORS en la consola—. De paso la
  clave queda donde la de la IA, en un archivo que Windows protege (DPAPI), y a la interfaz solo le llegan si hay
  una y sus últimos cuatro caracteres.
- Comandos: `steamgrid_state`, `steamgrid_save_key`, `steamgrid_forget`, `steamgrid_art(app_id)`.
- Se pide `dimensions=512x512,1024x1024&nsfw=false&humor=false&types=static&limit=1`.
- **Cada app id se pregunta una sola vez por sesión**, y se recuerda también cuando no hay arte. El uso automatizado
  es justo lo que sus términos miran con lupa.
- La clave se pega en **Configuración › Apariencia** (`GameArtSettings.tsx`). Viene apagado; sin clave la app anda
  igual con el arte de Steam.
- El orden de la imagen quedó: **la que puso el jugador → SteamGridDB → `hero_capsule` → la del catálogo**
  (`library-hive/covers.ts`).

**Lo que falta verificar**, y no se puede desde el navegador: el panel de Configuración no se alcanza en la maqueta
del navegador, y los comandos de Tauri no existen ahí. Hay que probarlo en la app de verdad, con una clave puesta.

## El selector de imágenes por juego (2026-11-28)

Personalización › «Elegir imagen…» (`GameImagesOverlay.tsx`, GUI_DESIGN §4.57). Con la clave puesta, ofrece lo que
publica SteamGridDB para cada forma (comando `steamgrid_list`: portada y apaisada de `grids`, colmena de los grids
cuadrados, banner de `heroes`). Se pide recién cuando el jugador mira esa forma y una vez por sesión. Herramientas
MCP: `game_art_options` y `game_card_set`.

La ventana solo cargaba imágenes de Steam (CSP), así que las direcciones de SteamGridDB no se veían en la app: se
agregó `https://*.steamgriddb.com` a `img-src`. **Falta probar en la app con una clave real.**

## Cómo se pensó antes de hacerlo

1. Opcional y apagado por defecto, con la clave del usuario en Configuración, como la de OpenRouter.
2. El orden de dónde sale la imagen pasa a ser: **la que puso el jugador → SteamGridDB (si hay clave) →
   `hero_capsule` → la del catálogo**.
3. Pedir `dimensions=512x512,1024x1024` y `nsfw=false&humor=false`.
4. **Guardar lo que se consulta**, por app id y para siempre: «automated use» y la carga sobre su servidor son
   justamente lo que los términos miran con lupa.
