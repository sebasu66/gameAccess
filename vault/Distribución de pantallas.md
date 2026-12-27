# Distribución de pantallas — Game Access y Configuración

Estado: **en prueba desde el 2026-11-30** las reglas de ventana y el centro de información de Game Access (Seba: «probemos con tus reglas»). El resto sigue como propuesta.

## Aplicado (2026-11-30, sin commit)

- Ventana: mínimo 1200 × 660; proporciones de 3:2 a 3,8:1, fuera de eso bandas; menos de 1280 × 720 achica la interfaz (`window_rules.rs`, [[GUI_DESIGN]] §4.60).
- Game Access: una sola página con grilla de seis fichas (Preguntas frecuentes, Novedades, Soporte, Mi cuenta, Suscripción, Ayuda), según la maqueta de Seba; cada una abre sobre el humo (§4.59).
- Imágenes: las provee Seba (`apps/desktop/src/assets/revista/LEEME.md`).

Con estas reglas ya no hacen falta las pestañas para pantallas verticales ni los casos chicos de la tabla de abajo, y Game Access no usa el panel de subsecciones.

## Criterio

**Una interfaz de videojuego, no una página web** (Seba, 2026-11-30). Todos los menús de Configuración, ayuda y contenido informativo siguen **un mismo patrón**: panel de navegación con las subsecciones, contenido a la izquierda pegado a ese panel y con aire, y una imagen grande que completa la pantalla cuando sobra lugar.

Esto reemplaza la página-revista (todas las partes juntas, `GaMagazine`) y la tabla de columnas de General. El panel de subsecciones va **adentro de la página**, no en la barra principal ([[Navegación por tiras]]).

## Anatomía

```
| menú | subsecciones |  contenido (a la izquierda)   |        imagen          |
|      | > Juegos     |  Título                       |   anclada a la derecha |
|      |   Steam      |  fila: nombre ....... control |   fundida hacia la     |
|      |   IA         |  fila: nombre ....... control |   izquierda            |
|      |   Opciones   |  ayuda de la fila · teclas    |                        |
```

- **Panel de subsecciones**: siempre visible; la elegida resaltada. Solo el contenido se desplaza.
- **Contenido**: una columna de filas grandes; la fila entera recibe el foco. Texto de hasta 75 caracteres por línea.
- **Ayuda**: franja fija al pie del contenido con la explicación de la fila señalada y las teclas.
- **Mando y teclado**: arriba y abajo mueven; derecha o Enter entran; Esc o B vuelven; LB y RB cambian de subsección.
- **Overlay** solo para confirmaciones, asistentes (conectar la IA, activar PLUS), cuentas de Steam y la ficha de un juego.

## Adaptación a tamaños y proporciones

Medidas en píxeles lógicos (ya con la escala de Windows). La ventana abre maximizada; su mínimo declarado es 1200 × 800.

| Pantalla | Ejemplo | Subsecciones | Contenido | Imagen |
|---|---|---|---|---|
| Ultra ancho 32:9 | 5120 × 1440, 3840 × 1080 | lateral, 280 | 1040 (no crece) | todo el resto |
| Ancho 21:9 | 2293 × 960 | lateral, 280 | 1040 | ~900 |
| 16:9 grande | 2560 × 1392 (4K al 150 %) | lateral, 280 | 1040 | ~1170 |
| 16:9 | 1920 × 1080 | lateral, 280 | 960 | ~610 |
| Mediano | 1536 × 864 | lateral, 232 | ~880 | atenuada, detrás |
| Chico | 1280 × 800, 1200 × 800 | lateral, 232 | todo el resto | sin imagen |
| Alto o vertical (menos de 1,45:1) | 4:3, monitor girado | pestañas arriba | todo el ancho, con tope 1040 | sin imagen |

Reglas:

1. El contenido mide entre **640 y 1040**; nunca se estira para llenar.
2. La imagen depende del lugar que sobra: **560 o más**, entera; **240 a 560**, atenuada detrás; **menos de 240**, no está.
3. Con menos de 800 de alto: título y filas compactos, ayuda en una línea.
4. Las grillas (tarjetas de plan, carátulas) usan también el lugar de la imagen, hasta 2000.

## Subsecciones

| Sección | Subsecciones | Contenido | Imagen |
|---|---|---|---|
| Game Access · Novedades | Última versión · Anuncios · Versiones anteriores | texto | `novedades` (falta) |
| Game Access · Soporte | Cómo empezar · Preguntas frecuentes · Contacto | texto y formulario | `soporte` (falta) |
| Game Access · Suscripción | Mi plan · Mi cuenta | dos tarjetas de plan; formulario | las tarjetas; en Mi cuenta, `suscripcion` (falta) |
| Configuración · General | Juegos y descargas · Espacio y antivirus · Steam · IA · Control por IA · Opciones | filas de ajustes | `general` (falta) |
| Configuración · Apariencia | Colores · Menú · Escena · Carátulas | filas de ajustes | vista previa en vivo |
| Configuración · Control parental (apagado) | Presentación (abre el asistente) | texto | `control-parental` (está) |
| Configuración · Control parental (activo) | Juegos · Tiempo · Filtro · Soporte | grilla de carátulas; filas | la misma; en Juegos, no |
| Configuración · Plugins | por cada plugin: Estado · Fuentes · Buscar | filas y listas | `plugins` (falta) |

## Imágenes

Para completar un ultra ancho conviene generarlas en **21:9 (3360 × 1440)**, con lo importante en el 40 % de la derecha y en el 80 % central del alto, y la izquierda tranquila para el fundido. En pantallas menos anchas se recorta por la izquierda. Las que ya están (`control-parental`, `perfil-gustos`, 4:3) sirven hasta 16:9; en 32:9 dejan un tramo fundido vacío. Al aprobar, actualizar `apps/desktop/src/assets/revista/LEEME.md`.

## Orden de trabajo

1. Plantilla única en `components/ga` (panel, contenido, ayuda, imagen) con las medidas en `templates/base.css`. Se prueba en 5120 × 1440, 3440 × 1440, 2560 × 1440, 1920 × 1080 y 1200 × 800.
2. Game Access.
3. Configuración · General.
4. Plugins y Apariencia.
5. Control parental.

## Vistos al relevar (2026-11-30)

- Apariencia › Paletas armadas: las seis muestras se ven vacías.
- Apariencia: dos barras de desplazamiento a la vez.
- General: las filas «Steam» y «Excepción del antivirus» se ven sin control en la instancia de prueba.
- El mínimo de la ventana (800 de alto) no entra en una pantalla de 1920 × 1080 al 150 % (1280 × 720): sin probar.
- `templates/flavor.test.ts`: dos pruebas fallan porque `--ga-scene-title-w` y `--ga-tools-key-shadow` no están en las plantillas (tampoco en el último commit).

## Por decidir

- Panel de subsecciones al costado (propuesta) o arriba.
- Imágenes nuevas en 21:9.
