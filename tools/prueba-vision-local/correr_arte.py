"""La prueba de verdad: una sola llamada por juego y por hueco, con la lamina de todas las candidatas numeradas.

Se pregunta **comparando, no puntuando** (vault/Prueba de vision local.md): los modelos chicos eligen mucho mejor
entre opciones a la vista que dando una nota absoluta.

Y se pregunta **dos veces, con el orden invertido**. La prueba de agudeza mostro que estos modelos tienden a
contestar la ultima opcion de una lista; si la respuesta no sigue a la imagen sino al lugar, eso tiene que verse y
no pasar por acierto. Lo que se guarda es la candidata, no el numero.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from PIL import Image

import cliente

BASE = Path(__file__).resolve().parent

PREGUNTA = """This picture shows {n} versions of the same game cover, numbered 1 to {n}, side by side.
Each one is the same cover placed inside the same {hueco_desc}. The flat grey shapes are parts of the app that
cover the image; the plain areas on the sides are empty space that has to be filled in.

Compare them and answer these questions:
1. In which one is the main character or the main motif fully visible, not cut off by the border or by a grey box?
2. Which ones have the game title written inside the picture itself, and in which one is that title complete and
   not covered by a grey box?
3. In which one is there least empty space left inside the frame?
4. Taking all that together, which one is best?

Answer with JSON only, nothing else, with these three keys:
{{"mejor": <the number of the best one>, "con_titulo": [<the numbers that have the title written in the picture>],
"motivo": "<short reason>"}}
Do not copy the words of this format; replace them with your own answer about the picture."""

DESCRIPCION = {
    "colmena": "hexagonal frame, with a grey bar underneath where the game name goes",
    "ficha": "wide horizontal frame of the game's detail panel",
}


def _json_de(texto: str) -> dict | None:
    m = re.search(r"\{.*?\}", texto, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return None


def _numero(valor) -> int | None:
    if isinstance(valor, bool):
        return None
    if isinstance(valor, int):
        return valor
    if isinstance(valor, str):
        m = re.search(r"\d+", valor)
        return int(m.group(0)) if m else None
    if isinstance(valor, list) and valor:
        return _numero(valor[0])
    return None


def _lista(valor) -> list[int]:
    if valor is None:
        return []
    if not isinstance(valor, list):
        valor = [valor]
    salida = []
    for v in valor:
        n = _numero(v)
        if n is not None:
            salida.append(n)
    return salida


def _invertida(ruta: Path, destino: Path, cuantas: int) -> Path:
    """La misma lamina con las candidatas al reves, renumeradas: el control de que no conteste por posicion."""
    from maqueta import tira
    img = Image.open(ruta)
    # La lamina se arma de nuevo desde las sueltas, que estan al lado con el numero en el nombre.
    sueltas = sorted(ruta.parent.glob(f"{ruta.stem.split('-')[0]}-*-*.png"),
                     key=lambda p: int(p.stem.split("-")[1]))
    assert len(sueltas) == cuantas, f"{len(sueltas)} sueltas para {cuantas} candidatas"
    vuelta = tira([Image.open(p) for p in reversed(sueltas)])
    if vuelta.size[0] > img.size[0]:
        e = img.size[0] / vuelta.size[0]
        vuelta = vuelta.resize((img.size[0], round(vuelta.size[1] * e)), Image.LANCZOS)
    destino.parent.mkdir(parents=True, exist_ok=True)
    vuelta.save(destino)
    return destino


def preguntar_juego(lamina: Path, orden: list[str], hueco: str, *, puerto: int) -> dict:
    n = len(orden)
    prompt = PREGUNTA.format(n=n, hueco_desc=DESCRIPCION[hueco])
    cruda = cliente.preguntar(prompt, [lamina], puerto=puerto, max_tokens=220)
    datos = _json_de(cruda) or {}
    mejor = _numero(datos.get("mejor"))
    con_titulo = _lista(datos.get("con_titulo"))
    traducir = lambda i: orden[i - 1] if isinstance(i, int) and 1 <= i <= n else None
    return {
        "respuesta_cruda": cruda.strip()[:600],
        "entendio_json": bool(datos),
        "mejor_numero": mejor,
        "mejor": traducir(mejor),
        "con_titulo": [t for t in (traducir(i) for i in con_titulo) if t],
        "motivo": str(datos.get("motivo", ""))[:200],
    }


def main(laminas_dir: Path, conjunto: str, salida: Path, *, puerto: int = cliente.PUERTO) -> None:
    indice = json.loads((laminas_dir / "laminas.json").read_text(encoding="utf-8"))
    ve, detalle = cliente.verificar_vista(puerto)
    if not ve:
        raise SystemExit(f"la imagen no esta llegando al modelo: {detalle}")
    resultado = {"modelo": cliente.modelo(puerto), "conjunto": conjunto,
                 "verificacion_vista": detalle, "juegos": []}
    for juego in indice["juegos"]:
        fila = {"app_id": juego["app_id"], "nombre": juego["nombre"], "huecos": {}}
        for hueco, conjuntos in juego["huecos"].items():
            datos = conjuntos.get(conjunto)
            if not datos or len(datos["orden"]) < 2:
                continue
            ruta = laminas_dir / datos["lamina"]
            directa = preguntar_juego(ruta, datos["orden"], hueco, puerto=puerto)
            al_reves = _invertida(ruta, laminas_dir / "invertidas" / conjunto / hueco / ruta.name,
                                  len(datos["orden"]))
            invertida = preguntar_juego(al_reves, list(reversed(datos["orden"])), hueco, puerto=puerto)
            fila["huecos"][hueco] = {
                "orden": datos["orden"], "directa": directa, "invertida": invertida,
                "coincide": directa["mejor"] is not None and directa["mejor"] == invertida["mejor"],
                "misma_posicion": (directa["mejor_numero"] is not None
                                   and directa["mejor_numero"] == invertida["mejor_numero"]),
            }
            print(f"{juego['nombre'][:26]:26s} {hueco:8s} derecha={directa['mejor']} "
                  f"invertida={invertida['mejor']} {'=' if fila['huecos'][hueco]['coincide'] else 'DISTINTO'}")
        resultado["juegos"].append(fila)
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps(resultado, indent=2, ensure_ascii=False), encoding="utf-8")
    hechos = [h for j in resultado["juegos"] for h in j["huecos"].values()]
    firmes = sum(1 for h in hechos if h["coincide"])
    posicion = sum(1 for h in hechos if h["misma_posicion"] and not h["coincide"])
    json_ok = sum(1 for h in hechos if h["directa"]["entendio_json"])
    print(f"\n{len(hechos)} comparaciones - contesto en JSON {json_ok} - no cambia al invertir el orden {firmes}"
          f" - contesta por posicion {posicion}")
    print("escrito", salida)


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "todas",
         Path(sys.argv[3] if len(sys.argv) > 3 else "salida/arte.json"))
