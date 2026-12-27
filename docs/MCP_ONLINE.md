# MCP online de Game Access (Cloudflare, plan gratis)

Estado (2026-12-05): **relay publicado** en `https://gameaccess-mcp-relay.gameaccess.workers.dev` (Cloudflare, plan gratis; código en `apps/mcp-relay/`) con el flujo «Abrir Game Access → Permitir» (camino C) y el código escrito como respaldo. **La app ya tiene el cliente** (`src/mcp/online.ts`, WebSocket desde la ventana con la prueba en el subprotocolo; `mcp_server.rs`: identidad en DPAPI y el enlace `gameaccess://connect-ai`) y la sección en Configuración › Control por IA (`McpOnline.tsx`). **Falta probarlo de punta a punta** con la app instalada, una cuenta con PLUS y una IA web real. Límite conocido: como el WebSocket vive en la ventana, si Game Access está minimizado o descansando (`webview_rest.rs`) la IA puede tardar o no recibir respuesta; pasar el cliente a Rust lo resolvería. `API_URL` apunta a `gameaccess-api-dev.onrender.com`.

## Qué problema resuelve

El MCP local (`mcp_server.rs`, `127.0.0.1`) lo usan las IA que corren en la PC del jugador (Codex, Claude Code, Cursor), y ya no necesita copiar tokens
(Configuración › Control por IA › «Configurar»). Una IA **web** (Claude en el navegador, ChatGPT) no llega a `127.0.0.1`: necesita una dirección
https pública y un permiso como el diálogo de «Iniciar sesión con…» (OAuth), sin copiar nada largo.

## Arquitectura

```
IA web ──https/OAuth──▶ Cloudflare Worker (mcp.gameaccess.site) ──WebSocket (la abre la app, hacia afuera)──▶ Game Access en la PC
                          └ Durable Object «Hub» por instalación       └ las herramientas corren en la app (src/mcp), como en local
```

- **La app abre la conexión hacia afuera**: el jugador no abre puertos ni toca el router. Si la app está cerrada, la IA recibe «Game Access no está abierto».
- **El relay solo transporta mensajes**: no guarda biblioteca, nombres de juegos ni imágenes. Guarda hashes de tokens y los clientes de IA registrados.
- **Las herramientas son las mismas** que en local (mismo `tools/list` y `tools/call`), así que la guía, los errores y los diseños de colección valen igual.
- El MCP local es aparte: sigue en `127.0.0.1`, sin Origin y con Host de loopback. Desde 2026-12-08 no usa token: la primera vez que una IA local se conecta, Game Access le pregunta al jugador (mcp_server.rs).

## Cómo se conecta una IA web (la parte «como un diálogo de OAuth»)

1. En la app: Configuración › Control por IA › **Web** › «Conectar una IA». La app (ya conectada al relay) pide un **código de 8 letras** (vale 10 min, un solo uso) y lo muestra con la dirección del servidor.
2. En la IA web el jugador agrega el conector con esa dirección (`https://mcp.gameaccess.site/mcp`). La IA descubre el OAuth sola (`/.well-known/...`), se registra (`/register`) y abre `/authorize`.
3. La página de permiso dice «¿Conectar *Claude* a Game Access?» y pide el código. Escribirlo prueba que la persona está frente a esa PC. «Conectar» → la IA recibe su token (OAuth 2.1, código + PKCE S256, token de 1 h y renovación de 60 días).
4. «Desconectar todo» en la app corta a todas las IA web de una vez (`revoke`).

### Alternativa sin escribir el código: «Permitir / Rechazar» en la app (evaluada 2026-12-05)

El problema de fondo: la página web del relay tiene que saber **a qué instalación** pertenece quien entra. Tres caminos:

