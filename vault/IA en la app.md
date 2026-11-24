---
tipo: diseño
actualizado: 2026-11-21
---
# IA en la app (modelo gratis por OpenRouter)

Pedido de Seba (2026-11-04): usar la clave de Ollama, que ya toma el asistente «Conectar IA», para hablar con **Gemma** (el modelo abierto de Google; no Gemini). Usos:
- Mejores sugerencias de búsqueda y filtros con el botón mágico.
- Diagnosticar y arreglar juegos con las herramientas de la app, explicando el problema al jugador y a nosotros.
- Recomendaciones y un administrador de biblioteca guiado por IA.

## El proveedor: OpenRouter (Seba, 2026-11-21)

**Qué pasó.** La integración se hizo con Ollama en la nube y el modelo elegido (`gemma4:31b-cloud`) resultó pago: por
ese camino no hay ningún modelo de nube gratis. OpenRouter sí publica modelos gratis, así que la IA de Game Access pasa
por ahí.

**Qué se hizo con lo que ya existía.** Se reemplazó Ollama del todo. **No había IA local**: el único camino que existía
en el código era la nube de Ollama (`ollama.com/api/chat` con la clave del jugador), nunca un Ollama instalado en la PC
(`localhost:11434`). Así que el cambio no le saca nada a nadie que tenga Ollama instalado: esa opción no existía.
Si Seba la quiere, es una tarea nueva (ver [[Mensajes]] M013), no algo que se haya perdido acá.

**Cómo es OpenRouter.**
- **Clave del jugador.** Se hace en `openrouter.ai/keys` y empieza con `sk-or-v1-`. Va en `Authorization: Bearer …`.
  Se guarda igual que antes: un archivo que protege Windows (DPAPI), ahora `…\GameAccess\ai\openrouter-key.dpapi`.
  La interfaz sigue sin verla nunca: solo sabe si hay una, sus últimos cuatro caracteres y qué modelo usa.
- **La API es la de OpenAI.** `POST https://openrouter.ai/api/v1/chat/completions`, con `messages` y la respuesta en
  `choices[0].message.content`. Por eso se reusó casi todo: cambió la URL, el nombre de los campos de la respuesta y la
  forma de pedir JSON.
- **Modelos gratis.** Son los que terminan en `:free`. Hoy (21-11-2026) hay doce, de los cuales nueve contestan en JSON.
  Cambian seguido: entran y salen del catálogo. Por eso la app **no clava uno solo**: Configuración › IA muestra la
  lista que OpenRouter publica en ese momento (`ai_models`, el catálogo es público y no necesita clave) y el jugador
  elige. El que viene puesto es `baidu/ernie-5.5-flash-preview:free` (Seba, 2026-11-21; antes era Gemma).
- **Límite de uso.** 20 pedidos por minuto y 50 por día con una cuenta nueva; con 10 dólares de crédito comprados
  alguna vez (una sola vez, no es una suscripción) el tope diario sube a 1000. Cuando se termina, OpenRouter contesta
  429 y la app lo trata igual que antes: la clave queda guardada y Game Access sigue andando sin IA.
- **JSON con esquema.** OpenRouter toma `response_format`. Los modelos marcados con `structured_outputs` aceptan el
  esquema mismo (`json_schema` con `strict`) y no pueden contestar otra cosa; los demás solo aceptan «contestá JSON»
  (`json_object`) y reciben el esquema escrito en el pedido. La app usa lo que acepte el modelo elegido, y la
  validación contra lo que existe de verdad (`aiSuggestions.ts`) no cambió: sigue siendo la que manda.
- **Qué se manda.** Lo mismo que antes y nada más: el perfil, los nombres de los juegos y el pedido. Ni la clave, ni
  rutas con el nombre del usuario, ni datos de la cuenta. El único encabezado que se agrega es `X-Title: Game Access`.

**Lo que no cambió.** El asistente «Conectar IA» de tres pasos, la ventana chica de los pasos, el perfil de gustos, las
sugerencias, la búsqueda con IA, la explicación en la ficha y el conector MCP de Configuración › General › Control por
IA (ese no toca nada de esto).

### Medido contra OpenRouter de verdad (2026-11-21, con una clave de Seba)

