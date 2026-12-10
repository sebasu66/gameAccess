"""Pone negro detrás de los huecos de las ventanas de las torres del arco (no toca el vano central ni el cielo de afuera)."""
from pathlib import Path

from PIL import Image, ImageFilter

ART = Path(__file__).resolve().parents[2] / "examples/colecciones-libreria/art"
# Cajas sobre arco.webp (1465x928), todas rodeadas de piedra.
WINDOWS = [(330, 195, 378, 310), (318, 392, 368, 486), (352, 58, 376, 88), (1134, 392, 1182, 486), (1134, 606, 1188, 806), (300, 606, 350, 806)]

arch = Image.open(ART / "arco.webp").convert("RGBA")
for box in WINDOWS:
    piece = arch.crop(box)
    black = Image.new("RGBA", piece.size, (0, 0, 0, 255))
    black.alpha_composite(piece)
    # El recorte dejó un filo claro alrededor de cada hueco: también va en negro.
    hole = piece.getchannel("A").point(lambda v: 255 if v < 200 else 0).filter(ImageFilter.MaxFilter(7))
    black.paste((0, 0, 0, 255), (0, 0), hole)
    arch.paste(black, box)
arch.save(ART / "arco-ventanas.webp", quality=92)

check = Image.new("RGBA", arch.size, (255, 0, 255, 255))
check.alpha_composite(arch)
check.convert("RGB").save("C:/Users/Lorita/AppData/Local/Temp/claude/s/546287019200/scratchpad/arco_check.png")
