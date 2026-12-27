"""Miniaturas de mesa y piezas de la librería arcana (prototipos RPG). Con el motor de ComfyUI encendido:
    python tools/collection-art/miniatures.py [nombre ...]
"""
import random
import sys
from pathlib import Path

from generate import download, export, run, workflow

OUT = Path(__file__).parents[2] / "examples" / "colecciones-libreria" / "art"

MINI = ("Painted tabletop wargame miniature figurine of {}, standing still on a round black plastic base, whole figure and base visible, "
        "front three quarter view, studio product photo, hand painted resin, isolated on white background")
HEROES = {
    "mini-elden": "a lone tarnished knight in a hooded tattered cloak and dark golden armor holding a straight sword",
    "mini-bg3": "a half elf cleric woman with black braided hair, silver circlet, dark scale armor, mace and shield",
    "mini-witcher": "a white haired monster hunter with a scar over one eye, two swords on his back, dark leather armor, wolf medallion",
    "mini-skyrim": "a nordic warrior with a horned iron helmet, fur armor, round shield and sword",
    "mini-souls": "an ashen knight in battered charred armor with a torn cape, holding a longsword and kite shield",
    "mini-divinity": "a red lizardfolk sorcerer in ornate robes holding a glowing green staff",
    "mini-solasta": "a young paladin woman in white and blue plate armor with a glowing longsword and tower shield",
    "mini-clair": "a dark haired expedition fighter in a belle epoque black and gold uniform coat with a long slender sword, one mechanical arm",
    "mini-dogma": "a rugged adventurer with a red sash, leather and steel armor, greatsword on the shoulder",
    "mini-kcd": "a fifteenth century bohemian man at arms with a gambeson, kettle helmet and longsword, historically accurate",
    "mini-pathfinder": "a crusader angel knight woman with golden armor and feathered wings holding a spear",
}

BOOKEND = ("Heavy antique bronze bookend sculpture, {}, attached to a tall perfectly flat vertical metal plate on its {} side and a flat rectangular base plate, "
           "L shaped bookend, straight side view, dark patina with polished highlights, isolated on white background")

# nombre: (ancho, alto, se recorta, prompt)
PIECES = {name: (704, 1024, True, MINI.format(text)) for name, text in HEROES.items()}
PIECES.update({
    "sujeta-heroe": (896, 1152, True, BOOKEND.format("a statuette of a kneeling armored knight leaning with his back against the plate", "right")),
    "sujeta-monstruo": (896, 1152, True, BOOKEND.format("a statuette of a crouching winged demon dragon leaning against the plate", "left")),
    "mueble": (1792, 1024, True, "Wide antique arcane wooden cabinet, one single large deep empty open compartment in the middle, thick carved side columns, thick bottom ledge, "
               "ornate carved crest with an all seeing eye and crescent moons on top, gothic occult carvings, brass fittings, perfectly straight front view, isolated on white background"),
    "pared": (1792, 1024, False, "Dim secret arcane library room, dark stone wall with towering old bookshelves in shadow, hanging scrolls, faint blue magic runes and candle light, "
              "empty center, cinematic matte painting, plain image without any writing"),
    "velas": (640, 768, True, "Cluster of melted wax candles with warm flames on a small brass tray with an old skull, front view, isolated on white background"),
})

if __name__ == "__main__":
    for name in sys.argv[1:] or PIECES:
        width, height, cut, prompt = PIECES[name]
        outputs = run(workflow(prompt, width, height, random.randrange(2**32), cut, f"colecciones/escena-rpg/{name}"))
        export(download(outputs["save_cut" if cut else "save"]["images"][0]), OUT / f"{name}.webp", cut, 1792)
        print(name, flush=True)
    from PIL import Image

    names = [n for n in PIECES if (OUT / f"{n}.webp").exists()]
    sheet = Image.new("RGB", (2000, 400 * ((len(names) + 5) // 6)), "#777")
    for index, name in enumerate(names):
        picture = Image.open(OUT / f"{name}.webp").convert("RGBA")
        picture.thumbnail((325, 390))
        sheet.paste(picture, (index % 6 * 333, index // 6 * 400), picture)
    sheet.save("C:/DEV/ComfyGenerations/colecciones/miniaturas.png")
