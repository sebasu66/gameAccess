---
tipo: auditoría
actualizado: 2026-12-12
---
# Inventario visual — 12 de diciembre de 2026

Revisión en vista de desarrollo `?uiDemo=1`, con datos simulados. Inventario, Descargas, Perfil de gustos y Configuración general se revisaron en 1600 × 900 (16:9); Inicio, Tienda, Filtros y ficha se observaron en el tamaño inicial del navegador. No sustituye la comprobación en la app instalada. Se recorrieron Inicio, Tienda, Filtros, ficha de ELDEN RING, Inventario, Descargas, Perfil de gustos y Configuración general. No se revisaron todas las subpantallas ni todos los tamaños.

## Problemas observados

1. **Inventario: tabla y detalle.** En 1600 × 900 el encabezado de la última columna queda cortado por el borde derecho; rutas partidas en varias líneas y botones del detalle lateral truncados («Check that it r…»). La tipografía de la tabla y los campos laterales se ve muy chica. Revisar distribución, anchura y controles (`library-manager/`, `LibraryDetailPanel`).
2. **Descargas: registro de tareas.** El texto monoespaciado del registro es considerablemente más chico que el texto principal y resulta difícil de leer. La tarjeta abierta consume casi toda la altura, dejando poco espacio para el resto de descargas. Revisar jerarquía y tamaño del log.
3. **Perfil de gustos: proporciones y texto.** Las columnas laterales son estrechas frente al espacio central; explicaciones se cortan en muchas líneas, títulos de juegos aparecen truncados («Stardew Val…», «The Elder S…») y se forman zonas vacías. Revisar márgenes, ajuste de texto y distribución a 16:9.
4. **Ficha: requisitos.** Antes existían en la descripción y en una pestaña propia; el texto usaba el tamaño de ayuda. Se quitó la pestaña repetida, se mantiene la información dentro de Descripción también en ventanas más estrechas y se usa el tamaño normal de lectura. Falta validar la ficha en la app instalada y con datos variados.
5. **Ficha: Co-Optimus.** La pestaña condicional decía «Detalles» aunque contiene datos cooperativos. Se renombró «Co-Optimus» y solo aparece cuando la consulta devuelve datos disponibles; Descargas y Relacionados se conservan según sus condiciones existentes. Comprobado con prueba de componente; falta comprobar con servicio real.

## Indicaciones de Seba pendientes de reproducir y resolver

- **Gráfico de afinidad:** se deforma y se corta o desplaza incorrectamente en el sector inferior izquierdo al achicar la vista. Reproducir con datos de afinidad reales en 16:9 y otros tamaños, conservar proporciones y evitar recortes. No se pudo reproducir en la demo sin afinidad suficiente.
- **Dibujos SVG de las pantallas:** dibujar cada pantalla solo en su primera visita de la sesión. Coordinar la secuencia para que el contenido y las tareas dependientes esperen la terminación del dibujo; evitar reinicios y carga visual excesiva en visitas posteriores. Revisar en particular el marco inferior de la ficha. Pendiente de implementación y verificación de eventos.
- **Perfil del jugador:** corregir el ajuste de los textos, los márgenes excesivos y el espacio vacío. Se observaron estos problemas en la vista de Perfil de gustos; comprobar también otros estados con datos.

## Alcance y validación

La revisión prioritaria se hizo con una ventana 16:9; la web no debe presentarse en una proporción 1:1 como referencia de la aplicación. La app no estaba abierta, por lo que se usó el navegador con datos de prueba. No se modificaron los demás componentes observados durante este inventario.

## Ampliación del recorrido — 12 de diciembre

En la segunda vuelta se usó la misma demo en navegador, ahora a 1600 × 900: Configuración › Apariencia y su muestrario, Plugins (estado vacío), el aviso PLUS de Control parental y Búsqueda smart, Jugar › Grilla, Mazos, Colmena (incluido un género), RPG Miniaturas, RPG Biblioteca arcana, Carreras y Doble dial; Explorar › Juegos nuevos; y Administrar › Espacio y compresión. La revisión fue visual y parcial: no se abrieron todos los diálogos, opciones de edición, estados con datos reales ni las vistas bloqueadas por PLUS.

### Nuevos hallazgos observados