Diez pedidos reales (nueve a Gemma, uno a Nemotron) con los mismos prompts y el mismo esquema que manda `aiSuggestions.ts` (el perfil de prueba:
le gustan Hollow Knight, Hades y Portal 2; no le gusta Call of Duty; tiene Stardew Valley, The Witcher 3, Noita y
DOOM Eternal).

| | `google/gemma-4-31b-it:free` | `nvidia/nemotron-3.5-super-vl:free` |
|---|---|---|
| Esquema JSON estricto | no (`json_object`) | **sí** (`json_schema`) |
| Tarda | **~20 s** | ~52 s |
| Juegos que propone | 10 | **20** |
| Trae el app id de Steam | **sí, en los 10** | no, en ninguno |
| JSON válido | 7 de 9 | 1 de 1 |
| El «por qué» en castellano | bien, nombra los juegos del jugador | bien, nombra los juegos del jugador |

**Lo que se decidió con esto (Seba, 2026-11-21): se queda Gemma**, y se agrega el reintento.
- Gemma tarda menos de la mitad y **trae el app id de Steam**, que es con lo que `resolveSuggestions` encuentra el
  juego exacto en el catálogo; sin app id hay que buscar por nombre, que es más flojo. Nemotron no trajo ninguno.
- Su única falla era el JSON que no parsea de vez en cuando. **Se arregló con el reintento**, que [[IA en la app]]
  pedía desde el principio y nunca se había implementado: si el modelo no tiene esquema estricto y la respuesta no
  es JSON, se pregunta **una vez más** (`worth_retrying` en `ai_connection.rs`). Con 7 de 9 sueltas, dos tiros dejan
  la falla cerca de 1 en 20. A un modelo con esquema estricto no se le pregunta dos veces: no puede contestar otra
  cosa y no tiene sentido gastar el límite diario.
- Nemotron sigue en la lista del selector: si algún día hace falta esquema estricto, está a un clic.

**Un detalle del botón Probar:** con `max_tokens: 4` la respuesta vuelve con `content` vacío. No molesta, porque
`ai_test` mira el estado HTTP y no el texto, pero conviene saberlo antes de «arreglar» algo que no está roto.

### El catalogo gratis de OpenRouter al 2026-11-21 (y por que no hay Qwen, DeepSeek, GPT-OSS ni GLM)

Seba pregunto por esas cuatro familias. **Ninguna tiene edicion `:free` hoy.** De los 476 modelos que publica
OpenRouter, **solo 11 son gratis**:

| Esquema estricto | Modelo | Contexto |
|---|---|---|
| **si** | `baidu/ernie-5.5-flash-preview:free` ← **el que usa la app** | 1.024.000 |
| **si** | `inclusionai/ling-3.2-flash:free` | 1.048.576 |
| **si** | `liquid/lfm-3-1.7b:free` | 262.144 |
| **si** | `nvidia/nemotron-3.5-super-vl:free` | 1.000.000 |
| **si** | `particle-ai/particle-1:free` | 1.048.576 |
| solo `json_object` | `google/gemma-4-31b-it:free` | 262.144 |
| solo `json_object` | `google/gemma-4-26b-a4b-it:free` | 262.144 |
| solo `json_object` | `recursive/flint-v1.0:free` | 262.144 |
| no | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | 256.000 |
| no | `nvidia/nemotron-3-ultra-550b-a55b:free` | 1.000.000 |
| no | `nvidia/nemotron-3.5-lightning:free` | 1.000.000 |

Qwen, DeepSeek, GPT-OSS y GLM **si estan, pero de pago**: 101 variantes entre las cuatro. Lo que importa es
**cuanto**, porque es muchisimo menos de lo que suena. Las mas baratas con esquema estricto:

| Modelo | Entrada | Salida |
|---|---|---|
| `z-ai/glm-5.3-flash` | $0,040 / millon | $0,078 / millon |
| `openai/gpt-oss-20b` | $0,017 / millon | $0,085 / millon |
| `deepseek/deepseek-v4.1-flash` | $0,050 / millon | $0,199 / millon |
| `qwen/qwen3.5-flash-02-23` | $0,065 / millon | $0,260 / millon |

