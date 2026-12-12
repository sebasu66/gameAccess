# Plan: panel «Estado del sistema»

Pedido de Seba, 2026-12-10. **Sin empezar**: primero se publica la app.

## Para qué

Hoy el estado de Game Access está desperdigado: cada cosa se mira en una pantalla distinta. El panel junta todo en
un solo lugar, dice qué está bien y qué no, y cada punto lleva a donde se resuelve. No es obligatorio para publicar.

## Cómo se ve

- En la pantalla de Game Access, ocupando el espacio libre al costado, donde hoy solo está el logo.
- Un cajón: arranca abierto en ese lugar y se puede colapsar. Colapsado queda una pestaña.
- La pestaña **titila** cuando el panel tiene algo que decir.
- Aspecto tecnológico y estilizado, pensado para esto (no un conjunto de cajas web). Respeta los tres niveles de
  estilo (`docs/GUI_DESIGN.md` §0c).
- Cada punto: un estado (bien / atención / problema), una línea que dice qué pasa y un link a donde se arregla o se
  cambia.
- El panel solo informa y pregunta. Nada se borra, cierra, comprime o desinstala sin que el jugador lo elija.

## Qué muestra

### 1. Game Access

| Punto | Qué dice | De dónde sale | A dónde lleva |
|---|---|---|---|
| Librería | Si ya se importó o está vacía; cuántos juegos hay | `libraryScan.ts` (`libraryHasNoGames`, `useLibraryScan`) | Importar juegos |
| Juegos rotos | Si están todos bien o cuántos «Necesitan tu ayuda» | `library-manager/gameState.ts` (`needsFix`, `helpKind`) | Inventario, filtro «Necesita tu ayuda» |
| Errores sin ver | Errores de la librería pendientes | `activity/activity.ts` (`useActivity`) | El historial de actividad |
| Cuentas de Steam | «n de n cuentas importadas» | `steamLibrary.ts` (`steamStatus`) | Integración › Cuentas |
| Servidor | Si hay conexión | El mismo chequeo de `BackendStatus.tsx` | — (reintentar) |
| Cuenta | Si está creada y registrada | `account.ts` (`getAccount`) | Mi cuenta |
| Plan | Gratis, prueba o PLUS; hasta cuándo dura | `activation.ts`, `trial.ts` (`trialDaysLeft`) | Plus |
| Perfil de gustos | Qué tan completo está | `tasteProfile.ts` (`buildTasteProfile`) | Perfil de gustos |
| IA (MCP) | Si está configurada | Configuración › Clientes de IA (`McpSettings.tsx`) | Esa pantalla |
| SteamGridDB | Si hay clave puesta | `steamGridArt.ts` (`useGridState`) | Configuración › Imágenes |
| Plugins | Si hay alguno instalado | `usePluginReady.ts` | Plugins |

### 2. En progreso

Lo que está corriendo ahora, con su avance:

- descargas;
- instalaciones;
- movimientos de juegos entre discos (`libraryDrives.ts`, `useDiskBatch`);
- compresiones y descompresiones (`freezeJobs.ts`).

Y lo que **quedó a medias** (un proceso que se cortó), con el link para retomarlo o arreglarlo.

### 3. Discos

Todo esto ya existe en **Administrar › Espacio** (`libraryDrives.ts`): espacio libre de cada disco, cuáles son aptos
para instalar y cuáles para descargas, la reserva y el orden en que se usan. El panel **no calcula nada propio**: muestra
un resumen por disco y lleva a Espacio.

Avisa solo si:

- no queda ningún disco apto con lugar para instalar, o para descargar;
- un disco está llegando a su reserva y otro con mucho lugar no está habilitado o no se usa;
- la configuración no tiene sentido (ningún disco habilitado para alguna de las dos cosas).

### 4. Juegos sin usar

- Cuántos juegos ocupan espacio y hace mucho que no se juegan, y cuánto suman.
- Dato: `last_played` y, si nunca se jugó desde la app, `added_at` (`idleDays`, `GameLibraryManager.tsx`).
- Recién instalada, la app no sabe nada: no muestra este punto hasta tener historia suficiente.
- Primer escalón: ofrecer **comprimir** los que hace tiempo no se usan.
- A los 6 meses o un año: **preguntar** si se quiere desinstalar. Es una pregunta, no una recomendación: la app solo
  ve lo que se jugó desde Game Access.

