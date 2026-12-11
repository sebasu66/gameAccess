# Fallas de la biblioteca: qué mostrar, qué preguntar, qué informar

Propuesta del 2026-12-10, para revisar con Seba. La columna **Hoy** dice cómo está el código:
✅ ya funciona así · ⚠️ a medias · ❌ falta.

## Reglas para todos los casos

1. **Ningún botón queda mudo.** O hace lo que dice, o muestra por qué no pudo.
2. **Siempre hay salida.** Todo juego con problema ofrece al menos *arreglar* o *desinstalar*.
3. **Confirmado es confirmado.** Si el jugador aceptó desinstalar, se borra aunque el juego esté roto.
4. **Después de actuar, se cuenta qué pasó:** qué se arregló, qué no y por qué, juego por juego.
5. **Palabras del jugador.** Nada de textos internos (`int() argument must be…`). El detalle técnico va aparte, en «Ver registro».
6. **Antes de borrar algo que el jugador no pidió borrar, se pregunta**, mostrando las rutas.

## Cómo se ve un juego con problema

En la grilla: estado en color de aviso. En el panel de la izquierda, siempre en este orden:

1. **Qué pasó**, en una frase.
2. **La acción que lo arregla** (botón principal).
3. **Otras salidas:** abrir carpeta, ver registro.
4. **Desinstalar**, al final.

## El estado «Necesita tu ayuda» (pedido de Seba) — ✅ hecho el 2026-12-10

Los pasos van **de lo más grave a lo más sutil**, en el overlay por pasos de la biblioteca (`HelpWizard.tsx`):
**Archivos → Carpeta → Instalación → Ejecutable → Probar → Listo.** Al resolver uno se vuelve a revisar y pasa al
siguiente. Con dos carpetas se elige cuál **borrar**. El ejecutable se elige con el diálogo de Windows y se confirma.
**Probar** abre el juego; si no anda, dice por qué y qué intentar. El aviso de una acción que falló tiene
«Ver el problema», que abre estos pasos.

Cuando Game Access no puede arreglar un juego solo (falta un archivo, el jugador renombró o cambió la carpeta por
fuera, hay dos carpetas, «Corregir» no alcanzó), el juego **queda marcado «Necesita tu ayuda»**, con su filtro propio
en el Inventario. Nunca queda en un estado sin salida.

El panel del juego muestra:

1. **El problema**, concreto: «Falta el archivo `Game.exe`», «Hay dos carpetas», «La carpeta cambió de nombre».
2. **Cómo arreglarlo**, en pasos cortos, cada uno con su botón al lado.
3. **«Ya lo arreglé: volver a revisar»**, que mira ese juego de nuevo y dice si quedó bien o qué sigue faltando.

| Salida | Pasos que se muestran | Botones |
|---|---|---|
| Reinstalar | «Borrá la instalación dañada y descargalo de nuevo.» | Reinstalar |
| Arreglarlo a mano | 1. «Abrí la carpeta y fijate que estén los archivos del juego.» 2. «Elegí con qué programa se abre.» 3. «Volvé a revisar.» | Abrir carpeta · Elegir el .exe · Volver a revisar |
| Hay más de una carpeta | 1. «Abrí cada una y fijate cuál tiene el juego completo.» 2. «Quedate con esa.» (O borrá la otra vos y volvé a revisar.) | Abrir la 1 / 2 · Usar la 1 / 2 · Volver a revisar |
| Le cambiaste el nombre o la moviste | «Importala: Game Access la encuentra y la ordena.» | Importar juegos · Volver a revisar |
| No te interesa más, o querés empezar de cero | — | Eliminar todo · Descargar de nuevo |

Cuando **«Corregir» no puede**, no termina en silencio: dice qué intentó, qué falló, y deja el juego en este estado.

## 1. Carpetas del juego

| Caso | Qué mostrar | Qué preguntar | Qué informar al terminar | Hoy |
|---|---|---|---|---|
| Dos o más carpetas del mismo juego | «Este juego tiene 2 carpetas», con las rutas numeradas, su tamaño y fecha | «¿Con cuál te quedás?» y confirmar que se borran las otras | «Quedó una sola carpeta» | ⚠️ falta tamaño y fecha |
| La instalación terminó con error | «No se pudo instalar» + el motivo que dio el instalador | Reintentar o desinstalar | «Instalado» o el nuevo motivo | ✅ |
| Quedó «instalando» o «descargando» y nada está trabajando | «La instalación quedó por la mitad» | Retomar, empezar de nuevo o descartar | Avance en Descargas | ⚠️ |
| No se encuentra el programa del juego | «No encuentro con qué abrirlo. A veces lo borra el antivirus» | «Elegí el archivo .exe», o reinstalar | «Listo para jugar» | ⚠️ elegir el .exe solo está en Descargas |
| Falta descomprimir o correr el instalador | «Falta terminar de instalarlo» | Corregir (muestra antes los pasos) | Qué pasos se hicieron | ✅ |
| Carpeta vacía | Nada: no guarda nada | Nada, se borra sola | — | ✅ |
| Carpeta que no se sabe de qué juego es (ej.: `Workshop`) | «No sé qué juego es esta carpeta» | «¿Qué juego es?», ignorarla o borrarla | «Agregada» / «Ya no se muestra» | ❌ solo se marca «fuera de estándar», sin botones útiles |
| Carpeta con formato viejo, sin registro o con copia repetida | «Se puede ordenar» + cuánto espacio libera | Corregir | Espacio liberado | ✅ |

