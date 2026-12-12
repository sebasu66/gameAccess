/**
 * Los lomos pintados para los juegos de la librería incluida (generados con ComfyUI, Seba, 2026-12-09). El nombre de
 * cada archivo es el id de Steam del juego: para sumar otro, alcanza con dejar su imagen en `assets/estante/lomos`.
 */
const FILES = import.meta.glob<string>("../../assets/estante/lomos/*.webp", { eager: true, import: "default" });
const ART = new Map(Object.entries(FILES).map(([path, url]) => [Number(path.slice(path.lastIndexOf("/") + 1, -".webp".length)), url]));

export const spineArt = (appId?: number | null) => (appId ? ART.get(appId) : undefined);
