# Usar Game Access desde un agente con Remote Desktop Commander

Para un agente (ChatGPT u otro) que ya puede ejecutar comandos en la PC con Desktop Commander. **No hace falta token,
código ni cuenta** (Seba, 2026-12-08: el MCP local ya no usa token). La primera vez que una IA se conecta, Game Access
le pregunta al jugador en la app si la deja entrar; si la permite, no vuelve a preguntar (se puede quitar en
Configuración › Control por IA › «IA permitidas en esta PC»).
El permiso es **por nombre**: la IA tiene que presentarse siempre igual (no inventar un `clientInfo` en cada comando),
o el jugador vuelve a recibir la pregunta.

- Con el puente (`gameaccess-mcp.exe`, abajo) no hace falta `initialize`: el puente saluda solo con el nombre
  «IA por consola (--mcp-stdio)», o con el de `$env:GAMEACCESS_AI_NAME` si lo definís antes.
- También se puede llamar directo a `http://127.0.0.1:38160/mcp`: primero `initialize` (el jugador ve el nombre de
  `clientInfo`), después cada pedido con la cabecera `Mcp-Session-Id` que devolvió. Sin cabecera `Origin`.

## Requisitos

- Game Access abierto en la PC.
- «Control por IA» local encendido en Game Access (Configuración › Control por IA). La IA web no hace falta.
- Desktop Commander corriendo con el mismo usuario de Windows que Game Access.

## Cómo llamar (PowerShell)

Cambiá solo el JSON, en **una sola línea**. La línea vacía `""` del principio es necesaria en la versión 0.13.0.

```powershell
$OutputEncoding = New-Object System.Text.UTF8Encoding $false; [Console]::OutputEncoding = $OutputEncoding; "", '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | & "C:\Program Files\gameAccess\gameaccess-mcp.exe" | Out-String
```

El puente es un programa aparte para que con Game Access cerrado no parezca abierto. En versiones que no traen
`gameaccess-mcp.exe`, el comando es `gameaccess-desktop.exe --mcp-stdio`, que sigue funcionando en las nuevas.

- `tools/list` devuelve las herramientas con sus esquemas.
- Para usar una:
  `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"game_access_guide","arguments":{}}}`
- Empezá por `game_access_guide`: explica la app, las respuestas y los errores.
- Si el JSON lleva un apóstrofo (`'`), escribilo dos veces (`''`) dentro de las comillas simples de PowerShell.
- La respuesta puede ser larga (`tools/list` sobre todo): si hace falta, guardala en un archivo y leela por partes.

## Reglas

- Valen los permisos de siempre: las acciones que borran u ocupan mucho lugar piden confirmación en la app, y el control
  parental se aplica igual.
- Si responde «Game Access is not open, or its AI control is off», abrí la app o encendé el control por IA.
- Si responde que el jugador no la permitió o no contestó, pedile que toque «Permitir» en el aviso de Game Access y
  volvé a ejecutar el comando.

La versión pública de esta guía está en https://gameaccess.site/MCP (fuente: `deploy/website/MCP/index.html`).