Un pedido de sugerencias de la app son unos 1000 tokens de entrada y 500 de salida (medido). Con GLM 5.3 Flash eso
sale **unos 8 centesimos de centavo de dolar**: **un dolar da para unos 12.500 pedidos**, y no hay limite de 50 por
dia. Pero **no es gratis**, y `clean_model` en `ai_connection.rs` acepta a proposito **solo** modelos `:free`, para
que un nombre mal escrito no le empiece a cobrar al jugador.

**Decision pendiente de Seba:** seguir solo con gratis (y aguantar el limite de 50 pedidos por dia y que Gemma no
tenga esquema estricto), o permitir tambien modelos de pago muy baratos como GLM 5.3 Flash. Lo segundo es cambiar
`clean_model` y, sobre todo, decidir **quien paga**: si cada jugador pone su propia clave con credito, o si la paga
Game Access con una clave propia (que es otra cosa, porque entonces la clave no puede viajar en la app).

**Lo que falta medir:** de los gratis, **solo se probaron Gemma 4 31B y Nemotron 3.5 Super VL**. Los otros cuatro con
esquema estricto (ERNIE 5.5 Flash, Ling 3.2 Flash, Particle-1, LFM3-1.7B) no se probaron todavia: si alguno trae el
app id de Steam **y** tiene esquema estricto, le gana a Gemma en los dos frentes.

### Medidos los otros gratis, y por que nunca llegaba el app id (2026-11-21, segunda medicion)

Seba pidio medir los cuatro gratis con esquema estricto que faltaban. Salio una causa, no solo una tabla.

**La causa.** `PICKS_SCHEMA` tenia `required: ["name", "why"]`: `steam_app_id` y `year` quedaban afuera. En el modo
estricto de OpenAI —y por lo tanto de OpenRouter— **un campo que no esta en `required` no es opcional: el modelo lo
descarta**. Por eso **ningun** modelo con esquema estricto trajo nunca un app id, y parecia un defecto de los modelos
cuando era del esquema nuestro. Con el esquema cerrado (todos los campos en `required` y `additionalProperties:
false`, que es lo que el modo estricto pide) **ERNIE paso de 0 a 20 app ids de 20 juegos**.

**Lo medido, con el esquema cerrado y el pedido real de la app:**

| | `baidu/ernie-5.5-flash-preview:free` | `google/gemma-4-31b-it:free` |
|---|---|---|
| Esquema estricto | **si** | no (`json_object`) |
| Tarda | 3,1 - 3,4 s | 3,3 - 3,4 s |
| Juegos | **20** | 10 |
| Con app id | **20 de 20** | 10 de 10 |
| **App ids correctos** | **10/11 y 11/11** | **4/9 y 4/9** |
| JSON valido | 3 de 3 | 2 de 2 |
| El «por que» en rioplatense | bien, nombra los juegos del jugador | bien |

Los otros tres gratis con esquema estricto: `particle-ai/particle-1:free` y `liquid/lfm-3-1.7b:free` contestaron bien
con el esquema **abierto** pero **no parsearon** con el cerrado; `inclusionai/ling-3.2-flash:free` dio 429 del
proveedor en los cinco intentos y no se pudo medir.

**Correccion de lo que se escribio mas arriba.** La medicion de la manana dejo «se queda Gemma porque trae el app id
de Steam en los 10». Era cierto que los traia, pero **no se habia verificado si eran los correctos, y en su mayoria
no lo son**: aciertan 4 de 9, con ids errados por un digito (1057690 en vez de 1057090 para Ori, 504200 en vez de
504230 para Celeste). Como `resolveSuggestions` solo confia en el id cuando el juego del catalogo con ese id tiene el
mismo nombre, un id errado no hace dano, pero tampoco sirve de nada: se termina buscando por nombre igual. **La
ventaja por la que se eligio Gemma era, en la practica, casi inexistente.** Tambien quedo desmentido que Gemma
tardara ~20 s: hoy tarda 3,4 s, igual que el resto (la medicion de la manana debe haber pegado un momento cargado).

**Recomendacion (pendiente de Seba):** poner **ERNIE 5.5 Flash** por defecto. Misma velocidad, el doble de juegos,
app ids que sirven, y esquema estricto, con lo que el reintento pasa a ser un seguro que casi no se usa. El riesgo es
que es un modelo **preview**: los preview se retiran sin aviso, y por eso el selector de Configuracion › IA (que lee
el catalogo en vivo) es justamente lo que cubre ese riesgo.

