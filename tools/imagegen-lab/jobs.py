"""Genera un set de imÃ¡genes de colecciÃ³n desde un JSON de trabajos (tamaÃ±o, prompt y recorte por imagen).

  .venv\\Scripts\\python.exe jobs.py jobs_rpg.json [--repo ...] [--steps 6] [--cfg 1.5]
"""
import argparse
import gc
import json
import os
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ.setdefault("HF_HOME", str(HERE / "models"))

import torch  # noqa: E402
from diffusers import DPMSolverMultistepScheduler, StableDiffusionXLPipeline  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("jobs")
    ap.add_argument("--repo", default="Lykon/dreamshaper-xl-lightning")
    ap.add_argument("--steps", type=int, default=6)
    ap.add_argument("--cfg", type=float, default=1.5)
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()

    spec = json.loads(Path(a.jobs).read_text(encoding="utf-8"))
    out = HERE / "out" / Path(a.jobs).stem
    out.mkdir(parents=True, exist_ok=True)

    pipe = StableDiffusionXLPipeline.from_pretrained(a.repo, torch_dtype=torch.float16, variant="fp16")
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(
        pipe.scheduler.config, algorithm_type="sde-dpmsolver++", use_karras_sigmas=True)
    pipe.enable_model_cpu_offload()
    pipe.vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)

    raws = []
    for i, job in enumerate(spec["jobs"]):
        for v in range(job.get("count", 1)):
            t = time.perf_counter()
            img = pipe(prompt=job["prompt"], negative_prompt=spec.get("negative"),
                       width=job["w"], height=job["h"], num_inference_steps=a.steps, guidance_scale=a.cfg,
                       generator=torch.Generator("cpu").manual_seed(a.seed + i * 100 + v)).images[0]
            p = out / f"{job['name']}_{v + 1}.png"
            img.save(p)
            raws.append((job, p))
            print(json.dumps({"name": p.stem, "gen_s": round(time.perf_counter() - t, 2)}), flush=True)

    # Liberar el generador antes de cargar el recorte, para no sumar VRAM.
    del pipe
    gc.collect()
    torch.cuda.empty_cache()

    from PIL import Image
    from generate import cut_background, load_cutter
    cutter = load_cutter()
    for job, p in raws:
        if job.get("cut"):
            t = time.perf_counter()
            cut_background(cutter, Image.open(p)).save(out / f"{p.stem}_cut.png")
            print(json.dumps({"name": p.stem, "cut_s": round(time.perf_counter() - t, 2)}), flush=True)
    print("OK", out, flush=True)


if __name__ == "__main__":
    main()

