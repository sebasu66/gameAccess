/**
 * Elegir una imagen para una colección: en la app el diálogo abre en la biblioteca de imágenes (gallery.ts). En la vista
 * previa del navegador no hay carpeta: se usa el selector de archivos de la pantalla.
 */
import { invoke } from "@tauri-apps/api/core";
import { hasTauriRuntime } from "../native";
import { galleryFolder, loadGallery } from "./gallery";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml" };

export async function pickPicture(browserInput: HTMLInputElement | null, filterName: string, use: (file: File) => void): Promise<void> {
  if (!hasTauriRuntime()) { browserInput?.click(); return; }
  const { open } = await import("@tauri-apps/plugin-dialog");
  await loadGallery();
  const path = await open({ multiple: false, directory: false, defaultPath: galleryFolder(), filters: [{ name: filterName, extensions: Object.keys(TYPES) }] });
  if (typeof path !== "string") return;
  const bytes = await invoke<ArrayBuffer>("read_picture", { path });
  const name = path.split(/[\\/]/).pop() ?? "picture";
  use(new File([bytes], name, { type: TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ?? "image/png" }));
}
