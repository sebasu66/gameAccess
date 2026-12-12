"""Lo que se puede medir, se mide y no se pregunta (vault/Prueba de vision local.md).

Para cada candidata y cada hueco se calculan cinco cosas, con el mismo truco que `edgeColours.ts` --achicar la
imagen a una grilla chica y mirar los pixeles-- y con la colocacion exacta de `maqueta.py`:

  recorte          cuanto de la imagen se come el hueco (el hexagono recorta las esquinas; la ficha recorta arriba
                   y abajo). No es lo mismo perder cielo que perder la cara del personaje, asi que ademas:
  detalle_perdido  que parte del **detalle** de la imagen (los bordes, que es donde esta lo cargado) queda afuera.
                   Esta es la medida que de verdad dice "lo cortaron".
  vacio            que parte del hueco queda sin imagen y hay que rellenar con el color del borde.
  luz_franja       cuanta luz tiene la imagen justo donde va el nombre del juego: si es clara, el texto blanco no
                   se lee. Solo en la colmena, que es donde hay franja.
  descentrado      cuanto se corre el centro del detalle respecto del centro del hueco.

Con eso se descartan solas las candidatas malas. **El modelo entra para el empate y para "¿trae titulo?"**.
"""
from __future__ import annotations

import json
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

from PIL import Image, ImageFilter

from geometria import HUECOS, Hueco
from maqueta import colocar

#: Umbrales de descarte. Son de sentido comun y estan escritos acá para poder discutirlos, no escondidos en el codigo.
UMBRALES = {
    "detalle_perdido": 0.22,   # se va mas de un quinto de lo cargado de la imagen: la cortaron
    "vacio": 0.20,             # mas de un quinto del hueco a relleno plano: se nota el parche
    "luz_franja": 0.62,        # tan clara abajo que el nombre en blanco no se lee
}


@dataclass
class Medida:
    fuente: str
    archivo: str
    proporcion: float
    recorte: float
    detalle_perdido: float
    vacio: float
    luz_franja: float | None
    descentrado: float
    descartada: bool
    por_que: list[str]


def _detalle(capa: Image.Image) -> Image.Image:
    """Mapa de lo cargado: los bordes de la imagen. Donde hay bordes hay dibujo; donde no, hay cielo o fondo."""
    gris = capa.convert("L")
    return gris.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(2))


def _suma(valores: Image.Image, mascara: Image.Image) -> float:
    v = valores.load()
    m = mascara.load()
    total = 0.0
    w, h = valores.size
    for y in range(h):
        for x in range(w):
            if m[x, y]:
                total += v[x, y]
    return total


def _centroide(valores: Image.Image, mascara: Image.Image) -> tuple[float, float, float]:
    v = valores.load()
    m = mascara.load()
    sx = sy = st = 0.0
    w, h = valores.size
    for y in range(h):
        for x in range(w):
            if m[x, y]:
                p = v[x, y]
                sx += x * p; sy += y * p; st += p
    if st <= 0:
        return (w / 2, h / 2, 0.0)
    return (sx / st, sy / st, st)