## 2. La carpeta no está

| Caso | Qué mostrar | Qué preguntar | Qué informar | Hoy |
|---|---|---|---|---|
| Juego vinculado cuya carpeta ya no existe | «La carpeta ya no está en <ruta>» | «Buscarla» o quitar de la biblioteca | «Vinculado de nuevo» / «Quitado» | ⚠️ no se puede buscar la carpeta nueva |
| Anotado en la biblioteca sin archivos | Filtro «Sin carpeta» | Instalar o quitar | «Quitado» (no borra archivos) | ✅ |
| El disco no está conectado | «Está en el disco E:, que no está conectado» | Nada: conectar el disco | Vuelve solo al conectarlo | ❌ los juegos desaparecen de la lista sin avisar |

## 3. Descarga e instalación

| Caso | Qué mostrar | Qué preguntar | Qué informar | Hoy |
|---|---|---|---|---|
| No hay espacio | Cuánto falta y en qué disco | Otro disco, o liberar espacio | Dónde quedó instalado | ⚠️ dice cuánto falta, no ofrece cambiar de disco ahí |
| La fuente no anda (sin semillas, servidor caído, enlace roto) | El motivo en una frase | Reintentar o probar otra fuente | Qué fuente se está usando | ✅ |
| Se cortó (se cerró la aplicación, se apagó la PC) | «Quedó en 63 %» | Retomar o descartar | Que siguió desde donde estaba | ✅ |
| El instalador falla pero sigue trabajando por detrás | «Esperando que el instalador termine» | Nada | El resultado, con una sola carpeta | ⚠️ desde hoy espera; falta mostrar el aviso |
| El instalador pide reiniciar Windows | «Hay que reiniciar para terminar» | Reiniciar ahora o después | Al volver, sigue solo | ⚠️ solo el mensaje |
| Rutas demasiado largas | Que la carpeta de juegos es muy profunda | Elegir una carpeta más corta | Dónde quedó | ✅ |
| Un archivo está ocupado (a veces el antivirus) | Qué programa lo tiene abierto | Cerrarlo y reintentar | Resultado | ✅ |

## 4. Jugar

| Caso | Qué mostrar | Qué preguntar | Qué informar | Hoy |
|---|---|---|---|---|
| El juego no abre o se cierra enseguida | Diagnóstico: qué se revisó y qué falló | Probar el arreglo automático | Si ahora abre | ✅ |
| Pide permisos de administrador | Por qué los pide | Permitir | — | ✅ |
| Juego de Steam sin instalar o sin sesión | «Lo maneja Steam» | Abrir Steam | — | ✅ |
| Está comprimido | «Descomprimiendo antes de abrir», con avance | Nada | Que ya abre | ✅ |

## 5. Acciones sobre la biblioteca

| Caso | Qué mostrar | Qué preguntar | Qué informar | Hoy |
|---|---|---|---|---|
| Desinstalar un juego roto | Confirmación normal | Una sola vez | «Desinstalado» y espacio liberado | ✅ desde hoy |
| Desinstalar o corregir varios y fallan algunos | Resumen con cada juego y su motivo | Reintentar los que fallaron | «5 listos, 1 falló: …» | ⚠️ «Corregir todo» ya da motivos; desinstalar solo cuenta cuántos |
| Comprimir o mover de disco falla | Motivo; el juego queda como estaba | Reintentar | Que no se perdió nada | ✅ |
| «Abrir carpeta» y no se puede | El motivo | — | — | ✅ desde hoy |
| Error inesperado del programa | «Algo falló al <acción>» | Ver detalle o enviar el registro | — | ❌ hoy sale el texto interno |

## Orden propuesto para lo que falta

1. El estado «Necesita tu ayuda», con «Elegir el .exe» y «Volver a revisar» desde el Inventario.
2. Error inesperado en palabras claras, y resumen con motivos en cualquier acción de varios juegos.
3. Disco no conectado (hoy parece que se perdieron juegos).
4. Carpeta de ningún juego: preguntar cuál es, ignorar o borrar.
5. Carpeta vinculada o renombrada: «Buscar la carpeta».
6. Los detalles menores marcados ⚠️.