- **Apariencia › SteamGridDB:** el campo de la clave se presenta como una línea muy baja y fina, claramente distinta del selector y los demás controles de la misma página; el botón vecino tiene otra altura. Revisar componente de entrada y alineación.
- **Apariencia › paletas:** las seis muestras se ven como rectángulos oscuros muy parecidos, sin diferencias de color apreciables en esta vista; comprobar si deberían mostrar el color de cada paleta antes de elegirla.
- **Jugar › Grilla:** al pasar el puntero, la carta Assetto Corsa crece hacia la fila siguiente y su título queda pegado al borde de la carta inferior. Revisar superposición y espacio entre filas sin eliminar el efecto elegido.
- **Carreras:** durante la transición se vio el texto y el botón del juego desplegado cuando su columna todavía estaba estrecha, produciendo texto cortado y partido en muchas líneas. Al finalizar se acomodó. Revisar sincronización del contenido con la expansión.
- **Espacio y compresión:** los encabezados y datos de las tablas usan una tipografía mucho más pequeña que las explicaciones y resultan difíciles de leer a 1600 × 900. Comprobar también a escala de Windows real.
- **Muestrario › Anterior/siguiente:** se muestran seis implementaciones con tamaños y formas muy diferentes para una misma función: `.ga-sheet-nav-btn`, `PictureTriangle`, `.ga-media-strip-arrow`, `.ga-bento-strip-arrow`, `GaIconButton` y `GaButton`. El muestrario marca la primera como propuesta; no asumir que todas deban verse idénticas sin decidir excepciones funcionales.

### Cartas que vibran

Seba observó que cartas de Tienda o de otra vista vibraban o parecían fallar en el render. En la demo se observó el aumento de la carta al pasar el puntero, pero **no se reprodujo ni se diagnosticó la vibración**. Queda pendiente localizar la pantalla exacta y si ocurre en reposo o con el puntero; comparar con la app instalada y revisar animaciones y límites de interacción al tener una reproducción.

### Banner de Tienda: logos ausentes (Seba, 12/12)

En la app instalada, el banner muestra juegos recientes. `CatalogSpotlight.tsx` solicita el logo por la ruta fija `.../steam/apps/<app_id>/logo.png` y, si falla, muestra el nombre como texto. Se comprobó que esa dirección responde 404 para Drunken Goddess Reflux (4150720) y SCRAPSCRAP (5279840), dos títulos presentes en el banner, mientras para ELDEN RING (1245620) responde 200. Para esos dos ejemplos la causa de que caiga al texto es una ruta de logo no disponible. Steam usa rutas con hash en imágenes de juegos recientes; queda pendiente encontrar una fuente fiable para el logo correcto y verificar la composición sobre el banner. No se corrigió ni se cambió la app instalada.

### Memoria y precarga de imágenes (investigación, 12/12)

Seba pide mantener disponibles las imágenes necesarias para la librería y las animaciones, sin acumular todo el catálogo ni liberar recursos que se van a usar inmediatamente.

- **Banner de Tienda:** en el cambio local aún sin commit de `spotlightSlides.ts`, antes se conservaba cada `Image` decodificada en `kept`; ahora se guarda solo una referencia para el primer slide. El resto conserva su URL, pero no una referencia explícita a la imagen decodificada. El navegador podría conservarla por su propia caché o volver a decodificarla; no está medido. `CatalogSpotlight.tsx` muestra hasta 11 imágenes en modo desplegado. Esto merece una prueba con la app real y un conjunto acotado de imágenes visibles/próximas, no volver a retener todos los candidatos sin límite.
- **Imágenes de la interfaz:** `uiPreload.ts` carga y decodifica imágenes, pero no guarda referencias explícitas a ellas al terminar. No se encontró una instrucción que borre los archivos de las imágenes de interfaz; la retención real depende también del WebView.
- **Carátulas de juegos:** `libraryCoverResolver.ts` recuerda las direcciones resueltas, no garantiza que el contenido o los píxeles sigan en RAM. Las consultas de carátulas que todavía esperan turno se pueden cancelar si una tarjeta sale de la vista; eso no borra el juego ni sus archivos.
- **Rocola:** `jukeboxLoad.ts` precarga fondos, pero `pictures` guarda proporciones y foco, no la imagen; las cargas pendientes se cancelan al salir o cambiar el orden. `useJukeboxOpening.ts` secuencia por tiempos fijos. Validar si se vuelven a descargar o decodificar y si eso coincide con saltos de animación.
- **Vibración:** la hipótesis de memoria/decodificación es plausible pero no está confirmada. El 30/11 se registró otro parpadeo de grilla relacionado con memoria de video de Big Picture; eso no demuestra que sea el mismo problema actual. Medir tiempos, solicitudes, imágenes decodificadas, CPU y memoria de video en la app instalada antes y después; no borrar recursos propios ni alterar datos del usuario.

### Diagnóstico de animaciones y carga (12/12)