def medir(imagen: Image.Image, h: Hueco) -> dict:
    puesta = colocar(imagen, h)

    # El detalle que se pierde se mide **en la imagen**, no en el lienzo: lo que el lienzo recorta ahi ya no existe.
    det_img = _detalle(puesta.escalada)
    escala_i = 160 / max(det_img.size)
    chico_i = (max(1, round(det_img.size[0] * escala_i)), max(1, round(det_img.size[1] * escala_i)))
    di_ch = det_img.resize(chico_i, Image.BILINEAR)
    vi_ch = puesta.visible_en_imagen.resize(chico_i, Image.BILINEAR).point(lambda v: 255 if v > 127 else 0)
    todo = Image.new("L", chico_i, 255)
    total = _suma(di_ch, todo)
    dentro = _suma(di_ch, vi_ch)
    detalle_perdido = 0.0 if total <= 0 else max(0.0, 1 - dentro / total)

    # El vacio y el descentrado se miden en el lienzo, que es donde esta el hueco.
    detalle = _detalle(puesta.capa)
    escala = 160 / max(detalle.size)
    chico = (max(1, round(detalle.size[0] * escala)), max(1, round(detalle.size[1] * escala)))
    d_ch = detalle.resize(chico, Image.BILINEAR)
    vis_ch = puesta.visible.resize(chico, Image.BILINEAR).point(lambda v: 255 if v > 127 else 0)
    hue_ch = puesta.hueco.resize(chico, Image.BILINEAR).point(lambda v: 255 if v > 127 else 0)

    area_hueco = sum(1 for p in hue_ch.getdata() if p)
    area_imagen_en_hueco = sum(1 for p in vis_ch.getdata() if p)
    vacio = 0.0 if not area_hueco else max(0.0, 1 - area_imagen_en_hueco / area_hueco)

    cx, cy, _ = _centroide(d_ch, vis_ch)
    hx, hy, _ = _centroide(Image.new("L", chico, 255), hue_ch)
    diagonal = (chico[0] ** 2 + chico[1] ** 2) ** 0.5
    descentrado = ((cx - hx) ** 2 + (cy - hy) ** 2) ** 0.5 / diagonal

    luz = None
    if h.ocupado:
        # La franja del nombre: cuanta luz tiene la imagen justo ahi (el nombre va en blanco sobre un humo oscuro).
        x, y, w, al = h.ocupado[0]
        caja = (max(0, round(x)), max(0, round(y)), min(puesta.lienzo.size[0], round(x + w)),
                min(puesta.lienzo.size[1], round(y + al)))
        if caja[2] > caja[0] and caja[3] > caja[1]:
            trozo = puesta.lienzo.convert("L").crop(caja)
            mascara = puesta.visible.crop(caja)
            pix = sum(1 for p in mascara.getdata() if p)
            luz = (_suma(trozo, mascara) / pix / 255) if pix else 0.0

    por_que = []
    if detalle_perdido > UMBRALES["detalle_perdido"]:
        por_que.append(f"el hueco se come el {detalle_perdido:.0%} de lo cargado de la imagen")
    if vacio > UMBRALES["vacio"]:
        por_que.append(f"deja el {vacio:.0%} del hueco a relleno plano")
    if luz is not None and luz > UMBRALES["luz_franja"]:
        por_que.append(f"donde va el nombre la imagen esta clara ({luz:.0%}): el texto no se lee")
    return {
        "proporcion": round(imagen.size[0] / imagen.size[1], 3),
        "recorte": round(1 - puesta.visto_de_la_imagen, 4),
        "detalle_perdido": round(detalle_perdido, 4),
        "vacio": round(vacio, 4),
        "luz_franja": None if luz is None else round(luz, 4),
        "descentrado": round(descentrado, 4),
        "descartada": bool(por_que),
        "por_que": por_que,
    }


def main(juegos: Path = Path("juegos.json"), salida: Path = Path("medidas.json")) -> None:
    datos = json.loads(juegos.read_text(encoding="utf-8"))
    base = Path(__file__).resolve().parent
    resultado = {"umbrales": UMBRALES, "juegos": []}
    for juego in datos["juegos"]:
        fila = {"app_id": juego["app_id"], "nombre": juego["nombre"], "huecos": {}}
        for nombre, hacer in HUECOS.items():
            h = hacer()
            medidas = []
            for c in juego["candidatas"]:
                img = Image.open(base / c["archivo"])
                m = medir(img, h)
                m.update(fuente=c["fuente"], archivo=c["archivo"])
                medidas.append(m)
            quedan = [m for m in medidas if not m["descartada"]]
            fila["huecos"][nombre] = {"candidatas": medidas,
                                      "quedan": [m["fuente"] for m in quedan],
                                      "empate": len(quedan)}
            print(f"{juego['nombre'][:30]:30s} {nombre:8s} {len(medidas)} candidatas -> quedan {len(quedan)}"
                  f" ({', '.join(m['fuente'] for m in quedan) or 'ninguna'})")
        resultado["juegos"].append(fila)
    salida.write_text(json.dumps(resultado, indent=2, ensure_ascii=False), encoding="utf-8")
    empates = {n: [j["huecos"][n]["empate"] for j in resultado["juegos"]] for n in HUECOS}
    print()
    for n, lista in empates.items():
        from collections import Counter
        print(f"{n}: empates por juego -> {dict(sorted(Counter(lista).items()))}"
              f" | promedio {sum(lista) / len(lista):.2f}")
    print("escrito", salida)


if __name__ == "__main__":
    main(*(Path(a) for a in sys.argv[1:3]) if len(sys.argv) > 2 else ())
