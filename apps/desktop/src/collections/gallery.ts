/**
 * La **biblioteca de imágenes** para armar colecciones. No va empaquetada con la interfaz: son archivos sueltos en una
 * carpeta del jugador (`picture_library.rs`), que puede reemplazarlos y agregar los suyos en
 * `<juego de imágenes>/<tipo>/`; el tipo es `fondos`, `recortes` (con transparencia), `juegos` (la imagen de una
 * franja), `personajes`, `iconos` o `varios`. La que viene con el instalador está en `apps/desktop/biblioteca-imagenes`.
 *
 * Lo que se guarda en una colección es la **referencia** (`gallery:carreras/recortes/auto-27`) y no la dirección del
 * archivo, que cambia de una PC a otra.
 */
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { hasTauriRuntime } from "../native";

export const GALLERY_KINDS = ["fondos", "recortes", "juegos", "personajes", "iconos", "varios"] as const;
export type GalleryKind = (typeof GALLERY_KINDS)[number];
export interface GalleryPicture { ref: string; set: string; kind: GalleryKind; name: string; url: string; path?: string }

const PREFIX = "gallery:";

/** Filled by `loadGallery`, in place: whoever reads it at render time sees what is in the folder now. */
export const GALLERY: GalleryPicture[] = [];
let folder: string | undefined;

function picture(set: string, kind: string, file: string, url: string, path?: string): GalleryPicture[] {
  if (!(GALLERY_KINDS as readonly string[]).includes(kind)) return [];
  const name = file.replace(/\.[a-z]+$/i, "");
  return [{ ref: `${PREFIX}${set}/${kind}/${name}`, set, kind: kind as GalleryKind, name, url, path }];
}

async function read(): Promise<GalleryPicture[]> {
  if (hasTauriRuntime()) {
    const library = await invoke<{ folder: string; pictures: Array<{ set: string; kind: string; file: string; path: string }> }>("collection_library");
    folder = library.folder;
    return library.pictures.flatMap(item => picture(item.set, item.kind, item.file, convertFileSrc(item.path), item.path));
  }
  // The browser preview (development only) has no folder to read: Vite serves the repository's (vite.config.ts).
  const { default: files } = await import("virtual:picture-library");
  return files.flatMap(path => {
    const [set, kind, file] = path.split("/");
    return picture(set, kind, file, `${import.meta.env.BASE_URL}biblioteca-imagenes/${path}`);
  });
}

/** Reads the folder again. A failure leaves what there was: the app works without pictures. */
export async function loadGallery(): Promise<void> {
  try {
    const found = await read();
    GALLERY.splice(0, GALLERY.length, ...found.sort((a, b) => a.ref.localeCompare(b.ref)));
  } catch (error) {
    console.warn("picture library", error);
  }
}

/** Where the player's pictures are, once the library was read inside the app. */
export const galleryFolder = () => folder;
/** The reference of a file that is part of the library. */
export const galleryRefOfFile = (path: string) => GALLERY.find(item => item.path?.toLowerCase() === path.toLowerCase())?.ref;

/** Everything that can go in a picture layer: all of them but the strips' pictures, which are for the strips. */
export const GALLERY_LAYER_KINDS = GALLERY_KINDS.filter(kind => kind !== "juegos");
export const galleryByKind = (kind: GalleryKind) => GALLERY.filter(picture => picture.kind === kind);

export const galleryRef = (set: string, kind: GalleryKind, name: string) => `${PREFIX}${set}/${kind}/${name}`;
export const isGalleryRef = (source: string) => source.startsWith(PREFIX);
export const galleryUrl = (ref: string) => GALLERY.find(picture => picture.ref === ref)?.url;
export const galleryPictures = (set: string, kind: GalleryKind) => GALLERY.filter(picture => picture.set === set && picture.kind === kind);
