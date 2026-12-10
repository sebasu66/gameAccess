"""Hojas de contacto para revisar el pack: python tools/collection-art/sheet.py salida.png estilo [estilo ...]

Una fila por estilo; el damero deja ver la transparencia de los recortes.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).parents[2] / "apps" / "desktop" / "biblioteca-imagenes"
CELLS = [("personajes/heroe", 150), ("personajes/heroe-2", 150), ("personajes/antagonista", 150),
         ("personajes/antagonista-2", 150), ("fondos/banner", 360), ("fondos/columna", 110),
         ("fondos/grilla", 230), ("iconos/emblema", 150), ("varios/titulo", 280)]
HEIGHT = 220


def main() -> None:
    output, styles = sys.argv[1], sys.argv[2:]
    sheet = Image.new("RGB", (sum(w + 6 for _, w in CELLS), (HEIGHT + 20) * len(styles)), "#202020")
    draw = ImageDraw.Draw(sheet)
    for row, style in enumerate(styles):
        top = row * (HEIGHT + 20)
        draw.text((4, top + 4), style, fill="white")
        left = 0
        for name, width in CELLS:
            tile = Image.new("RGB", (width, HEIGHT), "#555555")
            checker = ImageDraw.Draw(tile)
            for x in range(0, width, 16):
                for y in range(0, HEIGHT, 16):
                    if (x + y) // 16 % 2:
                        checker.rectangle([x, y, x + 15, y + 15], fill="#777777")
            path = ASSETS / style / f"{name}.webp"
            if path.exists():
                picture = Image.open(path).convert("RGBA")
                picture.thumbnail((width, HEIGHT), Image.LANCZOS)
                tile.paste(picture, ((width - picture.width) // 2, (HEIGHT - picture.height) // 2), picture)
            sheet.paste(tile, (left, top + 20))
            left += width + 6
    sheet.save(output)


if __name__ == "__main__":
    main()