| Camino | Cómo | A favor | En contra |
|---|---|---|---|
| **A. Cuenta** | La página pide correo y contraseña (`/accounts/login` ya existe en `apps/api`) y el relay busca las instalaciones de esa cuenta. | Funciona desde cualquier dispositivo. | La cuenta es **opcional** (BASE no la tiene), se escribe la contraseña en una página web y el relay depende del servidor de cuentas. |
| **B. Código escrito** (lo ya escrito) | La app muestra 8 letras y se escriben en la página. | Sin cuenta, funciona desde cualquier dispositivo. | Un paso manual la primera vez por IA. |
| **C. Enlace a la app** (recomendado) | La página de permiso abre `gameaccess://connect-ai?request=<id>`; ese protocolo ya existe (`plugin_install.rs`: registrado por usuario, lo recibe la instancia única). La app muestra «*Claude* quiere conectarse: Permitir / Rechazar» y, al permitir, avisa al relay con su secreto (`POST /app/approve`); la página, que consulta cada segundo, sigue sola. | Sin cuenta, sin código, sin contraseñas: el navegador abrió la app **de esta misma PC**, lo que prueba que la persona está ahí. Es el «diálogo de OAuth» que pidió Seba. | Si la IA web se usa desde **otro dispositivo** (celular), el enlace no abre la app: ahí se usa B como respaldo. |

Recomendación: **C como camino normal y B como respaldo**, en la misma página («Abrir Game Access» y, debajo, «¿Otro dispositivo? Escribí el código»). La cuenta (A) queda fuera: no hace falta y obligaría a quien no la tiene.

Cómo queda C en el relay: `/authorize` crea una **solicitud pendiente** (id al azar, 5 min, guarda `client_id`, `redirect_uri` y el desafío PKCE) y muestra la página con el botón que abre el enlace; la app, al recibirlo, la ve con `GET /app/request/<id>` (autenticada con su secreto), el jugador decide y la app responde `POST /app/approve/<id>` con `allow` o `deny`; el relay convierte la solicitud en el código de autorización y la página redirige a la IA. Hace falta que la app tenga el WebSocket abierto o pueda hacer esas dos llamadas.

Seguridad de C: el id de la solicitud solo sirve para ver el nombre del cliente y aprobar **con el secreto de esa app**; quien lo adivine no gana nada, y el código de autorización sigue atado al PKCE. Mostrar siempre en el diálogo de la app el nombre del cliente y su dirección de retorno, para que no se apruebe una IA desconocida.

## Solo PLUS, y con cuenta (Seba, 2026-12-05)

El MCP online es una función de **PLUS** y **requiere la cuenta** de Game Access con la sesión iniciada. Hoy la cuenta es opcional (PLUS también se activa con una llave sin cuenta), así que para esta función la app pide «Iniciar sesión o crear cuenta» antes de ofrecer «Web» en Configuración › Control por IA; al iniciar sesión las llaves de la PC se vinculan a la cuenta (`attach_installation_keys`, ya existe).

- **El relay lo verifica él mismo**, nunca confía en la app: al conectar el WebSocket, la app manda la sesión de la cuenta (`X-Account-Session`) y el relay llama a `GET /accounts/me` del servidor de cuentas y exige `plus_active: true` o `trial_active: true` (`src/plus.ts`). **La prueba gratis también habilita la web** (Seba, 2026-12-26): la prueba es por instalación, así que cuenta la de la PC donde se inició sesión. Sin eso, el WebSocket se rechaza (402).
- **Se vuelve a comprobar**: la app repite la prueba (`{type:"plan", account}`) cada 30 min; sin ella, el permiso de PLUS dura 1 h. Si PLUS vence o se cierra la sesión, las llamadas de la IA reciben «el MCP online es parte de PLUS» y la app avisa.
- **Aviso al jugador sin PLUS**: la pestaña «Web» muestra la nota de PLUS (como las demás funciones), no un error.
- **Con la cuenta se puede mejorar el respaldo (camino A)**: en lugar del código escrito, «¿Otro dispositivo? Inicia sesión con tu cuenta» y el relay le pregunta a la API qué instalaciones de esa cuenta están en línea. Falta un endpoint nuevo en `apps/api` que **solo verifique** correo y contraseña (el `/accounts/login` actual vincula llaves a la instalación que lo llama, y el relay no es una instalación) y que limite intentos.
- **El MCP local** (`127.0.0.1`) hoy **no** exige PLUS. Decidir si la función de IA completa (local y online) pasa a PLUS; la protección en la app se hace como las demás (`getActivationTier`), y la del relay ya no se puede saltar.

