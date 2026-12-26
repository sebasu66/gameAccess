# Biblioteca de imágenes para colecciones

Son archivos sueltos: se pueden reemplazar y se pueden agregar otros, y aparecen solos en el editor de colecciones.
En una PC instalada están en `%LOCALAPPDATA%\gameAccess\collections\library\` (el editor abre esa carpeta al cargar
una imagen). En el repositorio son `apps/desktop/biblioteca-imagenes/`: lo que se deje acá lo lleva el instalador,
y la aplicación copia a la carpeta del jugador lo que le falte, sin pisar lo que haya cambiado.

```
library/
  <juego de imágenes>/        un tema (carreras) o «generales» (sirve para cualquier colección)
    fondos/                   fondos de banner o de columna
    recortes/                 imágenes con transparencia (un auto, un piloto…)
    personajes/               figuras para las columnas izquierda y derecha (verticales, fondo transparente)
    iconos/                   iconos sueltos (cuadrados, fondo transparente)
    varios/                   cualquier otra imagen
    juegos/                   la imagen de cada franja de una carrera (solo se usa en esa plantilla)
```

- Formatos: `.webp` (preferido), `.png`, `.jpg`, `.avif`, `.svg`.
- El nombre del archivo es el nombre que se muestra: `dama-de-neon.webp` → «dama-de-neon». Sin tildes ni espacios.
- Peso: que cada imagen quede por debajo de ~300 KB; la colección guarda una referencia, no la imagen, así que no cuenta para su tope.
- En la colección se guarda `gallery:<juego>/<tipo>/<nombre>`: **cambiar el nombre o mover un archivo rompe las colecciones que lo usan**.
- Las figuras del panel lateral de las colecciones viejas siguen en `assets/personajes/` (ver `collections/characters.ts`).

## Pack por estilo

14 estilos con las mismas 9 piezas cada uno. `catalogo.json` dice qué referencias tiene cada estilo y a qué géneros sirve.
Se generan con `tools/collection-art/` (ver `docs/COLLECTION_ART_PACK.md`).

## Gráficos de las vistas de colecciones

Además de los estilos, van copias del arte que usa (o se generó para) cada vista, aunque hoy no se use en una colección:
`generos/` (íconos y fondos por género), `rocola/`, `arco/`, `estante/` y `portadas/` (tapas inventadas y escenas).
