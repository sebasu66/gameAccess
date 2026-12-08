# Usar Game Access desde un agente con Remote Desktop Commander

Para un agente (ChatGPT u otro) que ya puede ejecutar comandos en la PC con Desktop Commander. **No hace falta token,
código ni cuenta**: el propio programa de Game Access tiene un puente (`--mcp-stdio`) que lee el token solo.

No llames a `http://127.0.0.1:38160/mcp` directamente: esa puerta pide token y responde 401. Usá el puente.

## Requisitos

- Game Access abierto en la PC.
- «Control por IA» local encendido en Game Access (Configuración › Control por IA). La IA web no hace falta.
- Desktop Commander corriendo con el mismo usuario de Windows que Game Access.

## Cómo llamar (PowerShell)

Cambiá solo el JSON, en **una sola línea**. La línea vacía `""` del principio es necesaria en la versión 0.13.0.

```powershell
$OutputEncoding = New-Object System.Text.UTF8Encoding $false; [Console]::OutputEncoding = $OutputEncoding; "", '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | & "C:\Program Files\gameAccess\gameaccess-desktop.exe" --mcp-stdio | Out-String
```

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
- No leas, imprimas ni pidas el token.

La versión pública de esta guía está en https://gameaccess.site/MCP (fuente: `deploy/website/MCP/index.html`).