## Qué puede hacer la IA (local y online, mismas herramientas)

Smart Search, sugerencias, leer perfil y biblioteca, buscar juegos y descargarlos si tienen fuente, crear y editar colecciones, y además (2026-12-05):

- **`diagnose`** (solo lectura): qué corre y qué falló (Actividad), descargas con su error, juegos de la biblioteca con problema y la cola del log (APP, DOWNLOAD, EXECUTION) sin rutas, enlaces ni claves. Con él la IA explica por qué algo no anda y ofrece `download_control` o `uninstall_game`.
- **`parental_get`** (solo lectura) y **`parental_set`**: el filtro de contenido y el modo niño (límites por día, minutos por juego, juegos permitidos, `apply`). **Cada cambio abre el diálogo de la llave del padre en la app** y espera: la IA nunca ve ni envía una contraseña, y sin llave de padre configurada no puede cambiar nada. Se niega si hay cambios del niño sin aplicar o una contraseña vieja del filtro. El modo niño es PLUS y Windows pide su propio permiso al aplicar.

## Por qué Cloudflare y el plan gratis

- Workers gratis: 100 000 pedidos por día. Durable Objects gratis (solo con almacenamiento SQLite) y WebSocket con hibernación, que no cobra mientras la app está conectada sin tráfico.
- Se pasa al plan pago (unos 5 USD por mes) sin cambiar el diseño si hay más usuarios. Si un día no alcanza, el Worker es chico y se puede mover.
- Un Hub por instalación y un único `AuthStore`. Si `AuthStore` llega a ser un cuello de botella, se parte por prefijo del token.

## Límites y decisiones de seguridad

- Solo código de autorización con **PKCE S256**, sin secretos de cliente; `redirect_uri` registrada y exacta (https, o `localhost`).
- Los códigos de autorización duran 2 min y un uso; los de conexión, 10 min y un uso. Tokens y secretos de app, solo como SHA-256.
- La app se identifica con un **secreto propio** (lo genera y guarda en DPAPI, igual que el token local); la primera conexión lo registra y las siguientes deben mostrar el mismo.
- La página de permiso no se puede incrustar (`frame-ancestors 'none'`) y su CSP bloquea todo salvo el formulario propio.
- Falta: límite de intentos al escribir el código (Cloudflare Rate Limiting o contador en `AuthStore`) y límite de tamaño del cuerpo.
- Una IA web puede **desinstalar juegos o borrar archivos** si esas herramientas están activas: la lista de herramientas permitidas por la web debe elegirse en la app (hoy el MCP local las agrupa por permisos; reutilizar eso).

## Lo que falta

1. **Cliente en la app (Rust)**: abrir el WebSocket a `/app/connect` (cabeceras `X-Install` y `Authorization: Bearer <secreto>`), reenviar cada `{key, message}` al mismo manejador que el MCP local y contestar `{reply_to: key, message}`; reconectar con espera creciente; mensajes `pair` y `revoke`. Va en `mcp_server.rs` o un archivo nuevo, con la pantalla de Configuración › Control por IA › Web (usar los tres niveles de estilo).
2. **Del lado de Seba**: cuenta de Cloudflare, el dominio `gameaccess.site` en Cloudflare (o un subdominio delegado) y su OK para publicar. Con eso: `npm install`, `npx wrangler login`, `npx wrangler deploy` en `apps/mcp-relay`.
3. Probar con un cliente MCP real (Claude web con conector personalizado) y con `npx @modelcontextprotocol/inspector`.
4. Texto de la página de permiso en español e inglés y su aspecto final (hoy es un borrador sin el estilo de la app).
