"""Recupera las bases negras que el recorte se come: sobre fondo blanco, lo oscuro del tercio de abajo es figura."""
import glob
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

from generate import export
from miniatures import HEROES, OUT

RAW = "C:/DEV/ComfyGenerations/colecciones/escena-rpg"

for name in HEROES:
    original = Image.open(sorted(glob.glob(f"{RAW}/{name}-original_*.png"))[-1]).convert("RGB")
    cut = Image.open(sorted(glob.glob(f"{RAW}/{name}-recorte_*.png"))[-1]).convert("RGBA")
    dark = original.convert("L").point(lambda v: 255 if v < 75 else 0)
    # Solo el tercio de abajo, y sin motas sueltas.
    dark.paste(0, (0, 0, dark.width, int(dark.height * .7)))
    dark = dark.filter(ImageFilter.MedianFilter(5))
    result = original.convert("RGBA")
    result.putalpha(ImageChops.lighter(cut.getchannel("A"), dark))
    export(result, Path(OUT) / f"{name}.webp", True, 900)
    print(name)