**Lo que se cambio ya, sin esperar esa decision** (porque es un arreglo, no una eleccion): los **cuatro** esquemas que
la app manda (`PICKS_SCHEMA`, `ASK_SCHEMA`, `FRESH_SCHEMA`, `EXPLAIN_SCHEMA`) estan cerrados, y el reintento de
`ai_chat_json` ahora vale **tambien** para los modelos con esquema estricto, porque se vio que Particle-1 y LFM3
pueden no parsear teniendolo. Solo se reintenta la respuesta mal formada, asi que un modelo que anda nunca gasta dos
pedidos del limite diario.

### El modelo que quedo: ERNIE 5.5 Flash (Seba, 2026-11-21)

Seba eligio **`baidu/ernie-5.5-flash-preview:free`** por defecto, sobre la medicion de arriba. `DEFAULT_MODEL` en
`ai_connection.rs` y `AI_DEFAULT_MODEL` en `aiConnection.ts`.

Al cambiarlo aparecio un detalle que hubiera pasado inadvertido: la bandera de «si el modelo acepta el esquema» se
guardaba **solo** cuando el jugador elegia un modelo, y arrancaba en `false`. Con ERNIE por defecto eso le hubiera
pedido `json_object` a un modelo que **si** acepta el esquema, y seguiriamos sin los app ids. Ahora hay
`DEFAULT_SCHEMA` al lado de `DEFAULT_MODEL` y una funcion `model_of` que devuelve las dos cosas juntas: la eleccion
del jugador con su propia bandera, o el de fabrica con la suya. Con test.

**El riesgo asumido:** ERNIE 5.5 Flash es un modelo **preview**, y los preview se retiran sin aviso. Si se retira, el
jugador queda con un modelo que no existe y la IA deja de contestar. Lo que lo cubre es el selector de Configuracion
› IA, que lee el catalogo en vivo: alcanza con elegir otro. **Lo que no esta hecho** es que la app se de cuenta sola
y ofrezca cambiar: hoy `failed:404` (o lo que devuelva OpenRouter) se muestra como un error cualquiera. Vale anotarlo
como tarea si ERNIE empieza a fallar.

### Conectar sin copiar nada: OAuth PKCE (Seba, 2026-11-21)

El jugador toca **Conectar** y listo: se le abre el navegador en OpenRouter, inicia sesion (o se crea la cuenta ahi
mismo), toca autorizar, y **la clave llega sola**. No copia ni pega nada. Reemplaza los cuatro pasos de la ventanita.

**Como funciona** (todo en `ai_connection.rs`, comando `ai_oauth_connect`):
1. La app abre un puerto cualquiera en `127.0.0.1` y arma un `code_verifier` nuevo (48 bytes al azar, base64url).
2. Manda al navegador a `https://openrouter.ai/auth` con `callback_url=http://localhost:<puerto>/callback`,
   `code_challenge` (el SHA-256 del verificador, base64url), `code_challenge_method=S256` —el unico que OpenRouter
   acepta—, `key_label=Game Access`, `limit=1` y un `state` al azar.
3. Espera en ese puerto hasta cinco minutos. Cuando el navegador vuelve con `?code=...&state=...`, **compara el
   `state`** (si no es el nuestro, no se toma) y le muestra al jugador una pagina que dice que puede volver.
4. Canjea el codigo: `POST https://openrouter.ai/api/v1/auth/keys` con `code`, `code_verifier` y
   `code_challenge_method`. Vuelve `{ key }`, y esa clave se guarda con DPAPI como cualquier otra.

**Por que se puede hacer en una app de escritorio:** OpenRouter acepta `localhost` en **cualquier puerto**, no hay
que registrar la app, y **no hay secreto de cliente**: PKCE es toda la prueba. Nada de esto depende de un servidor
nuestro.

**Decisiones que se tomaron:**
- **`limit=1`** (un dolar). La app solo usa modelos `:free`, asi que nunca gasta un centavo; el tope esta para que
  una clave que se filtre no pueda vaciarle la cuenta al jugador. OpenRouter lo quiere positivo, por eso no es cero.
