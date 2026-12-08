/**
 * Las imágenes que **vienen con la aplicación** para armar colecciones: entran en el instalador con el resto de la
 * interfaz. Basta con dejar un archivo en `assets/colecciones/<juego de imágenes>/<tipo>/`; el tipo es `fondos`,
 * `recortes` (con transparencia) o `juegos` (la imagen de una franja).
 *
 * Lo que se guarda en una colección es la **referencia** (`gallery:carreras/recortes/auto-27`) y no la dirección del
 * archivo, que cambia con cada versión.
 */
export const GALLERY_KINDS = ["fondos", "recortes", "juegos", "personajes", "iconos", "varios"] as const;
export type GalleryKind = (typeof GALLERY_KINDS)[number];
export interface GalleryPicture { ref: string; set: string; kind: GalleryKind; name: string; url: string }

const PREFIX = "gallery:";
const files = import.meta.glob("../assets/colecciones/*/*/*.{webp,png,jpg,jpeg,avif,svg}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export const GALLERY: readonly GalleryPicture[] = Object.entries(files).flatMap(([path, url]) => {
  const [set, kind, file] = path.split("/").slice(-3);
  if (!(GALLERY_KINDS as readonly string[]).includes(kind)) return [];
  const name = file.replace(/\.[a-z]+$/i, "");
  return [{ ref: `${PREFIX}${set}/${kind}/${name}`, set, kind: kind as GalleryKind, name, url }];
}).sort((a, b) => a.ref.localeCompare(b.ref));

/** Everything that can go in a picture layer: all of them but the strips' pictures, which are for the strips. */
export const GALLERY_LAYER_KINDS = GALLERY_KINDS.filter(kind => kind !== "juegos");
export const galleryByKind = (kind: GalleryKind) => GALLERY.filter(picture => picture.kind === kind);

export const galleryRef = (set: string, kind: GalleryKind, name: string) => `${PREFIX}${set}/${kind}/${name}`;
export const isGalleryRef = (source: string) => source.startsWith(PREFIX);
export const galleryUrl = (ref: string) => GALLERY.find(picture => picture.ref === ref)?.url;
export const galleryPictures = (set: string, kind: GalleryKind) => GALLERY.filter(picture => picture.set === set && picture.kind === kind);
