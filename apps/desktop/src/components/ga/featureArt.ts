/**
 * Las ilustraciones de las funciones, como la cabecera de un artículo de revista (Seba, 2026-11-30). Alcanza con dejar
 * el archivo en `src/assets/revista/` con su nombre: el empaquetador lo recoge solo. Sin archivo, no hay cabecera.
 * Los nombres y el formato están en `src/assets/revista/LEEME.md`.
 */
const files = import.meta.glob("../../assets/revista/*.{webp,png,jpg,jpeg,avif}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export type FeatureArtName = "control-parental" | "perfil-gustos" | "faq" | "novedades" | "soporte" | "cuenta" | "suscripcion" | "ayuda" | "configuracion";

/** Solo porcentajes, como en todas: una medida fija (px, cqh) haría que esta foto se adapte distinto al cambiar el tamaño de la ventana (Seba, 2026-12-05).
 * Dónde está el personaje, de 0 (borde izquierdo) a 100 (borde derecho): la franja cerrada, angosta, encuadra ahí. */
const FOCUS: Partial<Record<FeatureArtName, string>> = { faq: "34% 50%", novedades: "25% 50%" };
/** Cómo dejó Seba cada foto con el lápiz de la portada (2026-12-02; Novedades, 2026-12-05): corrimiento en % de la portada y zoom. Es lo que se ve hasta que alguien la mueva. */
const PLACE: Partial<Record<FeatureArtName, { dx: number; dy: number; zoom: number }>> = {
  faq: { dx: 0.1, dy: 6.59, zoom: 1.3225 }, novedades: { dx: -6.77, dy: 45.02, zoom: 2.0114 }, soporte: { dx: -0.2, dy: 15.74, zoom: 1.3225 },
  cuenta: { dx: 0.27, dy: 10.8, zoom: 1.3225 }, suscripcion: { dx: -0.91, dy: 49.59, zoom: 2.3131 },
};
export const featureArtPlace = (name: FeatureArtName) => PLACE[name];
export const featureArtFocus = (name: FeatureArtName): string | undefined => FOCUS[name];

export const featureArt = (name: FeatureArtName): string | undefined =>
  Object.entries(files).find(([path]) => path.split("/").pop()!.replace(/\.\w+$/, "") === name)?.[1];
