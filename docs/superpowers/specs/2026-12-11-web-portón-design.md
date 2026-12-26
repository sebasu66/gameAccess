# Web de Game Access: portón + índice de features (diseño)

Estado: borrador para aprobar por Seba. Sin código todavía. Sin commit.

## Intención
La web pública (`deploy/website/`) comunica profesionalismo y habilidad técnica con el mismo diseño que la app (escena con marco, líneas que se trazan, carteles tipo tooltip, vidrio sutil, color por modo). Es simple y compacta. Al final la persona entiende qué es Game Access y puede descargarlo.

## Flujo (lo que dijo Seba)
1. **Portada**: el portón real de la app (el mismo componente `SplashScreen`, armado aparte con `apps/desktop/vite.web-gate.config.ts` en `deploy/website/entrada/gate/`; hay que rearmarlo si cambia el portón de la app). Sobre él, dos botones redondos de vidrio transparente que laten: uno abre en silencio, otro abre con sonido (ícono de parlante). Poco texto; la etiqueta aparece al acercarse.
2. **Apertura obligatoria**: es un evento que se dispara con el botón, no una animación atada al scroll. Empieza con una grieta de luz intensa en el centro que se esparce hacia los costados como una ola y se apaga en ~1,5 s (capa overlay sobre el contenido). Con sonido: una voz breve dice «Game Access» (estilo sello de arranque de consola).
3. **Intro**: aparece la pantalla de Game Access con una frase corta de qué es.
4. **Índice flotante** (tarjeta de vidrio sobre la pantalla): lista de features/pantallas. Tocar una entrada navega a esa pantalla y reproduce su animación breve, sin orden fijo y sin esperar a que termine otra. Cada entrada con un botón de descarga chico; descarga bien visible al final.
5. Si se eligió sonido, queda habilitado para todo (efectos, voz de los clips).

## Features a mostrar (pocas, las estrella)
Tienda (navegar, tarjeta con efectos), Smart Search, recomendación por IA, colecciones animadas (transiciones), control por voz (video grabado con sonido: Seba habla con Claude y se maneja la app por MCP). El resto, lista simple.

## Alternativas consideradas
- A. Un solo video atado al scroll: pesado, traba al ir hacia atrás, mal en móvil. Descartada.
- B/C. Clips cortos por feature + capturas: liviano, reusa las 10 grabaciones de `recordings/`.
- D. **App real en modo demo embebida** con cartelitos y flechas, más interactiva y sin video. Hoy el modo demo (`?uiDemo=1`, `apps/desktop/src/devDemo/uiDemo.ts`) existe solo en builds de desarrollo (`import.meta.env.DEV`); habría que hacer un build web de demo, solo navegación, sin acciones reales.

## Mi propuesta (a confirmar)
Primera versión con **C**: portón, apertura, intro e índice, con clips/capturas por feature. Después, si se quiere, **D** como segunda etapa. Motivo: D es un proyecto en sí (build de producción del demo, peso, datos falsos) y el portón y el índice sirven igual con C o con D.

## Reglas
- Colores, fuentes, radios y medidas salen de variables que copian los tokens de `flavor-terminal.css`, sin valores sueltos; textos es/en con el selector de idioma existente de la web.
- Accesibilidad: con `prefers-reduced-motion` el portón se abre sin animación; botones con etiqueta accesible; subtítulos si hay voz.
- No agregar tests automatizados. No commitear hasta que Seba diga que está terminado.
- Se arma en una carpeta nueva (`deploy/website/entrada/`, sin publicar) hasta que se apruebe reemplazar la landing; el borrador viejo `recorrido/` no se toca.

## Fuera de alcance
Publicar, TTS por feature, el video del control por voz (se graba aparte), build web del modo demo (etapa 2).

## Pendiente de Seba
- ¿Etapa 1 con C y D después, o ir directo a D?
- Ver el diseño: lo recomendado es hacer la primera versión (portón + botones + luz) y mirarla en el navegador de acá, porque el brillo y el latido no se juzgan leyendo.

## Actualización (2026-12-11, por voz con Seba)
- El panel de bienvenida **no desaparece** al abrirse el portón: pasa a contar las funciones una por una, navegando la app a cada sección (la home real ya explica lo general a la izquierda, no se repite). Se avanza con «siguiente» o con las rayitas de pasos. No hay índice flotante aparte.
- Un solo botón «Abrir» a la derecha del logo grande y, debajo, un interruptor de sonido (pastilla con bolita y parlante, sin texto). Arranca apagado.
- La tableta mantiene 16:10 y un tamaño proporcional a la ventana (no se estira en ultra anchos).
- Apertura: 2,4 s; una grieta de luz y un resplandor que salen de atrás del portón y se apagan solos (grieta ~1,4 s, resplandor ~2 s).
- Panel: vidrio casi transparente, esquinas cortadas, borde plano plateado desde arriba a la izquierda, títulos en Outfit extra fina en mayúsculas.
- **Guion del primer clip (Tienda), por grabar en 16:10:** explorar la tienda con el explorador común y sus resultados; mostrar el efecto de carga al principio; abrir los ajustes y cambiar la animación de carga a «cubitos». Los clips actuales son recortes provisorios de 16:9.
