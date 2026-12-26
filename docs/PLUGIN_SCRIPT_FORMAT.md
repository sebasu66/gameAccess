# Formato del plugin como script (schema 1)

Diseño de la tarea PS.1 (`vault/Plugin como script.md`). Game Access ya lo cumple (PS.2 y PS.2b, `script_plugins.rs`): corre
`update` y `resolve`, guarda las listas y los perfiles, muestra las descargas con sus seeds y arma los ajustes desde el
manifiesto. El ejemplo es `plugin-script/provider.example.js`.

## Instalación (PS.3)

El mismo enlace de hoy, `gameaccess://install-plugin?url=…&sha256=…&name=…`. El zip lleva `manifest.json` y el código, arriba de
todo o dentro de una sola carpeta; solo se copian los archivos de ese nivel. Va a `%LOCALAPPDATA%\gameAccess\plugins\<id>`,
y al reinstalar se conserva el `settings.json` del jugador. Desinstalar borra esa carpeta. Mientras esté, el plugin viejo
(programa) con el mismo `id` no se arranca ni se lista; al desinstalarlo, el viejo vuelve.

## Carpeta

```
<id>/
  manifest.json   plugin-script/manifest.schema.json (ejemplo: plugin-script/manifest.example.json)
  provider.js     la lógica
```

## Reparto

| Game Access | El script |
|---|---|
| Baja todo lo que el script pide, guarda la base, cruza con los App ID, puntúa, busca seeds, descarga | Entiende las listas y los sitios de descarga |

El script **no tiene red propia** ni almacenamiento propio grande: una página no puede leer otro sitio sin su permiso
(CORS), así que todo pasa por `ga`. Solo corre mientras actualiza o resuelve un link; después la ventana se cierra.

## Lo que el script define

```js
globalThis.gaProvider = {
  // revisions: { "<lista>": "<revisión guardada>" }
  async update({ revisions }) {},   // emite lotes con ga.emit y devuelve un "summary"
  async resolve({ url, source }) {} // devuelve un "resolved"
};
```

## Lo que Game Access le ofrece

| Función | Qué hace |
|---|---|
| `ga.settings()` | Los valores de `manifest.settings`: `{ lists: ["https://…"] }` |
| `ga.fetchText(url, { headers, timeoutMs, method, body })` | `{ status, headers, text }`. El tiempo es **total**, no de silencio: 60 s por defecto y máximo. Un `POST` contestado con 301, 302 o 303 sigue como `GET` |
| `ga.readPage(url)` | El HTML de la página ya cargada en un navegador, para sitios que solo responden así |
| `ga.capturePageDownload(url, { script })` | Abre la página y devuelve el link de la descarga que dispara (45 s). `script` corre en la página cada segundo, para apretar sus botones |
| `ga.sha256(texto)` | El hash en hexadecimal (la ventana no tiene `crypto.subtle`) |
| `ga.emit(batch)` | Entrega un lote; se espera antes de seguir |
| `ga.log(level, text)` | Al registro de la app |

Los pedidos solo van a `manifest.hosts` y, si una lista de ajustes dice `grantsHosts`, a los hosts de las direcciones que
**el jugador** puso en ella (nunca a lo que diga el contenido bajado). Siempre `https`, sin direcciones locales ni de red
privada, y revisando cada redirección.

## Resultado de `update`

Formas en `plugin-script/result.schema.json`.

- Por cada lista, uno o más `batch` de hasta 5000 entradas; el último lleva `last: true`.
- `key` es `sha256(source + "\0" + title)`, la misma clave de hoy; si falta la calcula Game Access (para `removed`, el script la obtiene con `ga.sha256`). Las entradas con igual clave van juntas, con todos sus
  links en `links`, en el orden de preferencia del plugin.
- `revision` es un texto opaco por lista (por ejemplo, el hash de su contenido).
- `full: true`: reemplaza todo lo de esa lista. `full: false`: delta sobre la revisión recibida en `revisions`
  (`added` agrega o pisa, `removed` borra por clave). Un script que no guarda estado manda `full: true`, y eso es válido.
- Si la revisión no cambió, no manda lotes: la lista va como `unchanged` en el `summary`.
- `summary.lists` nombra **todas** las listas configuradas. `removed` es una que el jugador sacó.
- `summary.profiles` son los perfiles de ejecución, como datos, para que jugar no necesite correr el script. Se usa el primero que
  haya: `games["<appId>"]`, `sources["<fuente>"]`, `default`.

### Aplicar sin romper

Una entrada o un link que no cumple la forma (por ejemplo, `Unknown` donde va la dirección) **se descarta solo**, y se
anota cuántos fueron; no invalida el lote. Los topes salen de las listas reales del 2026-12-26: hasta 335 links en una
entrada y direcciones de 11.908 caracteres.

Game Access junta los lotes de una lista aparte y los pasa a la base **en una sola transacción** al llegar `last: true`,
y ahí guarda la revisión. Si la lista falla, vence el tiempo o se cierra la app antes, **queda lo anterior**: esa es la
copia guardada, y el plugin no necesita otra. Una lista defectuosa no frena a las demás.

## Resultado de `resolve`

Solo para links que no sirven tal cual (páginas de descarga). Un magnet no llama al script.

- `mode: "direct"`: Game Access descarga `url` con `headers`. Reemplaza al modo `proxy`: nada pasa por el plugin.
- `mode: "browser"`: se abre en el navegador del jugador.
- `headers`: solo `cookie`, `user-agent`, `referer` y `authorization`; si el servidor redirige a otro sitio, la sesión no viaja.
- Un plugin sin `resolve` deja todos los links de página al navegador.

## Qué cambia en la base (lo hace PS.2)

`download_sources` y `game_sources` siguen igual. Se agrega:

```sql
CREATE TABLE download_links (
  source_key TEXT NOT NULL REFERENCES download_sources(source_key) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  url        TEXT NOT NULL,
  size       TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (source_key, position)
);
```

`download_sources` suma la columna `list` y `uploaded_at`; la revisión pasa a guardarse por plugin y lista. Abrir un juego
es una consulta local.

## Qué pasa con lo de hoy

| Hoy (HTTP) | Acá |
|---|---|
| `/api/source-index` | lotes de `update` |
| `/api/sources`, `/api/bulk_check`, `/api/titles` | consulta a la base |
| `/api/prepare`, `/api/resolve`, `/api/download` | `resolve` + descarga de Game Access |
| `/api/execution-profile` | `summary.profiles` |
| `/api/ui` | `manifest.settings`; la búsqueda entre registros la hace la app |
| seeds | servicio de Game Access: pregunta a los trackers UDP, con 10 min de caché |
