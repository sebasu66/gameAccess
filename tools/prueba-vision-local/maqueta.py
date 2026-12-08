"""Las maquetas: la misma distribucion que la vista real, con lo ocupado como cajas planas.

La idea es de Seba (vault/Prueba de vision local.md): el modelo no mira la pantalla real --que trae texto, bordes,
sombras y arte de fondo que distraen-- sino una maqueta con la misma geometria. Lo que se pregunta es geometrico.

De acá sale tambien la colocacion que usa `medir.py`, para que lo que se mide y lo que ve el modelo sean lo mismo.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from geometria import Hueco

FONDO = (128, 128, 128)
OCUPADO = (72, 72, 72)
BORDE_LAMINA = (40, 40, 40)
NUMERO = (245, 245, 245)


@dataclass
class Colocada:
    """La imagen puesta en el hueco: el lienzo, donde cayo, y que parte de la imagen quedo a la vista."""

    lienzo: Image.Image
    #: Mascara del hueco donde de verdad se ven pixeles de la imagen (255 visible).
    visible: Image.Image
    #: Mascara del hueco que la imagen podria cubrir (el recorte de la vista), para medir el vacio.
    hueco: Image.Image
    #: La imagen escalada entera, antes de que el lienzo y el recorte se coman lo que sobra.
    escalada: "Image.Image"
    #: Que parte de la imagen escalada se ve, **en coordenadas de la imagen**: lo que el lienzo recorta no existe
    #: dentro del lienzo, asi que medirlo ahi daria siempre cero (de ahi sale `detalle_perdido`).
    visible_en_imagen: "Image.Image"
    #: La imagen escalada y puesta en su lugar, sin recortar todavia: lo que `medir.py` necesita para comparar.
    capa: "Image.Image"
    #: Donde cae la imagen escalada, recortada o no (255 = hay pixel de la imagen).
    donde: "Image.Image"
    #: La caja de la imagen escalada dentro del lienzo (x, y, ancho, alto), antes de recortar.
    puesta: tuple[float, float, float, float]
    #: Que parte de la imagen original queda a la vista (0..1), por recorte de la vista.
    visto_de_la_imagen: float


def _mascara_hueco(h: Hueco, tam: tuple[int, int]) -> Image.Image:
    m = Image.new("L", tam, 0)
    d = ImageDraw.Draw(m)
    if h.recorte:
        d.polygon([(round(x), round(y)) for x, y in h.recorte], fill=255)
    else:
        x, y, w, al = h.caja
        d.rectangle((round(x), round(y), round(x + w) - 1, round(y + al) - 1), fill=255)
    return m


def colocar(imagen: Image.Image, h: Hueco) -> Colocada:
    """Pone la imagen en el hueco exactamente como lo haria la vista: `meet` deja hueco, `cover` recorta."""
    imagen = imagen.convert("RGB")
    cx, cy, cw, ch = h.caja
    iw, ih = imagen.size
    lienzo_alto = h.alto
    if h.ajuste == "meet":
        escala = min(cw / iw, ch / ih)
    else:
        escala = max(cw / iw, ch / ih)
        if h.alto_variable and iw / ih > cw / ch:
            # La ficha: una imagen mas apaisada que el hueco llena el ancho y el hueco se encoge; no se recorta.
            escala = cw / iw
            lienzo_alto = round(ih * escala)
    nw, nh = max(1, round(iw * escala)), max(1, round(ih * escala))
    px = cx + (cw - nw) / 2 if h.anclaje[0] == "centro" else cx
    py = cy if h.anclaje[1] == "arriba" else cy + (min(ch, lienzo_alto) - nh) / 2
    tam = (h.ancho, lienzo_alto)
    lienzo = Image.new("RGB", tam, FONDO)
    puesta = imagen.resize((nw, nh), Image.LANCZOS)
    capa = Image.new("RGB", tam, FONDO)
    capa.paste(puesta, (round(px), round(py)))
    donde = Image.new("L", tam, 0)
    ImageDraw.Draw(donde).rectangle((round(px), round(py), round(px) + nw - 1, round(py) + nh - 1), fill=255)
    hueco_m = _mascara_hueco(h, tam)
    visible = Image.composite(donde, Image.new("L", tam, 0), hueco_m)
    lienzo.paste(capa, (0, 0), visible)
    # Lo mismo visto desde la imagen: el hueco corrido a su sistema de coordenadas.
    en_imagen = Image.new("L", (nw, nh), 0)
    en_imagen.paste(hueco_m, (-round(px), -round(py)))
    pixeles_imagen = nw * nh
    a_la_vista = sum(1 for v in en_imagen.getdata() if v)
    return Colocada(lienzo=lienzo, visible=visible, hueco=hueco_m, escalada=puesta,
                    visible_en_imagen=en_imagen, capa=capa, donde=donde, puesta=(px, py, nw, nh),
                    visto_de_la_imagen=a_la_vista / pixeles_imagen if pixeles_imagen else 0.0)


def _color_bordes(imagen: Image.Image, lado: int = 24, banda: int = 3) -> tuple[tuple[int, int, int], tuple[int, int, int]]:
    """El color de los costados, con el mismo truco que `edgeColours.ts`: achicar a una grilla chica y promediar."""
    chica = imagen.convert("RGB").resize((lado, lado), Image.LANCZOS)
    px = chica.load()
    def promedio(desde: int) -> tuple[int, int, int]:
        r = g = b = 0
        for x in range(desde, desde + banda):
            for y in range(lado):
                pr, pg, pb = px[x, y]
                r += pr; g += pg; b += pb
        n = banda * lado
        return (r // n, g // n, b // n)
    return promedio(0), promedio(lado - banda)


def lamina(imagen: Image.Image, h: Hueco, *, rellenar_bordes: bool = True, con_ocupado: bool = True) -> Image.Image:
    """Una candidata en su hueco: fondo gris, la imagen como la pondria la vista, y lo ocupado en cajas planas."""
    puesta = colocar(imagen, h)
    lienzo = puesta.lienzo
    if rellenar_bordes and h.ajuste == "meet":
        # Lo que sobra al costado se rellena con el color de los bordes de la propia imagen (edgeColours.ts).
        izq, der = _color_bordes(imagen)
        relleno = Image.new("RGB", lienzo.size, FONDO)
        d = ImageDraw.Draw(relleno)
        for x in range(lienzo.size[0]):
            t = x / max(1, lienzo.size[0] - 1)
            d.line([(x, 0), (x, lienzo.size[1])],
                   fill=tuple(round(izq[i] + (der[i] - izq[i]) * t) for i in range(3)))
        vacio = Image.composite(Image.new("L", lienzo.size, 255), Image.new("L", lienzo.size, 0), puesta.hueco)
        vacio = Image.composite(Image.new("L", lienzo.size, 0), vacio, puesta.visible)
        lienzo = Image.composite(relleno, lienzo, vacio)
    if con_ocupado:
        d = ImageDraw.Draw(lienzo)
        for x, y, w, al in h.ocupado:
            d.rectangle((round(x), round(y), round(x + w), round(y + al)), fill=OCUPADO)
    return lienzo


def _fuente(tam: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for nombre in ("arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(nombre, tam)
        except OSError:
            continue
    return ImageFont.load_default()


def tira(laminas: list[Image.Image], *, separacion: int = 16, alto_numero: int = 34) -> Image.Image:
    """Una sola lamina con todas las candidatas, del mismo tamano, en fila y numeradas 1, 2, 3...

    Del mismo tamano a proposito: si una se viera mas grande que otra, el modelo elegiria por tamano.
    """
    alto = max(l.size[1] for l in laminas)
    ancho = max(l.size[0] for l in laminas)
    total = ancho * len(laminas) + separacion * (len(laminas) + 1)
    salida = Image.new("RGB", (total, alto + alto_numero + separacion * 2), BORDE_LAMINA)
    d = ImageDraw.Draw(salida)
    fuente = _fuente(alto_numero - 6)
    for i, l in enumerate(laminas):
        x = separacion + i * (ancho + separacion)
        marco = Image.new("RGB", (ancho, alto), FONDO)
        marco.paste(l, ((ancho - l.size[0]) // 2, (alto - l.size[1]) // 2))
        salida.paste(marco, (x, separacion + alto_numero))
        texto = str(i + 1)
        caja = d.textbbox((0, 0), texto, font=fuente)
        d.text((x + (ancho - (caja[2] - caja[0])) / 2, separacion / 2), texto, font=fuente, fill=NUMERO)
    return salida


if __name__ == "__main__":
    import sys
    from geometria import HUECOS
    origen = Path(sys.argv[1])
    destino = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("salida")
    destino.mkdir(parents=True, exist_ok=True)
    img = Image.open(origen)
    for nombre, hacer in HUECOS.items():
        lamina(img, hacer()).save(destino / f"{origen.stem}-{nombre}.png")
        print(destino / f"{origen.stem}-{nombre}.png")