- **Sin caducidad.** Se podria pedir (`expiration`), pero una clave que se muere sola dejaria la IA muda sin
  explicacion. Pesa mas que siga andando.
- **El camino a mano sigue existiendo**, detras de «Pegar la clave a mano»: la pagina de claves mas la ventanita de
  pasos de siempre. Es la salida cuando el navegador no abre o OpenRouter no completa.

**Comprobado de verdad (2026-11-21), no solo leido en la documentacion:**
- Entrando a la URL de autorizacion **sin sesion**, OpenRouter manda a **Sign Up** con `redirect_url` de vuelta al
  flujo: o sea que **el que no tiene cuenta se la puede crear ahi mismo**, sin salir del camino.
- El canje con un codigo inventado contesta **400 `{"error":{"message":"Invalid code"}}`**, no el 403 que nombra la
  documentacion. Por eso `exchange` trata **400 y 403** igual: la autorizacion no se completo.
- El asistente se recorrio entero en la vista previa (`?uiDemo=1`): paso 2 dice «Autoriza a Game Access», espera, y
  al volver la clave pasa al paso 3 con el modelo ERNIE.
- **Lo que falta:** la vuelta completa contra OpenRouter de verdad, que necesita que Seba autorice una vez en la app
  compilada. Lo de aca se probo por partes (la pagina de autorizacion, el canje, el vector del RFC 7636 para el
  desafio, y el servidor local con tests).

**Lo que esto cierra:** las cuatro capturas de la ventana de pasos ([[Mensajes]] M013 punto 3) dejan de hacer falta
para el camino normal. Solo las necesitaria el camino a mano, que ahora es la excepcion.

## Lo que ya existe
- **Conectar IA** (`AiConnectWizard.tsx`, `ai_connection.rs`): la clave se guarda con DPAPI en `%LOCALAPPDATA%\GameAccess\ai\openrouter-key.dpapi`. La prueba usa `openrouter.ai/api/v1/chat/completions` con el modelo gratis elegido.
- **El botón mágico del filtro** (`CatalogFilterToolbar.tsx`, `ga-personal-order`): hoy ordena el catálogo con el perfil de gustos (`tasteProfile.ts`), sin IA.
- **El MCP de pruebas** (`tools/gameaccess-mcp`): abre una instancia de prueba y llama a los comandos de la app (`ga_call`, `ga_module`, `ga_catalog_search`, `ga_events`, `ga_files`…). Es para desarrollo, no para los jugadores.

## Cómo se habla con Gemma
- Un solo comando nativo, `ai_chat`, en Rust. Lee la clave guardada, llama a `https://ollama.com/api/chat` y le pasa a Ollama `format` con un **esquema JSON**: el modelo tiene que responder exactamente ese JSON.
- La app **valida** cada respuesta contra el esquema y contra los valores permitidos: géneros, etiquetas y nombres de herramientas que existen de verdad. Si la respuesta no sirve, se reintenta una vez; si falla otra vez, la app sigue sin IA.
- Nunca se mandan claves, rutas con el nombre del usuario ni datos de la cuenta. Las rutas van como `%USERPROFILE%\…`.

## 1. Búsqueda y filtros con IA (botón mágico)
- Con IA conectada, el botón mágico también acepta lo que escribe el jugador («algo cooperativo para jugar con mi hijo, que no sea violento»).
- Gemma recibe la frase, los filtros disponibles (géneros, etiquetas, modos, edad, precio) y el perfil de gustos. Responde `{ "query": "...", "filters": {...}, "sort": "...", "why": "..." }`.
- La app aplica los filtros con `catalogParamsFromFilters`, que es el mismo camino que la pantalla, y muestra el «por qué» en una línea.
- Sin IA, el botón sigue haciendo el orden personal de hoy.

## 2. Diagnóstico con herramientas (el «MCP» para Gemma)
- **Un solo catálogo de herramientas** (`ai-tools.json`) con nombre, descripción, argumentos (esquema JSON) y riesgo: `read` (solo mira) o `fix` (cambia algo). Lo usan los dos lados:
  - el agente de la app, con Gemma, para los jugadores;
  - el MCP de pruebas, que expone las mismas herramientas para que Claude las use y las pruebe en desarrollo.
