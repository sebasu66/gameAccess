"""Figuras genéricas de la vista de miniaturas, para los juegos que no tienen la suya. Con el motor de ComfyUI encendido."""
import glob
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

from generate import download, export, run, workflow
from miniatures import MINI

OUT = Path(__file__).parents[2] / "apps/desktop/src/assets/arco"
GENERIC = {
    "mini-generica-1": "an unnamed human warrior in plain steel armor with a brown cloak, sword held upright at his side and round shield",
    "mini-generica-2": "an unnamed old wizard with a grey beard, dark blue robes and a wooden staff",
    "mini-generica-3": "an unnamed hooded ranger woman in green leather armor holding a longbow",
    "mini-generica-4": "an unnamed stout dwarf fighter with a braided red beard and a two handed war axe",
}
OUT.mkdir(parents=True, exist_ok=True)
for name, text in GENERIC.items():
    outputs = run(workflow(MINI.format(text), 704, 1024, random.randrange(2**32), True, f"colecciones/escena-rpg/{name}"))
    download(outputs["save_cut"]["images"][0])
    # La base negra que el recorte se come se recupera del original (como en fix_bases.py).
    raw = "C:/DEV/ComfyGenerations/colecciones/escena-rpg"
    original = Image.open(sorted(glob.glob(f"{raw}/{name}-original_*.png"))[-1]).convert("RGB")
    cut = Image.open(sorted(glob.glob(f"{raw}/{name}-recorte_*.png"))[-1]).convert("RGBA")
    dark = original.convert("L").point(lambda v: 255 if v < 75 else 0)
    dark.paste(0, (0, 0, dark.width, int(dark.height * .7)))
    result = original.convert("RGBA")
    result.putalpha(ImageChops.lighter(cut.getchannel("A"), dark.filter(ImageFilter.MedianFilter(5))))
    export(result, OUT / f"{name}.webp", True, 900)
    print(name, flush=True)
