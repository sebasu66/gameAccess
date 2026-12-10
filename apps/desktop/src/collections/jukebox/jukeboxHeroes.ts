const files = import.meta.glob<string>("../../assets/rocola/personaje-*.webp", { eager: true, query: "?url", import: "default" });

/** El personaje sin fondo de un género, si tiene uno: va sobre un fondo animado (JukeboxAmbience). */
export const heroOf = (art: string): string | undefined => files[`../../assets/rocola/personaje-${art}.webp`];

const dials = import.meta.glob<string>(["../../assets/rocola/dial-*/*.webp", "../../assets/rocola/dial-*/full/*.webp"], { eager: true, query: "?url", import: "default" });

/** `full`: la imagen llena todo el cuadrado y el círculo la recorta; si no, trae dibujado su propio cuarto de círculo. */
export interface DialArt { src: string; full: boolean }

/**
 * El dial ilustrado de un género, con su título dibujado: hay uno por idioma (`assets/rocola/dial-es`, `dial-en`…),
 * con el id del género por nombre; las imágenes que llenan el cuadrado van en la subcarpeta `full`. Un género o un
 * idioma sin imagen usa su personaje y el nombre que escribe la aplicación.
 */
export function dialOf(genre: string, locale: string): DialArt | undefined {
  const full = dials[`../../assets/rocola/dial-${locale}/full/${genre}.webp`];
  const src = full ?? dials[`../../assets/rocola/dial-${locale}/${genre}.webp`];
  return src ? { src, full: Boolean(full) } : undefined;
}
