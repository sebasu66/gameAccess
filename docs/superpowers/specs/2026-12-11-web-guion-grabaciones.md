# Guion de grabaciones para la web de Game Access

Para quien grabe (ChatGPT con control de la computadora, sobre la **app instalada de Seba**, que tiene juegos reales). Cada grabación es un clip corto. La web los muestra uno por sección, bajando la página, con un panel semitransparente al lado que explica lo que se ve.

## Reglas para todos los clips

- **Qué se graba:** solo la ventana de Game Access, con su marco. Nada del escritorio.
- **Proporción:** 16:10 (por ejemplo 1920×1200 o 1600×1000). Si la ventana no da, ajustarla antes de grabar; no estirar.
- **Formato:** MP4 H.264, 30 fps, **sin audio**, sin compresión exagerada.
- **Idioma de la app:** español.
- **Cursor visible.** Moverlo **despacio y con intención**, sin temblar. Pausa de medio segundo antes y después de cada clic, para que se note.
- **Duración:** 8 a 15 segundos por clip, sin cortes bruscos. Que empiece y termine con la pantalla estable (un cuadro limpio sirve de portada).
- **Nada personal:** no mostrar nombres de cuentas de Steam, correos, rutas con el nombre de usuario de Windows ni claves. Si aparece algo, elegir otra pantalla, ocultarlo o repetir el clip.
- **Sin descargas:** no mostrar descargas en curso ni la pantalla de descargas (eso lo trae el complemento).
- **Entregables por clip:**
  1. el archivo con el nombre indicado;
  2. un archivo `.json` con el mismo nombre que anote el **instante (en segundos) y la posición (x, y en píxeles del video)** de cada clic importante (por ejemplo `{"clics":[{"t":2.1,"x":34,"y":268}]}`). Con eso la web dibuja el circulito de clic en el lugar exacto.
- Si algo no existe como se describe, no inventar: grabar lo más parecido y avisar qué cambió.

---

## Bloque 1: Descubrimiento

Mostrar la tienda como la usa una persona. Incluye la asistencia por inteligencia artificial, porque no es una función menor.

**1a. `d1-tienda-navegacion`** (12 s)
Hacer clic en el ícono de la tienda de la columna de navegación de la izquierda. Esperar a que carguen los resultados y mostrar el efecto de carga. Bajar un poco la lista de juegos con la rueda del mouse y pasar el cursor por tres o cuatro tarjetas (se ve su efecto al pasar).

**1b. `d1-tienda-cubitos`** (12 s)
Abrir los ajustes, cambiar la animación de carga a la de **cubitos**, volver a la tienda y recargar los resultados para que se vea la transición de cubitos.

**1c. `d1-tienda-busqueda`** (10 s)
Hacer clic en el buscador, escribir una búsqueda corta y real (por ejemplo «souls»), ver cómo cambian los resultados.

**1d. `d1-tienda-megusta`** (10 s)
Elegir un juego muy valorado (por ejemplo un clásico aclamado) y marcarlo con **«me gusta»**. Dejar visible el aviso que aparece arriba.

**1e. `d1-tienda-nomegusta`** (12 s)
Elegir un juego de **otro género, con muy mala crítica** (que se note que es distinto del anterior), y marcarlo con **«no me gusta»**. Dejar visible el aviso de la app que dice que está mejorando las recomendaciones y la animación que hace la tienda al revisar.

**1f. `d1-detalle-juego`** (12 s)
Abrir el detalle de un juego: se ven la portada, la información y los botones. Bajar un poco para ver más secciones, luego volver.

**1g. `d1-asistencia-ia`** (15 s)
Mostrar la asistencia por inteligencia artificial: abrir el lugar desde donde se le habla (o se le pide algo), pedirle un juego («algo tranquilo para jugar con mi hijo») y mostrar que responde y sugiere. Si la app tiene un perfil de gustos, mostrarlo también.

---

## Bloque 2: Jugar y sus colecciones

Cada colección en su propio clip, **rápido** (8 a 10 s). Se debe ver lo que la hace distinta: las transiciones al abrirla y los efectos al pasar el cursor.

- **`j1-coleccion-grilla`**
- **`j2-coleccion-mazos`**
- **`j3-coleccion-colmena`**
- **`j4-coleccion-carreras`** (la nueva de juegos de autos)
- **`j5-coleccion-miniaturas`**
- **`j6-coleccion-biblioteca`**
- **`j7-coleccion-doble-dial`** (la Rocola con los dos diales)

Para cada una: entrar desde «Jugar», esperar a que se arme, pasar el cursor por tres o cuatro juegos, cambiar un dial o una opción si la colección la tiene, y mostrar la salida hacia la lista. Es importante que tengan **muchos juegos cargados**: la app instalada de Seba tiene más que la de demostración.

---

## Bloque 3: Administrar y espacio

**`a1-juegos-instalados`** (12 s)
Abrir el inventario: la tabla de juegos instalados con nombre, estado, carpeta, tamaño y fuente. Ordenar por tamaño y filtrar una vez con los botones de arriba. (Ocultar o evitar las cuentas de Steam.)

**`a2-espacio-discos`** (12 s)
Abrir la pantalla de espacio y discos: ver el espacio libre de cada disco.

**`a3-mover-juego`** (15 s)
Mover un juego de un disco a otro: iniciar el movimiento, mostrar el progreso y el resultado. Si el movimiento tarda mucho, grabarlo por partes y avisar cuánto se acortó.

**`a4-elegir-instalador-descarga`** (10 s)
Mostrar cómo se elige cuál disco o carpeta será el de **instalación y descarga**.

---

## Bloque 4: Control parental (último)

**`p1-control-parental`** (15 s)
Abrir Configuración → Control parental. Mostrar la pantalla de bienvenida («¿Tenés niños en casa?»), recorrer sus tres opciones y entrar en el control de tiempo (horas por día y horarios permitidos). No hace falta terminar la configuración.

---

## Después de grabar

Dejar todo en una carpeta con los nombres indicados (`.mp4` y `.json`) y avisar cualquier cambio de pantalla, juego o nombre. Con eso se arma el recorrido de la web, bloque por bloque.
