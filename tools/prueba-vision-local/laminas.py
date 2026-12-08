"""Las laminas de cada juego: una por candidata, y una sola con todas numeradas en fila.

Se arman dos juegos de laminas por hueco:
  todas/     las candidatas que existen, sin filtrar: para preguntarle al modelo lo mismo que ve Seba.
  quedan/    solo las que sobreviven a lo que se puede medir (`medir.py`): para ver si el filtro le hace el
             trabajo facil al modelo.
Y el orden de las candidatas se **baraja con una semilla por juego**, porque la prueba de agudeza mostro que los
modelos chicos tienden a contestar la ultima opcion de la lista. En el JSON queda el orden usado, para poder
traducir el numero que contesta el modelo a la candidata de verdad.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

from PIL import Image

from geometria import hueco_colmena, hueco_ficha
from maqueta import lamina, tira

BASE = Path(__file__).resolve().parent
#: La colmena se dibuja a escala 1,5 (la geometria es la misma; solo entra mejor en una fila de cuatro).
HUECOS = {"colmena": lambda: hueco_colmena(1.5), "ficha": lambda: hueco_ficha(1.0)}
ANCHO_MAXIMO = 1400


def _achicar(img: Image.Image, ancho_maximo: int = ANCHO_MAXIMO) -> Image.Image:
    if img.size[0] <= ancho_maximo:
        return img
    e = ancho_maximo / img.size[0]
    return img.resize((ancho_maximo, round(img.size[1] * e)), Image.LANCZOS)


def armar(juegos: Path, medidas: Path, destino: Path) -> dict:
    datos = json.loads(juegos.read_text(encoding="utf-8"))
    med = {j["app_id"]: j for j in json.loads(medidas.read_text(encoding="utf-8"))["juegos"]}
    indice: dict = {"juegos": []}
    for juego in datos["juegos"]:
        fila = {"app_id": juego["app_id"], "nombre": juego["nombre"], "huecos": {}}
        for nombre, hacer in HUECOS.items():
            h = hacer()
            quedan = set(med[juego["app_id"]]["huecos"][nombre]["quedan"])
            for conjunto, candidatas in (("todas", juego["candidatas"]),
                                         ("quedan", [c for c in juego["candidatas"] if c["fuente"] in quedan])):
                if not candidatas:
                    continue
                orden = list(candidatas)
                random.Random(f"{juego['app_id']}-{nombre}-{conjunto}").shuffle(orden)
                carpeta = destino / conjunto / nombre
                carpeta.mkdir(parents=True, exist_ok=True)
                sueltas = []
                for i, c in enumerate(orden, 1):
                    img = lamina(Image.open(BASE / c["archivo"]), h)
                    ruta = carpeta / f"{juego['app_id']}-{i}-{c['fuente']}.png"
                    img.save(ruta)
                    sueltas.append(img)
                junta = carpeta / f"{juego['app_id']}-todas.png"
                _achicar(tira(sueltas)).save(junta)
                fila["huecos"].setdefault(nombre, {})[conjunto] = {
                    "lamina": str(junta.relative_to(destino)),
                    "orden": [c["fuente"] for c in orden],
                }
        indice["juegos"].append(fila)
        print(f"{juego['app_id']:>8} {juego['nombre'][:36]:36s} listo")
    (destino / "laminas.json").write_text(json.dumps(indice, indent=2, ensure_ascii=False), encoding="utf-8")
    print("escrito", destino / "laminas.json")
    return indice


if __name__ == "__main__":
    destino = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("salida/laminas")
    armar(BASE / "juegos.json", BASE / "medidas.json", destino)
