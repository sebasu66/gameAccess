# TODO: Game Access + Remote Desktop Commander (MCP local sin fricción)

Fecha: 2026-12-07 | Estado: pendiente de implementación | Destinatario: Claude / agente de desarrollo.

## Requisito acordado con el usuario

Si Remote Desktop Commander ya está autorizado y conectado a la PC y el usuario habilitó Control por IA local en Game Access, esos dos pasos deben bastar para que el agente pueda consultar y utilizar las herramientas MCP locales. No pedir otro emparejamiento, código, token copiado, registro de cliente, cuenta ni activación de IA web. Mantener el ajuste existente de Game Access «preguntar antes de actuar / confiar» y respetar sus permisos de herramientas y las protecciones parentales existentes; no agregar nuevas confirmaciones de Game Access.

## Evidencia de la prueba real

Desde ChatGPT móvil mediante Remote Desktop Commander, en la PC SEBASU con Game Access abierto, se ejecutó un POST initialize contra http://127.0.0.1:38160/mcp. El servidor respondió HTTP 401 Unauthorized: Missing or wrong Game Access token. La comunicación local está confirmada; todavía no se logró listar herramientas autenticadas. No se modificó el código ni la configuración durante esa prueba.

## Implementación propuesta (decisión técnica a cargo del agente)

- Revisar el MCP local en apps/desktop/src-tauri/src/mcp_server.rs y la configuración de clientes en mcp_clients.rs; UI en apps/desktop/src/McpSettings.tsx; despacho y permisos en apps/desktop/src/mcp/.
- Proveer un cliente/CLI local distribuido con Game Access, invocable por Desktop Commander, que gestione la autenticación de forma transparente usando el contexto autorizado de Windows y el mecanismo de credenciales existente. Evaluar IPC local con permisos de usuario de Windows si corresponde. Mantener las credenciales dentro de la PC; nunca imprimirlas, pedirlas por chat ni incluirlas en documentación. No tratar loopback por sí solo como prueba de identidad ni abrir el puerto a la red.
- Soportar al menos descubrimiento (tools/list con esquemas) y ejecución (tools/call con JSON de argumentos y resultado); mantener el protocolo y los permisos existentes. Preferir una interfaz de línea de comandos estable, con errores claros y salida JSON.
- No tocar el flujo OAuth/relay Cloudflare de IA web, ni sus condiciones de cuenta/PLUS. Este flujo es independiente y utiliza el MCP local existente, con Control por IA web desactivado.
- Como tarea complementaria, documentar el procedimiento para agentes en gameaccess.site/ai (ruta propuesta, no publicada): cómo conectar Desktop Commander, habilitar Control por IA local, descubrir el cliente/CLI y las herramientas, y respetar las confirmaciones configuradas. Incluir ejemplos de solo lectura y errores de conexión. La página no debe incluir credenciales ni instrucciones para saltar permisos.

## Criterios de aceptación

1. En una PC con Game Access abierto, Desktop Commander autorizado y Control por IA local habilitado, una IA en ChatGPT web/móvil puede descubrir y llamar herramientas sin que el usuario copie tokens ni haga otra configuración.
2. Probar initialize y tools/list, luego una herramienta de solo lectura (p. ej. diagnose o parental_get), y verificar una respuesta real sin imprimir secretos.
3. Con Control por IA local deshabilitado, el cliente no puede acceder. Si Game Access está cerrado, informar el error claramente.
4. Respetar el ajuste existente de confirmación de acciones y el control parental, incluso cuando la conexión se haga por el cliente local; no duplicar diálogos ni eliminar protecciones existentes.
5. Verificar que el MCP online y los clientes locales existentes (Codex/Claude) sigan funcionando. No exigir activar IA web para esta integración.

## Entrega solicitada

Implementación, pruebas automatizadas pertinentes, prueba real de extremo a extremo con Desktop Commander y documentación de uso para agentes. Informar cambios realizados, decisiones de seguridad y cualquier limitación pendiente.
