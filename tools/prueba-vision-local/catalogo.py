"""Los 20 juegos de la prueba y sus candidatas, con arte real de Steam.

Las candidatas son las que usa la aplicacion de verdad (apps/desktop/src/library-hive/covers.ts):
la que puso el jugador -> SteamGridDB -> `hero_capsule` -> la de la ficha (`header_image` || `capsule_image` ||
`hero_image`). La del jugador no existe en una prueba automatica; SteamGridDB solo entra si hay clave.
Acá se bajan las cuatro de Steam y, si hay clave, el arte cuadrado de SteamGridDB.

Los datos salen del catalogo que ya tiene el repositorio: `deploy/catalog-cache/catalog-cache-*.sqlite.gz`
(66.392 juegos con sus direcciones de imagen reales).
"""
from __future__ import annotations

import gzip
import json
import shutil
import sqlite3
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / "cache"

HERO_CAPSULE = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{app_id}/hero_capsule.jpg"
AGENTE = "GameAccess-prueba-vision-local/1.0"


def abrir_catalogo(destino: Path) -> sqlite3.Connection:
    comprimido = sorted((RAIZ / "deploy" / "catalog-cache").glob("catalog-cache-*.sqlite.gz"))
    if not comprimido:
        raise SystemExit("no encuentro el catalogo en deploy/catalog-cache")
    if not destino.exists():
        destino.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(comprimido[-1], "rb") as f, destino.open("wb") as o:
            shutil.copyfileobj(f, o)
    return sqlite3.connect(destino)


def elegir(db: sqlite3.Connection, cuantos: int = 20) -> list[dict]:
    """Juegos conocidos y variados: de los mas recomendados, uno por genero principal mientras alcance.

    Variar el genero importa porque el arte cambia mucho segun el genero (un plataformas tiene personaje grande y
    centrado, una estrategia tiene un mapa), y lo que se prueba es justamente si el modelo lee la composicion.
    """
    elegidos: list[dict] = []
    por_genero: dict[str, int] = {}
    for (payload,) in db.execute("select payload from catalog_game"):
        j = json.loads(payload)
        if not j.get("app_id") or not j.get("header_image"):
            continue
        if (j.get("recommendation_count") or 0) < 20000:
            continue
        genero = (j.get("genres") or ["?"])[0]
        if por_genero.get(genero, 0) >= 3:
            continue
        por_genero[genero] = por_genero.get(genero, 0) + 1
        elegidos.append({
            "app_id": j["app_id"], "nombre": j["name"], "genero": genero,
            "recomendaciones": j.get("recommendation_count") or 0,
            "header_image": j.get("header_image"), "capsule_image": j.get("capsule_image"),
            "hero_image": j.get("hero_image"),
        })
    elegidos.sort(key=lambda g: -g["recomendaciones"])
    # Se reparte entre generos: se toma de a uno por genero, en vueltas, hasta llegar a `cuantos`.
    vueltas: dict[str, list[dict]] = {}
    for g in elegidos:
        vueltas.setdefault(g["genero"], []).append(g)
    salida: list[dict] = []
    while len(salida) < cuantos and any(vueltas.values()):
        for genero in list(vueltas):
            if vueltas[genero] and len(salida) < cuantos:
                salida.append(vueltas[genero].pop(0))
    return salida


def _bajar(url: str, destino: Path) -> bool:
    """Baja con `curl`, no con Python: este Python no trae los certificados y todo https le falla."""
    if destino.exists() and destino.stat().st_size > 1000:
        return True
    destino.parent.mkdir(parents=True, exist_ok=True)
    hecho = subprocess.run(["curl", "-sfL", "--max-time", "60", "-A", AGENTE, "-o", str(destino), url],
                           capture_output=True)
    if hecho.returncode != 0 or not destino.exists() or destino.stat().st_size < 1000:
        destino.unlink(missing_ok=True)
        return False
    return True


def clave_steamgriddb() -> str | None:
    """La clave de Seba, de un archivo fuera del repositorio. Nunca por el chat, nunca adentro del repositorio."""
    ruta = Path.home() / ".gameaccess-steamgriddb-key"
    if ruta.exists():
        clave = ruta.read_text(encoding="utf-8").strip()
        return clave or None
    return None


def arte_steamgriddb(app_id: int, clave: str) -> str | None:
    """El arte cuadrado, como lo pide la aplicacion (src-tauri/src/steamgriddb.rs)."""
    url = (f"https://www.steamgriddb.com/api/v2/grids/steam/{app_id}"
           "?dimensions=512x512,1024x1024&nsfw=false&humor=false&types=static&limit=1")
    hecho = subprocess.run(["curl", "-sfL", "--max-time", "60", "-H", f"Authorization: Bearer {clave}",
                            "-A", AGENTE, url], capture_output=True)
    if hecho.returncode != 0:
        return None
    try:
        datos = json.loads(hecho.stdout.decode("utf-8", "replace"))
    except json.JSONDecodeError:
        return None
    for item in (datos.get("data") or []):
        if item.get("url"):
            return item["url"]
    return None


def candidatas(juego: dict, clave: str | None, cache: Path = CACHE) -> list[dict]:
    """Las candidatas que de verdad existen para este juego, en el orden de covers.ts."""
    posibles = [("steamgriddb", arte_steamgriddb(juego["app_id"], clave) if clave else None),
                ("hero_capsule", HERO_CAPSULE.format(app_id=juego["app_id"])),
                ("header_image", juego.get("header_image")),
                ("capsule_image", juego.get("capsule_image")),
                ("hero_image", juego.get("hero_image"))]
    salida = []
    for nombre, url in posibles:
        if not url:
            continue
        ext = ".png" if url.lower().split("?")[0].endswith(".png") else ".jpg"
        ruta = cache / str(juego["app_id"]) / f"{nombre}{ext}"
        if _bajar(url, ruta):
            salida.append({"fuente": nombre, "url": url, "archivo": str(ruta.relative_to(cache.parent))})
    return salida


def main(cuantos: int = 20, salida: Path = Path("juegos.json")) -> None:
    db = abrir_catalogo(CACHE / "catalog.sqlite")
    clave = clave_steamgriddb()
    print("SteamGridDB:", "con clave" if clave else "SIN CLAVE (solo candidatas de Steam)")
    juegos = elegir(db, cuantos)
    for juego in juegos:
        juego["candidatas"] = candidatas(juego, clave)
        print(f"{juego['app_id']:>8}  {juego['nombre'][:38]:38s} {juego['genero'][:12]:12s} "
              f"{len(juego['candidatas'])} candidatas: {', '.join(c['fuente'] for c in juego['candidatas'])}")
    salida.write_text(json.dumps({"con_steamgriddb": bool(clave), "juegos": juegos}, indent=2, ensure_ascii=False),
                      encoding="utf-8")
    print("escrito", salida)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 20)
