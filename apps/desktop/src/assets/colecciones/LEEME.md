# Imágenes que vienen con la aplicación

Todo lo que se deje acá **entra en el instalador** y aparece solo en el editor de colecciones (ventana de propiedades,
elemento Imagen → «De la aplicación»). No hay ninguna lista que mantener. El usuario puede elegir además sus propios archivos.

```
assets/colecciones/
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