- Existe `motion/motionDebug.ts`: diagnóstico opcional `[MOTION]` (Ctrl+Mayús+M), muestreo de tweens GSAP cada 500 ms y registro de algunos pasos. La cola `queueTransition` serializa solo transiciones que la usan; no cubre toda animación ni toda carga de datos.
- Se agregaron trazas opcionales a `navigation/pageTransition.ts`, `collections/jukebox/useJukeboxOpening.ts` y `collections/jukebox/jukeboxLoad.ts`: inicio/fin/cancelación de transición, etapas de rocola y precarga de fondos. No registran rutas ni datos del usuario.
- Prueba de navegador con `?uiDemo=1&debug_motion=1`: transición terminó en 23800 ms; la rocola la reconoció en 23801 ms, inició dibujo en 23817 ms, etapas por temporizador a 24720 y 26020 ms, e inició precarga de 69 juegos a 26023 ms. Confirma orden de esos eventos en esa prueba, no que el dibujo o la carga haya concluido realmente: etapas 2 y 3 dependen de 900/2200 ms fijos. Faltan datos y pruebas en la app instalada y el resto de pantallas.
- Pruebas: `motionDebug.test.ts` y `transitions.test.ts` 5/5, `tsc --noEmit` aprobado. Cambios sobre trabajo local preexistente, sin commit/push; no están en la app instalada.

### Retención durante la sesión (12/12)

Seba aclaró que los recursos de navegación y las imágenes que se usarán de su biblioteca deben permanecer en caché durante la sesión.

- `uiPreload.ts` conserva referencias a las imágenes de interfaz que completan su carga; `CatalogSpotlight.tsx` conserva las imágenes usadas por el banner, y `jukeboxLoad.ts` conserva los fondos de la colección que ya llegaron. Son referencias para la sesión, no una garantía de que el WebView jamás descarte píxeles decodificados ni caché persistente entre reinicios.
- Pendiente: separar carátulas de juegos propios de las del catálogo general e implementar su retención/precarga según la biblioteca real; medir RAM y GPU con bibliotecas grandes y decidir límites operativos sin descargar recursos necesarios a mitad de una animación. Los fondos de rocola actualmente pueden incluir todos los juegos precargados, por lo que su costo de memoria aún no se midió.
- Las trazas solo describen y ayudan a diagnosticar: las etapas de rocola siguen usando temporizadores, y todavía no hay sincronización completa por eventos reales de GSAP y datos en todas las pantallas.
- Verificación: 9 pruebas de banner/animación aprobadas, TypeScript sin errores y navegación inicial de demo abierta. No se midió memoria ni se probó en la aplicación instalada; los cambios locales no están publicados ni commiteados.

## Correcciones y verificación del seguimiento

- **Perfil de gustos.** Se ajustaron márgenes y reparto del ancho. En una ventana más angosta la ilustración y el formulario suben a una fila de ancho completo. Los títulos del historial pueden ocupar más de una línea. A 1600 × 900 y 1024 × 576, el perfil y los cinco nombres de la demo entraron sin desborde horizontal.
- **Ficha y afinidad.** Descripción reúne los requisitos mínimos y recomendados y los datos generales. Descargas y Relacionados conservan sus pestañas cuando corresponden. Co-Optimus aparece si hay datos cooperativos. Probado en la demo con afinidad: el radar va al lado de las pestañas a 1600 × 900 y debajo, alineado a la izquierda, a 1024 × 576. En la ficha estrecha, con el radar presente, la descripción larga se desplaza dentro de su panel para que el radar quede cerca. El lienzo mantiene un `viewBox` cuadrado y la cifra usa una franja propia.
- **Cartas.** Tienda y Grilla calculan la entrada y salida de pantalla usando la caja fija alrededor de la animación. En la demo se comprobó en Grilla que la caja quedaba fija mientras la carta se desplazaba. La vibración informada en la aplicación instalada sigue pendiente de reproducir.
- **Dibujo y cargas.** El marco inferior de la ficha abre las consultas dependientes al recibir `onComplete` de GSAP. La Rocola espera el final de la transición de página, el dibujo y la apertura del fondo antes de precargar los otros fondos. Una entrada de la demo registró fin de dibujo a 85089 ms, fin de apertura a 86273 ms e inicio de precarga a 86278 ms. Al regresar, se registró que los diales ya se habían dibujado. La regla se aplicó a estas dos pantallas.
- **Caché de sesión.** Grilla y Mazos conservan la imagen efectivamente cargada de la biblioteca. Se conservan las imágenes propias, las imágenes precargadas de interfaz y los fondos cargados de Rocola. Los dos sonidos de navegación se reutilizan. El conjunto retenido puede crecer con lo que la persona use. La decodificación y la memoria real de WebView2 siguen pendientes de medición.
- **Banner de Tienda.** Los AppID 4150720 y 5279840 devuelven el nombre de archivo con hash en `library_assets_full.library_logo.image` de sus metadatos públicos PICS. Se comprobó que ambas direcciones de imagen devuelven 200 en el CDN de Steam. El banner y la ficha usan la ruta directa y consultan esos metadatos mediante SteamCMD API al fallar la ruta. Se mantiene el título del juego activo durante la consulta y el logo llega desde el CDN de Steam. Falta comprobar el flujo desde la app instalada.
- **Pendientes de revisión local.** Legibilidad en Inventario y Descargas, fondo y texto durante la expansión en Carreras, componentes de Apariencia y comprobación en la aplicación instalada.
