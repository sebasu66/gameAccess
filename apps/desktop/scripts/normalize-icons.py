"""Normaliza el set de iconos de Game Access a un lienzo cuadrado único.

Los dibujos vienen de la generación con tamaños distintos (de 117 a 312 px) y con márgenes
distintos, así que uno al lado del otro se ven de pesos diferentes. Este script, una sola vez:

  1. mide el dibujo IGNORANDO lo transparente y las motas sueltas (ver `real_box`),
  2. lo escala para que su lado mayor mida CONTENT px,
  3. lo centra en un lienzo de CANVAS x CANVAS transparente.

Así todos ocupan lo mismo ópticamente y el componente (components/ga/GaIcon.tsx) no tiene que
medir nada en tiempo de render.

Uso:  python scripts/normalize-icons.py <carpeta de origen>
      (sin argumento, vuelve a normalizar lo que ya está en src/assets/icons)
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

CANVAS = 128
"""El lienzo de salida, en píxeles: alcanza para dibujar a 64 px en pantallas de alta densidad."""
CONTENT = 112
"""Cuánto ocupa el dibujo dentro de ese lienzo; el resto es el aire que lo separa de su borde."""

here = Path(__file__).resolve().parent
target = here.parent / "src" / "assets" / "icons"
source = Path(sys.argv[1]) if len(sys.argv) > 1 else target


def real_box(alpha: "np.ndarray") -> tuple[int, int, int, int]:
    """La caja del dibujo de verdad.

    No alcanza con `getbbox()`: varios PNG del set traen una mota casi invisible lejos del dibujo (restos de
    la generación), y esa mota agranda la caja, con lo que el icono se achica y queda descentrado —«cerrar»
    salía como un rectángulo ancho en vez de una X cuadrada (Seba, 2026-11-19)—.

    Entonces: primero el núcleo, la caja que contiene el 99,75 % de la tinta en cada eje; después se ensancha
    un 12 % y se toma ahí la caja de todo lo que se ve. Así una punta fina del dibujo entra y una mota lejana
    queda afuera.
    """
    ink = alpha.astype(np.float32)
    total = ink.sum()
    def core(axis: int) -> tuple[int, int]:
        profile = ink.sum(axis=axis)
        walk = np.cumsum(profile)
        low = int(np.searchsorted(walk, total * 0.0025))
        high = int(np.searchsorted(walk, total * 0.9975))
        return low, min(high + 1, len(profile))
    x0, x1 = core(0)
    y0, y1 = core(1)
    grow_x, grow_y = (x1 - x0) * 0.12, (y1 - y0) * 0.12
    window = np.zeros_like(alpha, dtype=bool)
    window[max(0, int(y0 - grow_y)):int(y1 + grow_y), max(0, int(x0 - grow_x)):int(x1 + grow_x)] = True
    seen = (alpha > 16) & window
    ys, xs = np.where(seen)
    if not len(xs):
        return 0, 0, alpha.shape[1], alpha.shape[0]
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def normalize(path: Path, into: Path) -> tuple[int, int]:
    image = Image.open(path).convert("RGBA")
    image = image.crop(real_box(np.array(image)[:, :, 3]))
    scale = CONTENT / max(image.width, image.height)
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    image = image.resize(size, Image.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.paste(image, ((CANVAS - size[0]) // 2, (CANVAS - size[1]) // 2))
    canvas.save(into, "PNG", optimize=True)
    return size


def main() -> None:
    target.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in source.iterdir() if p.suffix.lower() == ".png")
    if not files:
        raise SystemExit(f"No hay PNG en {source}")
    total = 0
    for path in files:
        normalize(path, target / path.name)
        total += (target / path.name).stat().st_size
    print(f"{len(files)} iconos a {CANVAS}x{CANVAS} (dibujo de {CONTENT} px) en {target}")
    print(f"peso total: {total / 1024:.0f} KB, promedio {total / len(files) / 1024:.1f} KB")


if __name__ == "__main__":
    main()
