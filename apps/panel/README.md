# Panel de Game Access

App web instalable (PWA) para el celular, en Cloudflare (plan gratis). Muestra el servidor, conectados, bajando,
problemas, visitas de la web y Patreon, y avisa al teléfono: miembro nuevo en Patreon, servidor caído o de vuelta,
tráfico sobre 80 %, CPU al límite y problemas graves. Está fuera de Render para poder avisar que Render se cayó.

```
Web (assets/stats.js) ──/hook/web──▶ Panel ◀──/hook/patreon── Patreon
                                       │ cada minuto
                                       └──▶ Render: /health y /panel/data
```

## Publicado

El Worker y su base D1 están publicados en https://gameaccess-panel.gameaccess.workers.dev (2026-12-27). Los secretos se
cargan de una vez, desde `apps/panel`: `node scripts/secretos.mjs`. Para volver a publicar: `npx wrangler deploy`.

## Secretos (una vez)

Desde `apps/panel`, `node scripts/secretos.mjs` pide la contraseña del panel y, opcionales, el secreto del webhook y el
token de creador de Patreon; genera el resto, los carga en Cloudflare y muestra los dos valores que van en otro lado
(`GAMEACCESS_PANEL_TOKEN` en Render y `TOKEN` en el script de correo).

El token de Patreon es opcional: con él, "Pagos actuales" es la cuenta de Patreon, una vez por hora; sin él, solo lo que
fueron contando los webhooks desde que se conectaron. El token vence: hay que renovarlo.

Después: desplegar el servidor, publicar la web y, en Patreon, crear un webhook a
`https://gameaccess-panel.gameaccess.workers.dev/hook/patreon` con los eventos `members:*` y `members:pledge:*`.
Si Patreon no deja tener dos webhooks (este y el de pagos del servidor), dejar solo este, poner en
`PATREON_FORWARD_URL` la dirección `…/payments/patreon/webhook` del servidor y usar el mismo secreto en los dos lados.

## Correos y comentarios de Patreon

Patreon no tiene webhook ni API de comentarios: se conocen por los correos que manda. `scripts/correo.gs` se pega en
script.google.com con la cuenta de la casilla de Game Access (las instrucciones están al principio del archivo) y le
pasa al panel el remitente y el asunto de cada correo nuevo. Los avisos de comentarios de Patreon tienen que llegar a
esa casilla (o reenviarse a ella).

## Asistentes (Claude, ChatGPT, Muse…)

Solo lectura: estado, historial, avisos y correos (remitente y asunto). El panel tiene que estar publicado.

- **Conector MCP:** agregar `https://gameaccess-panel.gameaccess.workers.dev/mcp` en el asistente. Con OAuth abre una
  página del panel: entrar y tocar **Conectar**.
- **Sin MCP o sin OAuth:** en el panel, **Crear clave para un asistente**, y darle la clave junto con
  `…/openapi.json` (API web, `Authorization: Bearer <clave>`).

En el panel se ve quién está conectado y se le corta el acceso.

## En el celular

Abrir la dirección, entrar con la contraseña (queda un año), tocar **Entrar con huella en este dispositivo** (desde
ahí se puede entrar con la huella o con Windows Hello; una vez por dispositivo), agregar a la pantalla de inicio, abrir desde ahí y tocar
**Activar avisos**. En iPhone los avisos solo existen con la app agregada a la pantalla de inicio (iOS 16.4 o más).

## Probar en local

`npm run dev` con un `.dev.vars` (no se sube) que tenga los secretos y `SERVER_URL` de un servidor local.
`curl "http://127.0.0.1:8787/__scheduled"` corre una pasada del vigía.
