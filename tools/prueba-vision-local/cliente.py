"""Cliente del modelo local: habla con `llama-server` por su API compatible con OpenAI.

Dos trampas que encontro el intento anterior y que acá se evitan a proposito:
  * que el codigo de llamada ignore el prompt que se le pasa (acá el prompt va en el mensaje, sin plantilla propia);
  * que los modelos tipo Qwen contesten con su "thinking" puesto (se apaga con `chat_template_kwargs`).
Y una verificacion: si la respuesta vuelve sin que el servidor haya cargado la imagen, `verificar_vista()` lo canta.
"""
from __future__ import annotations

import base64
import json
import urllib.error
import urllib.request
from pathlib import Path

PUERTO = 8099


def _b64(ruta: Path) -> str:
    return base64.b64encode(ruta.read_bytes()).decode("ascii")


def preguntar(prompt: str, imagenes: list[Path], *, puerto: int = PUERTO, max_tokens: int = 300,
              temperatura: float = 0.0, sin_pensar: bool = True, timeout: int = 600) -> str:
    """Una pregunta con sus imagenes. Devuelve el texto tal como vino, sin tocarlo."""
    contenido: list[dict] = []
    for ruta in imagenes:
        contenido.append({"type": "image_url",
                          "image_url": {"url": f"data:image/png;base64,{_b64(ruta)}"}})
    contenido.append({"type": "text", "text": prompt})
    cuerpo = {
        "messages": [{"role": "user", "content": contenido}],
        "temperature": temperatura,
        "max_tokens": max_tokens,
        "cache_prompt": False,
    }
    if sin_pensar:
        # Qwen y familia: sin esto contestan el razonamiento y no la respuesta.
        cuerpo["chat_template_kwargs"] = {"enable_thinking": False}
    pedido = urllib.request.Request(
        f"http://127.0.0.1:{puerto}/v1/chat/completions",
        data=json.dumps(cuerpo).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(pedido, timeout=timeout) as r:
            datos = json.load(r)
    except urllib.error.HTTPError as e:
        detalle = e.read().decode("utf-8", "replace")[:400]
        if cuerpo.get("chat_template_kwargs") and "chat_template_kwargs" in detalle:
            cuerpo.pop("chat_template_kwargs")
            return preguntar(prompt, imagenes, puerto=puerto, max_tokens=max_tokens,
                             temperatura=temperatura, sin_pensar=False, timeout=timeout)
        raise RuntimeError(f"el servidor contesto {e.code}: {detalle}") from e
    return datos["choices"][0]["message"]["content"]


def modelo(puerto: int = PUERTO) -> str:
    with urllib.request.urlopen(f"http://127.0.0.1:{puerto}/v1/models", timeout=30) as r:
        return json.load(r)["data"][0]["id"]


def verificar_vista(puerto: int = PUERTO) -> tuple[bool, str]:
    """Comprueba que la imagen de verdad llega al modelo: dos laminas distintas tienen que dar respuestas distintas.

    Si el arnes se olvidara de mandar la imagen, o el servidor la ignorara, las dos respuestas serian iguales.
    """
    from agudeza import COLORES, dibujar
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        a = Path(tmp) / "a.png"
        b = Path(tmp) / "b.png"
        dibujar("cuadrado", COLORES["rojo"]).save(a)
        dibujar("circulo", COLORES["azul"]).save(b)
        p = "Name the shape in the image with one word."
        ra = preguntar(p, [a], puerto=puerto, max_tokens=20).strip().lower()
        rb = preguntar(p, [b], puerto=puerto, max_tokens=20).strip().lower()
    distinto = ra != rb
    return distinto, f"cuadrado->{ra!r} circulo->{rb!r}"
