"""Laminas de agudeza: colores y formas basicas, para filtrar modelos antes de confiar en lo que eligen.

Un modelo que confunde amarillo con blanco no puede juzgar arte (vault/Prueba de vision local.md).
Se dibuja una sola figura por lamina, grande y centrada, sobre fondo gris neutro.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

FONDO = (128, 128, 128)
COLORES = {
    "rojo": (220, 30, 30), "verde": (30, 170, 60), "azul": (40, 70, 220),
    "amarillo": (240, 220, 40), "violeta": (140, 50, 190), "naranja": (240, 140, 20),
    "blanco": (250, 250, 250), "negro": (12, 12, 12),
}
FORMAS = ("circulo", "cuadrado", "triangulo", "cruz", "estrella")


def dibujar(forma: str, color: tuple[int, int, int], lado: int = 448) -> Image.Image:
    img = Image.new("RGB", (lado, lado), FONDO)
    d = ImageDraw.Draw(img)
    m = lado // 6
    caja = (m, m, lado - m, lado - m)
    if forma == "circulo":
        d.ellipse(caja, fill=color)
    elif forma == "cuadrado":
        d.rectangle(caja, fill=color)
    elif forma == "triangulo":
        d.polygon([(lado // 2, m), (lado - m, lado - m), (m, lado - m)], fill=color)
    elif forma == "cruz":
        g = lado // 7
        d.rectangle((lado // 2 - g, m, lado // 2 + g, lado - m), fill=color)
        d.rectangle((m, lado // 2 - g, lado - m, lado // 2 + g), fill=color)
    elif forma == "estrella":
        import math
        cx = cy = lado / 2
        r1, r2 = lado / 2 - m, (lado / 2 - m) * .42
        pts = []
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5
            r = r1 if i % 2 == 0 else r2
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        d.polygon(pts, fill=color)
    else:
        raise ValueError(forma)
    return img


# Las diez laminas de la prueba: cada forma una vez, cada color al menos una vez.
PRUEBA = [
    ("circulo", "rojo"), ("cuadrado", "amarillo"), ("triangulo", "azul"),
    ("cruz", "verde"), ("estrella", "violeta"), ("circulo", "naranja"),
    ("cuadrado", "blanco"), ("triangulo", "negro"), ("estrella", "amarillo"),
    ("cruz", "violeta"),
]


def main(destino: Path) -> None:
    destino.mkdir(parents=True, exist_ok=True)
    for i, (forma, color) in enumerate(PRUEBA, 1):
        ruta = destino / f"agudeza-{i:02d}-{forma}-{color}.png"
        dibujar(forma, COLORES[color]).save(ruta)
        print(ruta.name)


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "salida/agudeza"))
