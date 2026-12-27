"""Prueba SDXL desde un .safetensors local (sin ComfyUI), con recorte opcional por Lucida.

  .venv\\Scripts\\python.exe sdxl_test.py --ckpt <ruta.safetensors> --steps 20 [--cut]
"""
import argparse
import json
import os
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ.setdefault("HF_HOME", str(HERE / "models"))

import torch  # noqa: E402
from diffusers import DPMSolverMultistepScheduler, EulerAncestralDiscreteScheduler, StableDiffusionXLPipeline  # noqa: E402

BG = ", isolated on plain flat light gray background, centered, simple background"
NEG = "lowres, blurry, text, watermark, signature, cropped, frame, border, multiple objects"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", help="archivo .safetensors local")
    ap.add_argument("--repo", help="repo de Hugging Face en formato diffusers")
    ap.add_argument("--sampler", choices=["euler_a", "dpm"], default="euler_a")
    ap.add_argument("--prompts", default="prompts.txt")
    ap.add_argument("--steps", type=int, default=20)
    ap.add_argument("--cfg", type=float, default=5.0)
    ap.add_argument("--size", type=int, default=1024)
    ap.add_argument("--tag", default="sdxl")
    ap.add_argument("--cut", action="store_true")
    ap.add_argument("--offload", action="store_true")
    a = ap.parse_args()

    out = HERE / "out" / a.tag
    out.mkdir(parents=True, exist_ok=True)
    t = time.perf_counter()
    if a.repo:
        pipe = StableDiffusionXLPipeline.from_pretrained(a.repo, torch_dtype=torch.float16, variant="fp16")
    else:
        pipe = StableDiffusionXLPipeline.from_single_file(a.ckpt, torch_dtype=torch.float16)
    sched = DPMSolverMultistepScheduler if a.sampler == "dpm" else EulerAncestralDiscreteScheduler
    pipe.scheduler = sched.from_config(pipe.scheduler.config)
    pipe.vae.enable_tiling()
    if a.offload:
        pipe.enable_model_cpu_offload()
    else:
        pipe.to("cuda")
    pipe.set_progress_bar_config(disable=True)
    rep = {"args": vars(a), "load_s": round(time.perf_counter() - t, 1), "items": []}
    print(json.dumps(rep), flush=True)

    cutter = None
    if a.cut:
        from generate import cut_background, load_cutter
        cutter = load_cutter()

    prompts = [l.strip() for l in Path(a.prompts).read_text(encoding="utf-8").splitlines() if l.strip()]
    for i, p in enumerate(prompts, 1):
        torch.cuda.synchronize(); t = time.perf_counter()
        img = pipe(prompt=p + BG, negative_prompt=NEG, num_inference_steps=a.steps,
                   guidance_scale=a.cfg, height=a.size, width=a.size,
                   generator=torch.Generator("cuda").manual_seed(i)).images[0]
        torch.cuda.synchronize(); g = time.perf_counter() - t
        img.save(out / f"{i:02d}_raw.png")
        item = {"n": i, "gen_s": round(g, 2), "vram_gb": round(torch.cuda.max_memory_allocated() / 1024**3, 2)}
        if cutter:
            t = time.perf_counter()
            cut_background(cutter, img).save(out / f"{i:02d}_cut.png")
            item["cut_s"] = round(time.perf_counter() - t, 2)
        rep["items"].append(item)
        print(json.dumps(item), flush=True)
    (out / "report.json").write_text(json.dumps(rep, indent=2), encoding="utf-8")
    print("OK", flush=True)


if __name__ == "__main__":
    main()



