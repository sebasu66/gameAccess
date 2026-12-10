const files = import.meta.glob<string>("../../assets/rocola/personaje-*.webp", { eager: true, query: "?url", import: "default" });

/** El personaje sin fondo de un género, si tiene uno: va sobre un fondo animado (JukeboxAmbience). */
export const heroOf = (art: string): string | undefined => files[`../../assets/rocola/personaje-${art}.webp`];

const dials = import.meta.glob<string>("../../assets/rocola/dial-*/*.webp", { eager: true, query: "?url", import: "default" });

/**
 * El dial ilustrado de un género, con su título dibujado: hay uno por idioma (`assets/rocola/dial-es`, `dial-en`…),
 * con el id del género por nombre. Un género o un idioma sin imagen usa su personaje y el nombre que escribe la
 * aplicación.
 */
export const dialOf = (genre: string, locale: string): string | undefined => dials[`../../assets/rocola/dial-${locale}/${genre}.webp`];