### 5. La PC

- **Memoria:** RAM usada y libre, en porcentaje y en GB.
- **Procesos:** cuántos hay corriendo y cuáles ocupan más.
- **Liberar recursos:** si conviene, ofrecer cerrar programas para que los juegos corran mejor.
- **Windows:** alertas o problemas notorios (reinicio pendiente, antivirus bloqueando las carpetas de juegos —ya hay
  chequeo en `antivirusExclusion.ts`—, disco del sistema casi lleno).
- **Steam:** si está abierto y accesible.
- **Placa de video:** de cuándo es el driver; avisar si es muy viejo. Saber si hay uno más nuevo exigiría consultar al
  fabricante: queda afuera.

#### De dónde sale la lógica de procesos

Del proyecto de Seba **Reclaim Resources**:
`%LOCALAPPDATA%\ReclaimResources\Reclaim-Resources.ps1` (acceso directo en el escritorio).

Se toma:

- `Get-ProcessSnapshot`: CPU medida durante 2 segundos y RAM de cada proceso, ordenados por `CPU × 50 + RAM`.
- La lista `$ProtectedProcs`: lo que nunca se lista ni se cierra (sistema, Defender, explorador, etc.).
- Cerrar primero con amabilidad (`CloseMainWindow`) y recién después forzar.

No se toma:

- Que todo venga marcado para cerrar: en el panel **no viene nada marcado**.
- Las pestañas de servicios y de arranque de Windows: piden administrador y pueden romper cosas.

Además de su lista, hay que proteger a Game Access, a sus procesos (descargas, compresión), al juego que esté
corriendo y a Steam.

### 6. Espacio que sobra dentro de los juegos

Muchos juegos traen carpetas con librerías (`_CommonRedist`, `redist`, `DirectX`, etc.) o instaladores sueltos que,
con el juego ya andando, no sirven más.

- La app ya las reconoce: `launcher/game_execution_manager/runtimes.py` (`REDIST_DIRS`, `INSTALLER`) y sabe qué
  librerías le faltan a Windows.
- Ofrecer borrarlas **solo** si el juego ya abrió bien y Windows ya tiene esas librerías.
- Mostrar antes qué carpetas son y cuánto se recupera, y preguntar.
- Nunca en juegos de Steam ni en juegos vinculados (la app no escribe en ellos).
- Ojo: no borrar un instalador que haga falta para «Descomprimir de cero».

## Etapas

| Etapa | Qué incluye | Tiempo estimado |
|---|---|---|
| 1 | El cajón (abrir, colapsar, pestaña que titila) y la sección **Game Access** con sus links | 2–3 h |
| 2 | **En progreso** y lo que quedó a medias | 1 h |
| 3 | **Discos** y **juegos sin usar** | 1 h |
| 4 | **La PC**: memoria, procesos, Windows, Steam y driver de video | 2–2,5 h |
| 5 | **Limpieza** de librerías e instaladores que sobran | 1,5 h |

Total: **8 a 10 horas**, sin contar las vueltas de diseño. Cada etapa queda usable por sí sola.

## Cómo se arma

- Un módulo de datos con una lista de «chequeos». Cada uno devuelve estado, texto y a dónde lleva. El panel solo los
  dibuja; sumar un chequeo nuevo no toca la vista.
- Los chequeos baratos se actualizan solos. Los caros (procesos, tamaño de carpetas) se piden al abrir su sección,
  para no cargar la PC mientras se juega.
- La pestaña titila solo por algo nuevo que pide atención, y deja de titilar al abrirlo.
- Se prueba con las herramientas MCP de la app, sin pruebas automáticas nuevas.

## Por decidir

1. Cuánto tiempo sin jugar para ofrecer comprimir (propuesta: 2 meses) y para preguntar por desinstalar
   (propuesta: 6 meses, y de nuevo al año).
2. Desde qué antigüedad se considera viejo el driver de video (propuesta: un año).
3. En una cuenta restringida por control parental, qué se muestra (propuesta: el panel no aparece).
