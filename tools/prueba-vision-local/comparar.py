"""Compara contra la referencia de Seba: sin eso no hay aprobado ni desaprobado.

Se le pasa el `referencia-seba.json` que baja `referencia.html` y uno o varios resultados de `correr_arte.py`.
Puntua tres cosas por separado, porque no es lo mismo errar en una que en otra:

  lo que se mide     que elige el filtro de `medir.py` solo (sin modelo).
  el modelo          que elige el modelo con la lamina derecha.
  el modelo, firme   lo mismo, pero contando como error todo lo que cambia cuando se invierte el orden: si la
                     respuesta depende de donde esta la candidata y no de como se ve, no es una eleccion.

El criterio del encargo: 18 o mas de 20 sirve; entre 14 y 17, probar el escalon siguiente; menos de 14 con el
chiquito, subir de modelo.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent


def _del_filtro(medidas: dict) -> dict:
    """Que elegiria lo que se puede medir: la unica que sobrevive, o nada si quedan varias o ninguna."""
    salida = {}
    for juego in medidas["juegos"]:
        for hueco, datos in juego["huecos"].items():
            quedan = datos["quedan"]
            salida[(str(juego["app_id"]), hueco)] = quedan[0] if len(quedan) == 1 else None
    return salida


def main(referencia: Path, medidas: Path, resultados: list[Path]) -> None:
    ref = json.loads(referencia.read_text(encoding="utf-8"))["elegido"]
    pares = [((app, hueco), fuente) for app, huecos in ref.items() for hueco, fuente in huecos.items()]
    print(f"referencia de Seba: {len(pares)} elecciones\n")

    filtro = _del_filtro(json.loads(medidas.read_text(encoding="utf-8")))
    aciertos = sum(1 for clave, fuente in pares if filtro.get(clave) == fuente)
    decididos = sum(1 for clave, _ in pares if filtro.get(clave))
    print(f"lo que se mide, sin modelo: acierta {aciertos} de {len(pares)}"
          f" (decide {decididos}; en el resto quedan varias o ninguna)")

    for ruta in resultados:
        datos = json.loads(ruta.read_text(encoding="utf-8"))
        elige = {}
        firme = {}
        for juego in datos["juegos"]:
            for hueco, h in juego["huecos"].items():
                elige[(str(juego["app_id"]), hueco)] = h["directa"]["mejor"]
                firme[(str(juego["app_id"]), hueco)] = h["directa"]["mejor"] if h["coincide"] else None
        mios = [(c, f) for c, f in pares if c in elige]
        ok = sum(1 for c, f in mios if elige[c] == f)
        ok_firme = sum(1 for c, f in mios if firme[c] == f)
        nombre = Path(datos["modelo"]).stem
        print(f"\n{nombre} ({datos['conjunto']}): {len(mios)} comparaciones de la referencia")
        print(f"  acierta {ok} de {len(mios)}")
        print(f"  acierta y no cambia al invertir el orden: {ok_firme} de {len(mios)}")
        fallos = [(c, f, elige[c]) for c, f in mios if elige[c] != f]
        for (app, hueco), queria, dijo in fallos[:12]:
            print(f"    {app} {hueco}: Seba {queria} / el modelo {dijo}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("uso: python comparar.py referencia-seba.json [arte-*.json ...]")
    resultados = [Path(a) for a in sys.argv[2:]] or sorted((BASE / "salida").glob("arte-*.json"))
    main(Path(sys.argv[1]), BASE / "medidas.json", resultados)
