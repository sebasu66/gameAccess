/**
 * Quitar el fondo de una imagen (Seba, 2026-12-08): Lucida, un modelo de recorte basado en BiRefNet (licencia MIT), corre
 * dentro de la ventana con ONNX Runtime Web sobre WebGPU. No viene con la app: pesa ~450 MB y se baja una sola vez, cuando
 * el jugador lo pide, a la caché de la ventana. Sin WebGPU la opción no se ofrece (por CPU tarda demasiado).
 *
 * Modelo: tomohisa/lucida-web (conversión de egeorcun/lucida para WebGPU). Entrada fija 1×3×1024×1024 en float16, RGB
 * normalizado como ImageNet; salida `alpha` 1×1×1024×1024 entre 0 y 1 (su ficha: lucida-web-1024-fp16.json).
 */
import type { InferenceSession } from "onnxruntime-web";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";

export const BACKGROUND_MODEL_URL = "https://huggingface.co/tomohisa/lucida-web/resolve/main/lucida-web-1024-fp16.onnx";
export const BACKGROUND_MODEL_BYTES = 472_598_492;
const CACHE_NAME = "ga-background-model-v1";
const SIDE = 1024;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

type GpuNavigator = Navigator & { gpu?: { requestAdapter(): Promise<unknown | null> } };

let support: Promise<boolean> | null = null;
/** True when this PC can run the model (WebGPU with an adapter). Asked once. */
export function canRemoveBackground(): Promise<boolean> {
  support ??= (async () => {
    const gpu = (navigator as GpuNavigator).gpu;
    if (!gpu) return false;
    try { return Boolean(await gpu.requestAdapter()); } catch { return false; }
  })();
  return support;
}

/** Without the Cache API (a page that is not a secure context) the model is kept only while the window is open. */
let inMemory: ArrayBuffer | null = null;
const cacheStorage = (): CacheStorage | null => (typeof caches === "undefined" ? null : caches);

/** True when the model is already on this PC. */
export async function backgroundModelReady(): Promise<boolean> {
  if (inMemory) return true;
  const store = cacheStorage();
  if (!store) return false;
  try { return Boolean(await (await store.open(CACHE_NAME)).match(BACKGROUND_MODEL_URL)); } catch { return false; }
}

/** Downloads the model once and keeps it; `onProgress` gets the bytes received so far and the total. */
export async function downloadBackgroundModel(onProgress: (received: number, total: number) => void, signal?: AbortSignal): Promise<void> {
  const response = await fetch(BACKGROUND_MODEL_URL, { signal });
  if (!response.ok || !response.body) throw new Error(`download ${response.status}`);
  const total = Number(response.headers.get("content-length")) || BACKGROUND_MODEL_BYTES;
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.byteLength;
    onProgress(received, total);
  }
  if (received < total) throw new Error("download incomplete");
  const blob = new Blob(parts as BlobPart[], { type: "application/octet-stream" });
  const store = cacheStorage();
  if (store) await (await store.open(CACHE_NAME)).put(BACKGROUND_MODEL_URL, new Response(blob));
  else inMemory = await blob.arrayBuffer();
}

let session: Promise<InferenceSession> | null = null;
async function loadSession(): Promise<InferenceSession> {
  session ??= (async () => {
    const ort = await import("onnxruntime-web/webgpu");
    ort.env.wasm.wasmPaths = { wasm: wasmUrl };
    ort.env.wasm.numThreads = 1;               // threads need a cross-origin-isolated page; the GPU does the work
    let model = inMemory;
    if (!model) {
      const stored = await (await cacheStorage()?.open(CACHE_NAME))?.match(BACKGROUND_MODEL_URL);
      if (!stored) throw new Error("model missing");
      model = await stored.arrayBuffer();
    }
    return ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["webgpu"], graphOptimizationLevel: "all" });
  })();
  session.catch(() => { session = null; });
  return session;
}

/** float32 → float16 bits (round to nearest). */
function toHalf(value: number): number {
  const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  f[0] = value;
  const x = u[0], sign = (x >>> 16) & 0x8000;
  let exp = ((x >>> 23) & 0xff) - 127 + 15;
  const mant = x & 0x7fffff;
  if (exp <= 0) return exp < -10 ? sign : sign | ((((mant | 0x800000) >> (1 - exp)) + 0x1000) >> 13);
  if (exp >= 31) return sign | 0x7c00;
  const half = sign | (exp << 10) | (mant >> 13);
  return (mant & 0x1000) ? half + 1 : half;
}

/** float16 bits → float32. */
function fromHalf(bits: number): number {
  const exp = (bits >> 10) & 0x1f, mant = bits & 0x3ff, sign = bits & 0x8000 ? -1 : 1;
  if (exp === 0) return sign * mant * 2 ** -24;
  if (exp === 31) return mant ? NaN : sign * Infinity;
  return sign * (1 + mant / 1024) * 2 ** (exp - 15);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = url;
  });
}

/**
 * Removes the background of a picture the page can load (a data URL or an address `readOwnPicture` gave) and returns a
 * PNG with a transparent background, at the picture's own size.
 */
export async function removeBackground(url: string): Promise<string> {
  const [model, image] = await Promise.all([loadSession(), loadImage(url)]);
  const width = image.naturalWidth, height = image.naturalHeight;

  // The model's input: the picture squeezed to 1024 × 1024, normalized, channels first, float16.
  const small = document.createElement("canvas");
  small.width = SIDE; small.height = SIDE;
  const sctx = small.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(image, 0, 0, SIDE, SIDE);
  const pixels = sctx.getImageData(0, 0, SIDE, SIDE).data;
  const input = new Uint16Array(3 * SIDE * SIDE);
  for (let i = 0, plane = SIDE * SIDE; i < plane; i++) {
    for (let c = 0; c < 3; c++) input[c * plane + i] = toHalf((pixels[i * 4 + c] / 255 - MEAN[c]) / STD[c]);
  }
  const { Tensor } = await import("onnxruntime-web/webgpu");
  const outputs = await model.run({ [model.inputNames[0]]: new Tensor("float16", input, [1, 3, SIDE, SIDE]) });
  const alpha = outputs[model.outputNames[0]].data as ArrayLike<number>;
  const halfBits = alpha instanceof Uint16Array;     // float16 comes as raw bits, unless the window has Float16Array

  // The mask as a 1024 × 1024 picture, stretched back to the original size, becomes the picture's alpha.
  const mask = sctx.createImageData(SIDE, SIDE);
  for (let i = 0; i < SIDE * SIDE; i++) {
    const a = halfBits ? fromHalf(alpha[i]) : alpha[i];
    mask.data[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
  }
  sctx.putImageData(mask, 0, 0);
  const out = document.createElement("canvas");
  out.width = width; out.height = height;
  const octx = out.getContext("2d")!;
  octx.drawImage(image, 0, 0);
  octx.globalCompositeOperation = "destination-in";
  octx.drawImage(small, 0, 0, width, height);
  return out.toDataURL("image/png");
}
