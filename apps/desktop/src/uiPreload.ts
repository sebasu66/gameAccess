/**
 * La precarga de las imágenes de la interfaz (Seba, 2026-12-02): antes de entrar, la aplicación baja y decodifica las
 * imágenes de sus pantallas (portada de Game Access, iconos, tarjetas de plan, colecciones, texturas) para que después
 * la navegación sea instantánea. Nunca retiene la entrada más de `LIMIT_MS`: lo que no llegó se carga como siempre.
 */
const ASSETS = import.meta.glob("./assets/**/*.{webp,png,jpg,jpeg,avif}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const TEXTURES = ["/textures/glass-scratches.jpg", "/textures/scratches.jpg", "/textures/scratches-dark.jpg"];
const LIMIT_MS = 8000;
// Keep the UI images alive for this session after decoding: later pages reuse them.
const retainedUiImages = new Map<string, HTMLImageElement>();

export const UI_IMAGES: readonly string[] = [...Object.values(ASSETS), ...TEXTURES];

const load = (src: string) => new Promise<void>(resolve => {
  if (retainedUiImages.has(src)) { resolve(); return; }
  const image = new Image();
  image.onload = () => { void image.decode().catch(() => undefined).finally(() => { retainedUiImages.set(src, image); resolve(); }); };
  image.onerror = () => resolve();
  image.src = src;
});

/** Carga todas las imágenes de la interfaz; `onProgress` recibe cuántas van de cuántas. Siempre termina. */
export async function preloadUiImages(onProgress: (done: number, total: number) => void): Promise<void> {
  const total = UI_IMAGES.length;
  let done = 0;
  onProgress(0, total);
  const all = Promise.all(UI_IMAGES.map(src => load(src).then(() => { done++; onProgress(done, total); })));
  await Promise.race([all, new Promise<void>(resolve => window.setTimeout(resolve, LIMIT_MS))]);
}
