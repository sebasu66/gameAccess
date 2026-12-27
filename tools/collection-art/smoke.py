"""Banda de humo oscuro y parejo que se repite sin costura a lo ancho (ruido filtrado en frecuencia)."""
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 2048, 512
OUT = Path(__file__).resolve().parents[2] / "examples/colecciones-libreria/art/humo.webp"

rng = np.random.default_rng(7)
fy = np.fft.fftfreq(H)[:, None] * H
fx = np.fft.fftfreq(W)[None, :] * W / 2.2   # volutas más anchas que altas
radius = np.sqrt(fx ** 2 + fy ** 2)
radius[0, 0] = 1
spectrum = np.fft.fft2(rng.standard_normal((H, W))) / radius ** 1.6
spectrum[radius < 3] = 0   # sin manchas grandes: así no quedan zonas negras ni huecos
noise = np.fft.ifft2(spectrum).real
noise /= noise.std()
wisps = np.tanh(noise * .8)   # entre -1 y 1

fall = np.clip(np.sin(np.linspace(0, np.pi, H)) * 1.5, 0, 1) ** 1.4   # pareja en el medio, suave en los bordes
alpha = (np.clip(.56 + .17 * wisps, 0, 1) * fall[:, None] * 255).astype(np.uint8)
shade = (14 - 7 * wisps).astype(np.uint8)
rgba = np.dstack([shade, shade, (shade * 1.2).astype(np.uint8), alpha])
Image.fromarray(rgba, "RGBA").save(OUT, quality=85)
print(OUT, OUT.stat().st_size)
a = alpha[H // 4: 3 * H // 4].mean(axis=0) / 255
print("opacidad por columna (min, media, max):", a.min().round(2), a.mean().round(2), a.max().round(2))
