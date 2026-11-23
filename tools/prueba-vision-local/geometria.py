"""Los dos huecos de la aplicacion, con sus medidas sacadas del codigo y no inventadas.

Si la geometria no coincide con la vista real, la respuesta del modelo no sirve para nada
(vault/Prueba de vision local.md). Cada numero de acá dice de donde sale.

HEXAGONO (apps/desktop/src/library-hive/LibraryHive.tsx)
  S = 100; W = sqrt(3) * S = 173,205; FACE = 0,88.
  `corners()` dibuja el hexagono con un vertice en el angulo 0, o sea **de punta al costado**: ancho 2*S*FACE = 176
  y alto sqrt(3)*S*FACE = 152,42 (proporcion 1,155).
  La caratula va en `x = cx - S*0,7`, `y = cy - W/2 + W*0,12`, `width = 1,4*S`, `height = W*0,84`, con
  `preserveAspectRatio="xMidYMin meet"`: entra entera dentro de esa caja, centrada al ancho y **apoyada arriba**.
  Lo que sobra al costado se rellena con el color de los bordes de la propia imagen (edgeColours.ts).
  Debajo, el nombre del juego: `rect` en `y = cy + W*0,4` de alto `W*0,54` (la franja de humo con el texto).

FICHA (apps/desktop/src/library-manager/GameDetail.tsx + library-manager/list-detail.css + templates/base.css)
  La columna del detalle mide `--ga-lm-detail-w: clamp(320px, 25%, 440px)`; se toma el medio, 380 px.
  `.lm-detail-art` se estira de borde a borde de la columna (margenes negativos de `--ga-space-2`).
  `.lm-detail-art img.lm-detail-wide`: `width: 100%`, `max-height: --ga-lm-wide-max-h` = 150 px,
  `object-fit: cover`, `object-position: center center` → el hueco es de 380 x min(150, 380/proporcion) y la imagen
  **se recorta para llenarlo**, centrada.
  Nada tapa la imagen: el nombre, los botones y el texto van **debajo** (`.lm-detail-head` sigue a `.lm-detail-art`).
  Lo unico encima es un velo degradado al pie (`--ga-lm-cover-veil`) y un brillo al pasar el puntero.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

S = 100.0
W = math.sqrt(3) * S
FACE = 0.88


@dataclass(frozen=True)
class Hueco:
    """Un hueco de la aplicacion: la caja donde entra la imagen y como entra."""

    nombre: str
    #: Lienzo de la maqueta, en pixeles.
    ancho: int
    alto: int
    #: Caja de la imagen dentro del lienzo (x, y, ancho, alto).
    caja: tuple[float, float, float, float]
    #: "meet" = entra entera y deja hueco (hexagono); "cover" = llena y recorta (ficha).
    ajuste: str
    #: Donde se apoya: ("centro","arriba") para xMidYMin, ("centro","centro") para center center.
    anclaje: tuple[str, str]
    #: El recorte de la vista: los vertices del hexagono, o nada si es un rectangulo.
    recorte: tuple[tuple[float, float], ...] | None = None
    #: Lo que tapa la imagen o le queda pegado: cajas (x, y, ancho, alto) que se dibujan planas y sin texto.
    ocupado: tuple[tuple[float, float, float, float], ...] = field(default_factory=tuple)
    #: Si la caja de la imagen puede encogerse cuando la imagen es mas apaisada que el hueco (ficha).
    alto_variable: bool = False


def _hexagono(cx: float, cy: float, radio: float) -> tuple[tuple[float, float], ...]:
    """Los seis vertices como los calcula `corners()`: angulos 0, 60, ... (punta al costado)."""
    return tuple((cx + radio * math.cos(math.radians(60 * i)), cy + radio * math.sin(math.radians(60 * i)))
                 for i in range(6))


def hueco_colmena(escala: float = 2.0) -> Hueco:
    """El hexagono de un juego en la colmena, con la franja del nombre debajo.

    `escala` solo agranda el dibujo para que el modelo lo vea comodo; las proporciones son las del codigo.
    """
    radio = S * FACE
    # El lienzo: el hexagono entero mas la franja del nombre, con un margen chico.
    margen = 12.0
    ancho = 2 * radio + 2 * margen
    cx = ancho / 2
    cy = margen + radio * math.sqrt(3) / 2
    alto_franja = W * 0.54
    alto = cy + W * 0.4 + alto_franja + margen
    hex_pts = _hexagono(cx, cy, radio)
    caja = (cx - S * 0.7, cy - W / 2 + W * 0.12, 1.4 * S, W * 0.84)
    franja = (cx - S * 1.3, cy + W * 0.4, 2.6 * S, alto_franja)
    e = escala
    return Hueco(
        nombre="colmena",
        ancho=round(ancho * e), alto=round(alto * e),
        caja=tuple(v * e for v in caja),  # type: ignore[arg-type]
        ajuste="meet", anclaje=("centro", "arriba"),
        recorte=tuple((x * e, y * e) for x, y in hex_pts),
        ocupado=(tuple(v * e for v in franja),),  # type: ignore[arg-type]
    )


def hueco_ficha(escala: float = 1.0) -> Hueco:
    """El rectangulo apaisado de la ficha del Manager: llena el ancho y recorta."""
    ancho = 380.0
    alto = 150.0
    e = escala
    return Hueco(
        nombre="ficha",
        ancho=round(ancho * e), alto=round(alto * e),
        caja=(0.0, 0.0, ancho * e, alto * e),
        ajuste="cover", anclaje=("centro", "centro"),
        recorte=None,
        ocupado=(),  # nada la tapa: el nombre y los botones van debajo
        alto_variable=True,
    )


HUECOS = {"colmena": hueco_colmena, "ficha": hueco_ficha}

if __name__ == "__main__":
    for nombre, hacer in HUECOS.items():
        h = hacer()
        print(nombre, "lienzo", h.ancho, "x", h.alto, "caja", tuple(round(v, 2) for v in h.caja),
              "ajuste", h.ajuste, h.anclaje)
