/**
 * La precarga de las imágenes de la interfaz (Seba, 2026-12-02): antes de entrar, la aplicación baja y decodifica las
 * imágenes de sus pantallas (portada de Game Access, iconos, tarjetas de plan, colecciones, texturas) para que después
 * la navegación sea instantánea. Nunca retiene la entrada más de `LIMIT_MS`: lo que no llegó se carga como siempre.
 */
import { savedSlantImageSources } from "./components/ga/slantArt";
import { loadSessionImage } from "./sessionImages";

const ASSETS = import.meta.glob("./assets/**/*.{webp,png,jpg,jpeg,avif}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const TEXTURES = ["/textures/glass-scratches.jpg", "/textures/scratches.jpg", "/textures/scratches-dark.jpg"];
const LIMIT_MS = 8000;
export const UI_IMAGES: readonly string[] = [...Object.values(ASSETS), ...TEXTURES];

/** Carga todas las imágenes de la interfaz; `onProgress` recibe cuántas van de cuántas. Siempre termina. */
export async function preloadUiImages(onProgress: (done: number, total: number) => void): Promise<void> {
  const sources = [...new Set([...savedSlantImageSources("game-access"), ...UI_IMAGES])];
  const total = sources.length;
  let next = 0, done = 0, wait = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  onProgress(0, total);
  const worker = async () => {
    while (next < total) {
      await loadSessionImage(sources[next++]);
      done++;
      if (wait) onProgress(done, total);
    }
  };
  const all = Promise.all(Array.from({ length: Math.min(8, total) }, worker));
  await Promise.race([all, new Promise<void>(resolve => { timer = setTimeout(resolve, LIMIT_MS); })]);
  wait = false;
  clearTimeout(timer);
}
