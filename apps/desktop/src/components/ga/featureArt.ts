/**
 * Las ilustraciones de las funciones, como la cabecera de un artículo de revista (Seba, 2026-11-30). Alcanza con dejar
 * el archivo en `src/assets/revista/` con su nombre: el empaquetador lo recoge solo. Sin archivo, no hay cabecera.
 * Los nombres y el formato están en `src/assets/revista/LEEME.md`.
 */
const files = import.meta.glob("../../assets/revista/*.{webp,png,jpg,jpeg,avif}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export type FeatureArtName = "control-parental" | "perfil-gustos" | "faq" | "novedades" | "soporte" | "cuenta" | "suscripcion" | "ayuda";

/** Dónde está el personaje, de 0 (borde izquierdo) a 100 (borde derecho): la franja cerrada, angosta, encuadra ahí. */
const FOCUS: Partial<Record<FeatureArtName, string>> = { faq: "34% 50%", novedades: "-4cqw 14cqh" };
export const featureArtFocus = (name: FeatureArtName): string | undefined => FOCUS[name];

export const featureArt = (name: FeatureArtName): string | undefined =>
  Object.entries(files).find(([path]) => path.split("/").pop()!.replace(/\.\w+$/, "") === name)?.[1];
