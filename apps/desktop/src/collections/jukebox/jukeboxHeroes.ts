const files = import.meta.glob<string>("../../assets/rocola/personaje-*.webp", { eager: true, query: "?url", import: "default" });

/** El personaje sin fondo de un género, si tiene uno: va sobre un fondo animado (JukeboxAmbience). */
export const heroOf = (art: string): string | undefined => files[`../../assets/rocola/personaje-${art}.webp`];
