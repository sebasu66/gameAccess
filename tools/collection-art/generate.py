"""Genera el pack de imágenes de colecciones con ComfyUI (MOSS Turbo) y lo deja en biblioteca-imagenes.

Uso (con el motor de ComfyUI encendido):
    python tools/collection-art/generate.py [estilo ...] [--piezas heroe,banner] [--seed N] [--rehacer]
Sin estilos genera todos. Lo ya generado se saltea salvo --rehacer.
El original (PNG) queda en C:/DEV/ComfyGenerations/colecciones/<estilo>/ y el WebP final en la aplicación.
"""
import argparse
import io
import json
import random
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
ASSETS = HERE.parents[1] / "apps" / "desktop" / "biblioteca-imagenes"
RAW = Path("C:/DEV/ComfyGenerations/colecciones")
SERVER = "http://127.0.0.1:8188"

# pieza: (carpeta de la galería, ancho, alto, se recorta, lado mayor final)
PIECES = {
    "heroe": ("personajes", 832, 1216, True, 1216),
    "heroe-2": ("personajes", 832, 1216, True, 1216),
    "antagonista": ("personajes", 832, 1216, True, 1216),
    "antagonista-2": ("personajes", 832, 1216, True, 1216),
    "banner": ("fondos", 1536, 512, False, 1536),
    "columna": ("fondos", 704, 1472, False, 1472),
    "grilla": ("fondos", 1344, 768, False, 1344),
    "emblema": ("iconos", 1024, 1024, True, 640),
    "titulo": ("varios", 1344, 576, True, 1200),
}


def workflow(prompt: str, width: int, height: int, seed: int, cut: bool, prefix: str) -> dict:
    graph = {
        "model": {"class_type": "UNETLoader", "inputs": {"unet_name": "moss_image_sft_int8_convrot.safetensors", "weight_dtype": "default"}},
        "clip": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen3.5_9b_w4a8_gptq.safetensors", "type": "moss_image"}},
        "vae": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae_small.safetensors"}},
        "adapter": {"class_type": "LoraLoaderModelOnly", "inputs": {"model": ["model", 0], "lora_name": "moss_sft_4step_lora_lvladikov_39K.safetensors", "strength_model": 1.0}},
        "latent": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "positive": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["clip", 0], "text": prompt}},
        "negative": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["clip", 0], "text": ""}},
        "sigmas": {"class_type": "ManualSigmas", "inputs": {"sigmas": "1.0000,0.9100,0.7170,0.0240,0.0000"}},
        "sampler": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "sample": {"class_type": "SamplerCustom", "inputs": {"model": ["adapter", 0], "positive": ["positive", 0], "negative": ["negative", 0], "latent_image": ["latent", 0], "cfg": 1.0, "add_noise": True, "noise_seed": seed, "sampler": ["sampler", 0], "sigmas": ["sigmas", 0]}},
        "decode": {"class_type": "VAEDecode", "inputs": {"samples": ["sample", 0], "vae": ["vae", 0]}},
        "save": {"class_type": "SaveImage", "inputs": {"images": ["decode", 0], "filename_prefix": f"{prefix}-original"}},
    }
    if cut:
        graph.update({
            "bg_model": {"class_type": "LoadBackgroundRemovalModel", "inputs": {"bg_removal_name": "birefnet.safetensors"}},
            "mask": {"class_type": "RemoveBackground", "inputs": {"bg_removal_model": ["bg_model", 0], "image": ["decode", 0]}},
            "invert": {"class_type": "InvertMask", "inputs": {"mask": ["mask", 0]}},
            "alpha": {"class_type": "JoinImageWithAlpha", "inputs": {"image": ["decode", 0], "alpha": ["invert", 0]}},
            "save_cut": {"class_type": "SaveImage", "inputs": {"images": ["alpha", 0], "filename_prefix": f"{prefix}-recorte"}},
        })
    return graph


def call(path: str, payload: dict | None = None) -> bytes:
    data = None if payload is None else json.dumps(payload).encode()
    request = urllib.request.Request(SERVER + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def run(graph: dict) -> dict:
    prompt_id = json.loads(call("/prompt", {"prompt": graph}))["prompt_id"]
    deadline = time.time() + 900
    while time.time() < deadline:
        entry = json.loads(call(f"/history/{prompt_id}")).get(prompt_id)
        if entry:
            if entry.get("status", {}).get("status_str") == "error":
                raise RuntimeError(json.dumps(entry["status"])[:800])
            return entry["outputs"]
        time.sleep(1)
    raise TimeoutError(prompt_id)


def download(image: dict) -> Image.Image:
    return Image.open(io.BytesIO(call("/view?" + urllib.parse.urlencode(image))))


def export(picture: Image.Image, target: Path, cut: bool, longest: int) -> None:
    if cut:
        picture = picture.convert("RGBA")
        # Se quita el aire transparente: la figura ocupa toda la caja de la capa.
        box = picture.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox()
        if box:
            picture = picture.crop(box)
    else:
        picture = picture.convert("RGB")
    picture.thumbnail((longest, longest), Image.LANCZOS)
    target.parent.mkdir(parents=True, exist_ok=True)
    for quality in (88, 80, 72, 64):
        picture.save(target, "WEBP", quality=quality, method=6)
        if target.stat().st_size <= 300_000:
            break


def main() -> None:
    styles = json.loads((HERE / "prompts.json").read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser()
    parser.add_argument("estilos", nargs="*")
    parser.add_argument("--piezas", default="")
    parser.add_argument("--seed", type=int)
    parser.add_argument("--rehacer", action="store_true")
    args = parser.parse_args()
    wanted = [p for p in args.piezas.split(",") if p] or list(PIECES)
    failed = []
    for style in args.estilos or list(styles):
        for piece in wanted:
            folder, width, height, cut, longest = PIECES[piece]
            target = ASSETS / style / folder / f"{piece}.webp"
            if target.exists() and not args.rehacer:
                continue
            seed = args.seed if args.seed is not None else random.randrange(2**32)
            prompt = styles[style]["piezas"][piece]
            started = time.time()
            try:
                outputs = run(workflow(prompt, width, height, seed, cut, f"colecciones/{style}/{piece}"))
                export(download(outputs["save_cut" if cut else "save"]["images"][0]), target, cut, longest)
            except Exception as error:  # una pieza que falla no corta el lote
                failed.append(f"{style}/{piece}: {error}")
                print("ERROR", failed[-1], flush=True)
                continue
            with (RAW / "registro.jsonl").open("a", encoding="utf-8") as log:
                log.write(json.dumps({"ref": f"gallery:{style}/{folder}/{piece}", "seed": seed, "prompt": prompt}, ensure_ascii=False) + "\n")
            print(f"{style}/{piece} {time.time() - started:.0f}s {target.stat().st_size // 1024}KB", flush=True)
    print(f"Terminado. Fallos: {len(failed)}", *failed, sep="\n")


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    main()