- **Herramientas iniciales**:
  - `read`: log del juego, estado de Steam, librerías que faltan, driver de video, espacio en disco, antivirus, verificar los archivos del juego, último error al abrir.
  - `fix`: instalar las librerías que faltan, verificar con Steam, reparar el comando de inicio, sumar la exclusión del antivirus, volver a abrir el juego.
- **El protocolo** es un bucle de pocos pasos (máximo 8). En cada paso Gemma responde uno de dos JSON:
  - `{ "action": "call", "tool": "...", "args": {...}, "reason": "..." }`
  - `{ "action": "answer", "player_message": "...", "dev_report": {...}, "fixed": true|false }`
- **Ejecución**: las herramientas `read` corren solas. Las `fix` le piden permiso al jugador con lo que van a hacer, en sus palabras. Una herramienta que no está en el catálogo se rechaza.
- **El resultado**: el jugador ve qué pasaba y qué se hizo. El `dev_report` (juego, pasos, herramientas, resultado, sin datos personales) queda en el log y, si el jugador quiere, nos llega como reporte.

## Primera entrega acordada (Seba, 2026-11-04): sugerencias con IA
Lo primero que se termina y se publica. El resto puede esperar.
- **Datos que recibe Gemma**:
  - Los «me gusta / no me gusta» (`gameaccess:preferences`) con los nombres de esos juegos. Hay que guardar el nombre junto con los rasgos en `rememberTasteGame`.
  - Los juegos jugados (`recentGames.ts`, `gameaccess:last-played`).
  - Los rasgos del perfil (`tasteProfile.ts`).
  - Una **lista corta de candidatos**, no el catálogo entero (60.000 juegos no entran en un pedido): los de `tasteQuery` / `tasteScore`, o los primeros 40 resultados de la búsqueda. Cada uno va compacto: id, nombre, 3 géneros, 5 etiquetas, año y reseña.
- **Respuesta**: `{ "picks": [{ "id": n, "score": 0-100, "why": "..." }] }`, en el idioma de la app. Solo puede elegir ids de la lista de candidatos. El «por qué» nombra juegos que le gustaron o que jugó («te va a gustar porque te gustaron X e Y y se parece a Z»).
- **Nativo**: `ai_chat_json(system, user, schema)` en `ai_connection.rs`, con el mismo cliente que `ai_test`, `format` = el esquema y 60 s de espera. Devuelve el JSON del mensaje y los mismos errores (`no_key`, `rejected`, `limit`, `offline`).
- **Módulo** `aiPicks.ts`:
  - arma los candidatos y valida la respuesta;
  - guarda en caché por 24 h, con una clave hecha del perfil, los candidatos y la búsqueda;
  - guarda el «por qué» de cada juego (`gameaccess:ai-why`), para mostrarlo en la ficha.
- **Interfaz**:
  1. **Sugerencias**: una lista «Elegidos por la IA para vos» con portada y «por qué».
  2. **Búsqueda**: con el botón mágico prendido y la IA conectada, los primeros 40 resultados se reordenan con lo que dice Gemma, con un aviso «Ordenado por la IA».
  3. **Ficha** (`LibraryDetailPanel.tsx`, `DesktopFeature`, en la columna `ga-detail-gallery` junto a `CooptimusDetails`): el panel «Recomendación de la IA» muestra el «por qué» guardado, o el botón «¿Me va a gustar?», que pregunta solo por ese juego.
- **Sin IA**: todo queda como hoy.

### Cómo quedó (Seba, 2026-11-04, cambios durante la entrega)
- **Buscar con tus palabras**: con la IA conectada, el botón mágico del filtro pasa a ser «buscar con IA».
  - El jugador escribe lo que quiere («algo como Portal, cooperativo e indie») y aprieta Enter.
  - Gemma recibe el pedido, los me gusta / no me gusta (por nombre), la biblioteca y lo jugado.
  - Responde con juegos (nombre + **app id de Steam**) que el jugador no tiene. Arriba de la grilla, «La IA te responde».
  - Se prende desde 5 elecciones (pulgares y biblioteca), sin esperar el perfil de gustos.
