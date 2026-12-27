import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import SteamGridDialog from "./SteamGridDialog";
import { useI18n } from "../i18n";
import { hasTauriRuntime } from "../native";
import { galleryFolder, galleryRefOfFile, loadGallery } from "../collections/gallery";

/**
 * Una imagen guardada adentro de la colección tiene tope de peso (COLLECTION_ART_MAX). En vez de rechazar una foto grande,
 * se achica: se redibuja más chica y se vuelve a comprimir hasta que entre (Seba, 2026-12-05). Los gif se dejan como están.
 */
const SHRINK_LIMIT = 700_000;
export async function shrinkPicture(source: string): Promise<string> {
  if (source.length <= SHRINK_LIMIT || source.startsWith("data:image/gif")) return source;
  const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("image")); image.src = source; }).catch(() => undefined);
  if (!image.naturalWidth) return source;
  let scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = source.startsWith("data:image/png") && attempt < 2;
    const out = canvas.toDataURL(png ? "image/png" : "image/webp", .85);
    if (out.length <= SHRINK_LIMIT) return out;
    scale *= .75;
  }
  return source;
}

/**
 * Elegir una imagen del disco: en la app el diálogo abre en la biblioteca de imágenes (gallery.ts). Una de la biblioteca
 * queda como referencia `gallery:`; cualquier otra, como su ruta. En la vista previa queda la imagen misma.
 */
export function usePicturePicker(onPick: (source: string) => void) {
  const { t } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const pick = async () => {
    if (!hasTauriRuntime()) { file.current?.click(); return; }
    const { open } = await import("@tauri-apps/plugin-dialog");
    await loadGallery();
    const picked = await open({ multiple: false, directory: false, defaultPath: galleryFolder(), filters: [{ name: t("artImagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
    if (typeof picked !== "string") return;
    // Una imagen recién copiada a la biblioteca tiene que aparecer en las miniaturas.
    await loadGallery();
    onPick(galleryRefOfFile(picked) ?? picked);
  };
  const read = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    const reader = new FileReader();
    reader.onload = () => { void shrinkPicture(String(reader.result)).then(onPick); };
    reader.readAsDataURL(chosen);
  };
  const [grid, setGrid] = useState(false);
  const input: ReactNode = <><input ref={file} className="ga-visually-hidden" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={read} />{grid ? <SteamGridDialog onPick={url => { setGrid(false); onPick(url); }} onClose={() => setGrid(false)} /> : null}</>;
  return { pick: () => void pick(), steamGrid: () => setGrid(true), input };
}
