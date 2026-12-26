"""Verifica lucida-web-1024-fp16.onnx con el mismo preprocesamiento que adorn/backgroundRemoval.ts y lo compara con el
recorte de Lucida en PyTorch (generate.py).

  .venv\\Scripts\\python.exe onnx_check.py <imagen> <recorte_pytorch.png>
"""
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

HERE = Path(__file__).resolve().parent
URL = "https://huggingface.co/tomohisa/lucida-web/resolve/main/lucida-web-1024-fp16.onnx"
MODEL = HERE / "models" / "lucida-web-1024-fp16.onnx"
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

if not MODEL.exists():
    t = time.perf_counter()
    urllib.request.urlretrieve(URL, MODEL)
    print(f"descargado {MODEL.stat().st_size / 1e6:.0f} MB en {time.perf_counter() - t:.0f} s")

src = Image.open(sys.argv[1]).convert("RGB")
small = np.asarray(src.resize((1024, 1024), Image.BILINEAR), dtype=np.float32) / 255
x = ((small - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float16)

sess = ort.InferenceSession(str(MODEL), providers=ort.get_available_providers())
inp, out = sess.get_inputs()[0], sess.get_outputs()[0]
print("providers", sess.get_providers(), "| in", inp.name, inp.type, inp.shape, "| out", out.name, out.type, out.shape)
t = time.perf_counter()
alpha = sess.run([out.name], {inp.name: x})[0].astype(np.float32)[0, 0]
print(f"inferencia {time.perf_counter() - t:.1f} s, alfa min {alpha.min():.3f} max {alpha.max():.3f}")

mask = Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8)).resize(src.size, Image.BILINEAR)
cut = src.copy()
cut.putalpha(mask)
dest = HERE / "out" / "onnx_check_cut.png"
cut.save(dest)

ref = np.asarray(Image.open(sys.argv[2]).convert("RGBA"))[..., 3].astype(np.float32) / 255
mine = np.asarray(mask, dtype=np.float32) / 255
iou = ((mine > .5) & (ref > .5)).sum() / max(1, ((mine > .5) | (ref > .5)).sum())
print(f"vs PyTorch: MAE {np.abs(mine - ref).mean():.4f}, IoU {iou:.4f} -> {dest}")
