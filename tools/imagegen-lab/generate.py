"""Prueba local: FLUX.2 klein 4B (texto a imagen) + Lucida (quitar fondo), sin ComfyUI.

Uso:
  .venv\\Scripts\\python.exe generate.py --prompts prompts.txt
  .venv\\Scripts\\python.exe generate.py --prompt "..." --size 768 --offload sequential

Guarda en out/: <n>_raw.png (imagen generada) y <n>_cut.png (fondo transparente),
y out/report.json con tiempos y VRAM pico.
"""
import argparse
import json
import os
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ.setdefault("HF_HOME", str(HERE / "models"))

import torch  # noqa: E402
from PIL import Image  # noqa: E402

GEN_REPO = "black-forest-labs/FLUX.2-klein-4B"
CUT_REPO = "egeorcun/lucida"
BG_HINT = ", isolated on a plain flat solid light gray background, centered, no shadow on the floor"


def vram_gb():
    return torch.cuda.max_memory_allocated() / 1024**3 if torch.cuda.is_available() else 0.0


def load_generator(dtype, offload):
    from diffusers import Flux2KleinPipeline

    pipe = Flux2KleinPipeline.from_pretrained(GEN_REPO, torch_dtype=dtype)
    if offload == "sequential":
        pipe.enable_sequential_cpu_offload()
    elif offload == "model":
        pipe.enable_model_cpu_offload()
    else:
        pipe.to("cuda")
    pipe.set_progress_bar_config(disable=True)
    return pipe


def load_cutter():
    from transformers import AutoModelForImageSegmentation

    model = AutoModelForImageSegmentation.from_pretrained(CUT_REPO, trust_remote_code=True)
    return model.eval().to("cuda").half()


def cut_background(model, img):
    from torchvision import transforms

    tf = transforms.Compose([
        transforms.Resize((1024, 1024)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    rgb = img.convert("RGB")
    with torch.no_grad():
        pred = model(tf(rgb).unsqueeze(0).to("cuda").half())[-1].sigmoid().float().cpu()
    alpha = transforms.functional.resize(pred[0], rgb.size[::-1]).squeeze(0)
    out = rgb.copy()
    out.putalpha(Image.fromarray((alpha.clamp(0, 1).numpy() * 255).astype("uint8")))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt")
    ap.add_argument("--prompts", help="archivo con un prompt por línea")
    ap.add_argument("--size", type=int, default=1024)
    ap.add_argument("--steps", type=int, default=4)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--dtype", choices=["bf16", "fp16"], default="bf16")
    ap.add_argument("--offload", choices=["none", "model", "sequential"], default="model")
    ap.add_argument("--no-bg-hint", action="store_true")
    ap.add_argument("--only-cut", help="carpeta de imágenes existentes: solo quitar fondo")
    a = ap.parse_args()

    out_dir = HERE / "out"
    out_dir.mkdir(exist_ok=True)
    report = {"args": vars(a), "gpu": torch.cuda.get_device_name(0), "items": []}

    if a.only_cut:
        cutter = load_cutter()
        for p in sorted(Path(a.only_cut).glob("*.*")):
            t = time.perf_counter()
            cut_background(cutter, Image.open(p)).save(out_dir / f"{p.stem}_cut.png")
            report["items"].append({"file": p.name, "cut_s": round(time.perf_counter() - t, 2)})
        print(json.dumps(report, indent=2))
        return

    prompts = [a.prompt] if a.prompt else [
        l.strip() for l in Path(a.prompts).read_text(encoding="utf-8").splitlines() if l.strip()
    ]
    dtype = torch.bfloat16 if a.dtype == "bf16" else torch.float16

    t = time.perf_counter()
    pipe = load_generator(dtype, a.offload)
    report["load_gen_s"] = round(time.perf_counter() - t, 1)
    t = time.perf_counter()
    cutter = load_cutter()
    report["load_cut_s"] = round(time.perf_counter() - t, 1)

    for i, prompt in enumerate(prompts, 1):
        full = prompt if a.no_bg_hint else prompt + BG_HINT
        torch.cuda.reset_peak_memory_stats()
        t = time.perf_counter()
        img = pipe(
            prompt=full, height=a.size, width=a.size, guidance_scale=1.0,
            num_inference_steps=a.steps,
            generator=torch.Generator(device="cpu").manual_seed(a.seed + i),
        ).images[0]
        gen_s = time.perf_counter() - t
        img.save(out_dir / f"{i:02d}_raw.png")
        t = time.perf_counter()
        cut_background(cutter, img).save(out_dir / f"{i:02d}_cut.png")
        cut_s = time.perf_counter() - t
        item = {"n": i, "prompt": prompt, "gen_s": round(gen_s, 2), "cut_s": round(cut_s, 2),
                "vram_peak_gb": round(vram_gb(), 2)}
        report["items"].append(item)
        print(json.dumps(item), flush=True)

    (out_dir / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("OK", out_dir)


if __name__ == "__main__":
    main()
