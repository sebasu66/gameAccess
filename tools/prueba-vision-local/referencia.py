"""La hoja para que Seba diga a ojo cual candidata va en cada hueco: sin eso no hay aprobado ni desaprobado.

Arma una pagina HTML que se abre en el navegador y muestra, por juego y por hueco, las candidatas numeradas en la
maqueta de la vista real. Se elige con un clic y el boton de abajo guarda un `referencia-seba.json` con las
elecciones. No necesita internet ni servidor: son archivos del disco.
"""
from __future__ import annotations

import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image

CABEZA = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Prueba de vision local - referencia</title>
<style>
 :root { color-scheme: dark; --fondo: #16181c; --panel: #1f2228; --linea: #343842; --tinta: #e8e9ec;
         --suave: #9aa0ab; --marca: #e8812a; }
 body { margin: 0; padding: 24px; background: var(--fondo); color: var(--tinta);
        font: 15px/1.5 system-ui, sans-serif; }
 h1 { font-size: 20px; margin: 0 0 4px; }
 p.guia { color: var(--suave); margin: 0 0 24px; max-width: 70ch; }
 section { background: var(--panel); border: 1px solid var(--linea); border-radius: 12px;
           padding: 16px; margin-bottom: 16px; }
 h2 { font-size: 16px; margin: 0 0 12px; }
 .hueco { margin-bottom: 16px; }
 .hueco > b { display: block; color: var(--suave); font-weight: 600; margin-bottom: 6px; }
 .tira { display: flex; gap: 12px; flex-wrap: wrap; }
 label { display: block; border: 2px solid transparent; border-radius: 10px; padding: 6px; cursor: pointer;
         background: #000; }
 label:hover { border-color: var(--linea); }
 label input { display: none; }
 label.puesto { border-color: var(--marca); }
 label img { display: block; max-height: 230px; width: auto; }
 label span { display: block; text-align: center; color: var(--suave); font-size: 13px; padding-top: 4px; }
 .pie { position: sticky; bottom: 0; background: var(--fondo); padding: 16px 0; }
 button { background: var(--marca); color: #16181c; border: 0; border-radius: 8px; padding: 10px 18px;
          font: inherit; font-weight: 700; cursor: pointer; }
 #cuenta { color: var(--suave); margin-left: 12px; }
</style></head><body>
<h1>Cual candidata va en cada hueco</h1>
<p class="guia">Cada fila es un hueco de la aplicacion con la misma geometria que la vista real: el hexagono de la
colmena (con la franja gris del nombre debajo) y el panel apaisado de la ficha. Elegi la que pondrias vos. Cuando
termines, el boton del final baja un archivo <code>referencia-seba.json</code>: dejalo donde quieras y pasame la
ruta.</p>
"""

PIE = """
<div class="pie"><button id="guardar">Guardar referencia-seba.json</button><span id="cuenta"></span></div>
<script>
 const total = document.querySelectorAll('.hueco').length;
 const contar = () => {
   const puestos = new Set([...document.querySelectorAll('input:checked')].map(i => i.name));
   document.getElementById('cuenta').textContent = puestos.size + ' de ' + total + ' elegidos';
 };
 document.addEventListener('change', e => {
   if (e.target.type !== 'radio') return;
   document.querySelectorAll(`input[name="${e.target.name}"]`).forEach(i => i.closest('label').classList.toggle('puesto', i.checked));
   contar();
 });
 document.getElementById('guardar').addEventListener('click', () => {
   const elegido = {};
   document.querySelectorAll('input:checked').forEach(i => {
     const [app, hueco] = i.name.split('|');
     (elegido[app] ||= {})[hueco] = i.value;
   });
   const blob = new Blob([JSON.stringify({ elegido }, null, 2)], { type: 'application/json' });
   const a = document.createElement('a');
   a.href = URL.createObjectURL(blob); a.download = 'referencia-seba.json'; a.click();
 });
 contar();
</script></body></html>
"""

NOMBRE_HUECO = {"colmena": "Colmena (hexagono)", "ficha": "Ficha del juego (panel apaisado)"}


#: Las laminas van **dentro** del HTML, achicadas: asi es un solo archivo que se abre en cualquier lado y no se
#: rompe si se mueve de carpeta.
ALTO_EN_LA_HOJA = 240


def _incrustada(ruta: Path) -> str:
    img = Image.open(ruta)
    if img.size[1] > ALTO_EN_LA_HOJA:
        e = ALTO_EN_LA_HOJA / img.size[1]
        img = img.resize((max(1, round(img.size[0] * e)), ALTO_EN_LA_HOJA), Image.LANCZOS)
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def armar(laminas_dir: Path, salida: Path, conjunto: str = "todas") -> None:
    indice = json.loads((laminas_dir / "laminas.json").read_text(encoding="utf-8"))
    partes = [CABEZA]
    for juego in indice["juegos"]:
        partes.append(f"<section><h2>{juego['nombre']} <span style='color:var(--suave)'>"
                      f"({juego['app_id']})</span></h2>")
        for hueco, conjuntos in juego["huecos"].items():
            datos = conjuntos.get(conjunto)
            if not datos:
                continue
            partes.append(f"<div class='hueco'><b>{NOMBRE_HUECO.get(hueco, hueco)}</b><div class='tira'>")
            carpeta = Path(datos["lamina"]).parent
            for i, fuente in enumerate(datos["orden"], 1):
                ruta = laminas_dir / carpeta / f"{juego['app_id']}-{i}-{fuente}.png"
                partes.append(
                    f"<label><input type='radio' name='{juego['app_id']}|{hueco}' value='{fuente}'>"
                    f"<img src='{_incrustada(ruta)}' alt=''><span>{i}</span></label>")
            partes.append("</div></div>")
        partes.append("</section>")
    partes.append(PIE)
    salida.write_text("".join(partes), encoding="utf-8")
    print("escrito", salida)


if __name__ == "__main__":
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("salida/laminas")
    armar(base, base / "referencia.html")
