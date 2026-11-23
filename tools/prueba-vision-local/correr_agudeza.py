"""Prueba de agudeza de un modelo: ¿ve las formas y los colores? Filtro previo, antes de dejarlo juzgar arte.

El que no pase no sigue (vault/Prueba de vision local.md). Se pregunta forma y color por separado, porque un modelo
puede acertar la forma y errar el color --y errar el color lo descalifica para esto.
"""
from __future__ import annotations

import json
import re
import sys
import tempfile
from pathlib import Path

import cliente
from agudeza import COLORES, PRUEBA, dibujar

# Como suelen nombrarlos en ingles y en castellano; se acepta cualquiera.
NOMBRES = {
    "rojo": ("rojo", "red"), "verde": ("verde", "green"), "azul": ("azul", "blue"),
    "amarillo": ("amarillo", "yellow"), "violeta": ("violeta", "purple", "violet", "magenta"),
    "naranja": ("naranja", "orange"), "blanco": ("blanco", "white"), "negro": ("negro", "black"),
    "circulo": ("circulo", "círculo", "circle", "round", "disc"),
    "cuadrado": ("cuadrado", "square"),
    "triangulo": ("triangulo", "triángulo", "triangle"),
    "cruz": ("cruz", "cross", "plus"),
    "estrella": ("estrella", "star"),
}

# La forma se pregunta con las opciones en los dos ordenes, y cuenta solo si contesta lo mismo las dos veces: los
# modelos chicos tienden a repetir la ultima opcion de la lista, y asi ese sesgo se ve en vez de pasar por acierto.
P_FORMA = ("Look at the image. It shows one single shape on a grey background. "
           "Which shape is it: circle, square, triangle, cross or star? Answer with one word.")
P_FORMA_INV = ("Look at the image. It shows one single shape on a grey background. "
               "Which shape is it: star, cross, triangle, square or circle? Answer with one word.")
P_COLOR = ("Look at the image. It shows one single shape on a grey background. "
           "What colour is that shape: red, green, blue, yellow, purple, orange, white or black? "
           "Answer with one word.")


def acierta(respuesta: str, esperado: str) -> bool:
    texto = respuesta.lower()
    return any(re.search(rf"\b{p}\b", texto) for p in NOMBRES[esperado])


def main(puerto: int = cliente.PUERTO) -> dict:
    nombre = cliente.modelo(puerto)
    ve, detalle = cliente.verificar_vista(puerto)
    if not ve:
        raise SystemExit(f"la imagen no esta llegando al modelo: {detalle}")
    filas = []
    with tempfile.TemporaryDirectory() as tmp:
        for i, (forma, color) in enumerate(PRUEBA, 1):
            ruta = Path(tmp) / f"{i}.png"
            dibujar(forma, COLORES[color]).save(ruta)
            rf = cliente.preguntar(P_FORMA, [ruta], puerto=puerto, max_tokens=24).strip()
            rf2 = cliente.preguntar(P_FORMA_INV, [ruta], puerto=puerto, max_tokens=24).strip()
            rc = cliente.preguntar(P_COLOR, [ruta], puerto=puerto, max_tokens=24).strip()
            filas.append({"lamina": i, "forma": forma, "color": color,
                          "dijo_forma": rf, "dijo_forma_invertido": rf2, "dijo_color": rc,
                          "forma_ok": acierta(rf, forma) and acierta(rf2, forma),
                          "forma_ok_en_algun_orden": acierta(rf, forma) or acierta(rf2, forma),
                          "forma_sesgo_orden": acierta(rf, forma) != acierta(rf2, forma),
                          "color_ok": acierta(rc, color)})
            print(f"{i:2d} {forma:10s} {color:9s} forma={'ok' if filas[-1]['forma_ok'] else 'MAL'}"
                  f" ({rf[:24]!r}/{rf2[:24]!r}) color={'ok' if filas[-1]['color_ok'] else 'MAL'} ({rc[:24]!r})")
    formas = sum(f["forma_ok"] for f in filas)
    formas_algun = sum(f["forma_ok_en_algun_orden"] for f in filas)
    colores = sum(f["color_ok"] for f in filas)
    # Pasa si nombra la forma bien con alguno de los dos ordenes (9 de 10) y los colores bien (9 de 10). El color es
    # lo que no se perdona: el que confunde amarillo con blanco no puede juzgar arte. Que la respuesta cambie con el
    # orden de las opciones no descalifica, pero se cuenta aparte, porque obliga a barajar las candidatas en la
    # prueba de arte: si no, el modelo elige por posicion y no por imagen.
    pasa = formas_algun >= 9 and colores >= 9
    sesgo = sum(f["forma_sesgo_orden"] for f in filas)
    resultado = {"modelo": nombre, "verificacion_vista": detalle,
                 "formas_en_algun_orden": f"{formas_algun}/10", "formas_en_los_dos_ordenes": f"{formas}/10",
                 "colores": f"{colores}/10", "formas_que_cambian_con_el_orden": sesgo,
                 "pasa": pasa, "laminas": filas}
    print(f"\nformas {formas_algun}/10 (en los dos ordenes, {formas}/10) - colores {colores}/10"
          f" - cambian con el orden de las opciones: {sesgo}/10"
          f" - {'PASA' if pasa else 'NO PASA'}")
    return resultado


if __name__ == "__main__":
    salida = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    r = main()
    if salida:
        salida.parent.mkdir(parents=True, exist_ok=True)
        salida.write_text(json.dumps(r, indent=2, ensure_ascii=False), encoding="utf-8")
        print("escrito", salida)
