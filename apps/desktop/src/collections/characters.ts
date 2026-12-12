/**
 * Los personajes que vienen con la aplicación para el panel del costado de una colección (Seba, 2026-11-27).
 *
 * **Dónde van las imágenes: `apps/desktop/src/assets/personajes/`.** Lo que esté ahí aparece solo —no hay ninguna
 * lista que mantener—: el empaquetador las recoge en la compilación, les pone su huella y las mete en el
 * instalador. Sirven `.webp`, `.png`, `.jpg` y `.avif`; conviene que sean verticales, con el personaje recortado
 * contra fondo transparente o parejo, porque el panel las apoya abajo y las desvanece contra el borde.
 *
 * Mientras esa carpeta esté vacía, se usan las cuatro figuras de la escena que ya trae la aplicación
 * (`public/styles/escena/fig-*-vertical.webp`), así el panel nunca abre sin nadie.
 */

export interface Character { id: string; name: string; src: string }

const files = import.meta.glob("../assets/personajes/*.{webp,png,jpg,jpeg,avif}", { eager: true, import: "default" }) as Record<string, string>;

/** El nombre sale del archivo: `dama-de-neon.webp` → «Dama de neon». */
const nameOf = (id: string) => {
  const words = id.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const own: Character[] = Object.entries(files)
  .map(([path, src]) => {
    const id = path.split("/").pop()?.replace(/\.[^.]+$/, "") ?? path;
    return { id, name: nameOf(id), src };
  })
  .sort((a, b) => a.name.localeCompare(b.name, "es"));

/** Las figuras de la escena, que ya están en la aplicación: lo que hay hasta que la carpeta tenga algo. */
const scene: Character[] = ["gameaccess", "libreria", "catalogo", "config"]
  .map(id => ({ id: `escena-${id}`, name: nameOf(id), src: `/styles/escena/fig-${id}-vertical.webp` }));

export const CHARACTERS: readonly Character[] = own.length ? own : scene;
/** Con el que abre un panel al que todavía no le eligieron ninguno. */
export const DEFAULT_CHARACTER = CHARACTERS[0]?.id ?? "";
export const characterArt = (id: string | undefined): string | undefined =>
  CHARACTERS.find(each => each.id === (id || DEFAULT_CHARACTER))?.src;
