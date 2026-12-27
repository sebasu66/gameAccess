"""Capas de una escena con profundidad (prototipo RPG). Con el motor de ComfyUI encendido:
    python tools/collection-art/scene_layers.py [capa ...]
"""
import random
import sys
from pathlib import Path

from generate import download, export, run, workflow

OUT = Path(__file__).parents[2] / "examples" / "colecciones-libreria" / "art"
STYLE = "dark medieval fantasy matte painting, warm sunset rim light"
# capa: (ancho, alto, se recorta, prompt)
LAYERS = {
    "cielo": (1792, 1024, False, f"Dramatic twilight sky with huge pale moon, layered storm clouds and orange horizon, sky only, plain image without any writing, {STYLE}"),
    "montanas": (1792, 768, True, f"Wide distant mountain range with a gothic castle on the highest peak, silhouette in blue haze, isolated on white background, {STYLE}"),
    "arco": (1536, 1024, True, f"Huge ruined gothic stone archway seen from the front, two tall broken pillars joined by an arch, wide empty opening, isolated on white background, {STYLE}"),
    "primer-plano": (1792, 640, True, f"Low dark foreground ridge of jagged rocks with broken swords, torn banners and dead grass, wide and flat, isolated on white background, {STYLE}"),
    "estante": (1792, 384, True, f"One single long thick carved dark wooden shelf plank with iron corner fittings, perfectly horizontal, straight front view, isolated on white background, {STYLE}"),
    "piso": (1792, 512, False, f"Flat empty stone flagstone floor seen in low perspective filling the whole image, warm torch light on worn grey stones, no walls, no horizon, no objects, plain image without any writing, {STYLE}"),
    "farol": (640, 1280, True, f"Hanging wrought iron lantern with a long chain and warm glowing flame, front view, isolated on white background, {STYLE}"),
}

for name in sys.argv[1:] or LAYERS:
    width, height, cut, prompt = LAYERS[name]
    outputs = run(workflow(prompt, width, height, random.randrange(2**32), cut, f"colecciones/escena-rpg/{name}"))
    export(download(outputs["save_cut" if cut else "save"]["images"][0]), OUT / f"{name}.webp", cut, 1792)
    print(name, flush=True)