- **El app id**: Gemma no navega por internet (Ollama en la nube solo corre el modelo), así que el id sale de su memoria y a veces está mal. Se usa solo si el juego del catálogo con ese id tiene el mismo nombre; si no, se busca por nombre. Lo que no está en el catálogo se descarta.
- **Inicio**: la tarjeta «Elegidos por la IA para vos».
  - Explica los pulgares y la biblioteca, y muestra el avance hasta 5 elecciones.
  - Muestra unos 20 juegos con su porqué (cache de 24 h).
  - Una vez por día, Gemma mira los lanzamientos de 30 días y puede marcar hasta 3 como «Nuevo».
- **Ficha**: en los juegos que sugirió Gemma, un panel de vidrio «Recomendación de la IA» con el porqué corto y, al abrir la ficha, su explicación larga (se pide una vez y queda guardada).
- Código: `aiSuggestions.ts` (con pruebas), `AiPicks.tsx`, `ai-picks.css`, `ai_chat_json` en `ai_connection.rs`.

## 3. Recomendaciones y biblioteca con IA
- **Recomendaciones**: Gemma recibe el perfil de gustos y una lista corta de candidatos del catálogo, y devuelve un orden con una línea de «por qué» para cada uno. Solo puede elegir entre los candidatos.
- **Biblioteca**: con las mismas herramientas, sugiere qué juegos ocupan lugar sin usarse, qué congelar o mover y qué falló. Nada se hace sin el permiso del jugador.

## Etapas
1. `ai_chat` con esquema y validación, y su prueba en la app compilada.
2. Botón mágico con IA.
3. `ai-tools.json`, el agente de diagnóstico y las mismas herramientas en el MCP.
4. Recomendaciones y biblioteca.

## Una IA que mire las imágenes (Seba, 2026-11-22)

La idea: que la IA vea las carátulas y decida cuál se ve mejor en el espacio disponible, para armar fichas que
parezcan hechas a mano. Lo averiguado antes de opinar:

- **Clef-flash existe y es lo que decía el texto**: modelo de decisión de Cloudflare, 9B, multimodal, entrenado a
  partir de Qwen3.5-9B, a 0,038 USD por millón de tokens de entrada. Devuelve probabilidades sobre opciones tipadas
  de un esquema, que es justo la forma de «¿cuál de estas tres se ve mejor acá?».
- **Pero hoy no está en el catálogo de OpenRouter**: consultado en vivo contra su API, no aparece ningún modelo
  `clef`. Usarlo sería otro proveedor, otra clave y dinero por uso.
- **No hace falta**: OpenRouter sí tiene modelos **gratuitos que aceptan imágenes** —`google/gemma-4-31b-it:free`,
  `nvidia/nemotron-3.5-super-vl:free`, `inclusionai/ling-3.2-flash:free`—, y la app ya tiene esa conexión hecha, con
  su candado de que solo se usan modelos `:free`.

### El reparto que propongo

1. **Los píxeles, acá y al instante.** El contraste donde va el texto, el color dominante y el de los bordes, la
   proporción, dónde está la parte cargada de la imagen. Eso se mide local, sin modelo, sin red y siempre con el
   mismo resultado. Ya hay dos hechos así en [[Colmena]] (`edgeColours.ts`, `covers.ts`). **El acomodo lo manda
   esto.**
2. **El modelo, una sola vez por imagen y guardado.** Lo que los píxeles no contestan: si el arte trae el título
   quemado, de qué lado está el personaje, si el arte es malo. Eso es una etiqueta, no una consulta en vivo.
3. **Ordenar juegos por si le van a gustar** (lo otro que proponía el texto) es otra función y ya tiene lugar:
   Explorar › Sugerencias y Perfil de gustos.

**En el momento de dibujar, no.** El acomodo tiene que ser instantáneo, igual en cada corrida y funcionar sin red;
un modelo que contesta distinto dos veces hace temblar la interfaz.

### Dónde corre eso: ni local ni por usuario

La respuesta a «¿local?»: se puede, pero **la pregunta está mal puesta**. Esas etiquetas son **por imagen, no por
usuario**: el arte de Elden Ring se ve igual para todos. Hacer que cada PC baje un modelo de varios GB —o que cada
usuario gaste llamadas— para llegar todos a la misma conclusión es pagar el mismo trabajo miles de veces.

Lo natural es **etiquetar el arte una vez en nuestro servidor de catálogo y mandar la etiqueta con el catálogo**:
sin modelo en la máquina del jugador, sin clave, sin costo por sesión, y el instalador no engorda. Un modelo local
solo se justificaría para arte que el servidor no vio nunca: el que el propio jugador sube.

### Corrección de Seba: el análisis va en su PC, no en el servidor (2026-11-22)

El servidor de catálogo está en el plan gratuito de Render: ahí no se puede correr un modelo. Así que el análisis
se hace **una vez, a mano, en la PC de Seba**, sobre los juegos que importan —los más jugados primero—, y lo que se
sube al servidor es **el resultado**, no el proceso. Cada cliente después solo lee qué imagen le toca a cada juego
en cada vista. El servidor sigue sirviendo datos, que es lo que sabe hacer gratis.

**El procedimiento es el que propuso él, y es el acertado**: bajar las candidatas de SteamGridDB, **dibujarlas en la
interfaz de verdad, al tamaño de verdad**, sacarle una foto a cada resultado y preguntarle al modelo cuál queda
mejor. La pregunta no es «¿esta imagen es linda?» sino «¿se ve bien **acá**», y eso solo se contesta mirando el
resultado dibujado, no la imagen suelta.

Dos cosas para que el lote salga barato:

1. **Preguntar solo lo que no se puede medir.** Si una candidata queda recortada en ese hueco, o no tiene contraste
   donde va el texto, se descarta sola. El modelo entra para el empate y para «¿trae el título quemado?».
2. **Guardar por juego y por vista**, no por juego nada más: la que gana en la colmena no es la que gana en la
   grilla.

### Personalizado no quiere decir local

Lo otro que plantea Seba —colecciones propias, con plantillas, donde hay que elegir imágenes que no queden
recortadas ni traigan título, o usar los íconos— es real y necesita esa capa. Pero **«personal» y «local» son dos
ejes distintos**: personal es *de quién* es la respuesta; local es *dónde* corre. Las sugerencias de Explorar ya son
personales y corren contra OpenRouter.

Para las colecciones, lo que hace falta sale casi todo de dos cosas que ya no cuestan nada: la **etiqueta del
catálogo** (que para los juegos del catálogo ya dice si el arte trae título) y la **medición de píxeles**. Queda
personal de verdad solo el arte que sube el propio jugador y el lado del gusto.

### Cuánto pesa en serio un modelo local (medido, 2026-11-22)

Dije «varios gigas» dos veces sin medirlo y Seba me lo marcó. Los tamaños reales, sacados de Hugging Face, contando
**el modelo más su proyector de visión** (`mmproj`, que hace falta sí o sí):

| modelo | archivo | total |
|---|---|---|
| SmolVLM 256M | 328 MB (f16) + 104 MB | **~430 MB** |
| SmolVLM 500M | 820 MB (f16) + 109 MB | **~930 MB** |
| SmolVLM2 2.2B | 1113 MB (Q4_K_M) + 593 MB | **~1,7 GB** |
| Qwen2.5-VL 3B | 1930 MB (Q4_K_M) + 845 MB | **~2,8 GB** |

O sea: entre **0,4 y 2,8 GB** según cuál, no «varios gigas». Me equivoqué por un factor de cinco a diez en el
extremo chico. El motor (llama.cpp) son unos megas de binario, no gigas.

Lo que **no** sabemos todavía: si un modelo de 256M contesta bien «¿esta carátula trae el título dibujado?». Eso se
prueba, no se opina, y es barato probarlo.

Con eso, el argumento del peso casi no se sostiene: 430 MB como descarga opcional es razonable. Lo que sigue en pie
es lo otro —es un motor más en el instalador y en la compilación— y sobre todo que **hoy no hace falta**: para las
colecciones alcanzan la etiqueta del catálogo y la medición. Se revisa cuando aparezca un caso que ninguna de las
dos conteste, y ahí la primera pregunta es si el chiquito alcanza.


### El encargo, escrito

Las instrucciones para que otro agente baje el modelo, arme el banco de prueba y lo mida están en
[[Prueba de vision local]]: qué modelos y cuánto pesan, cómo armar las maquetas con la geometría real de cada
hueco, qué preguntarle (comparando y sobre cosas verificables, no de gusto), cómo saber si sirve contra veinte
juegos que Seba juzgue a ojo, y qué del repositorio conviene reusar.
