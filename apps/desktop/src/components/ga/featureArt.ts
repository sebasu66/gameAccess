/**
 * Las ilustraciones de las funciones, como la cabecera de un artículo de revista (Seba, 2026-11-30). Alcanza con dejar
 * el archivo en `src/assets/revista/` con su nombre: el empaquetador lo recoge solo. Sin archivo, no hay cabecera.
 * Los nombres y el formato están en `src/assets/revista/LEEME.md`.
 */
const files = import.meta.glob("../../assets/revista/*.{webp,png,jpg,jpeg,avif}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export type FeatureArtName = "control-parental" | "perfil-gustos" | "centro" | "faq" | "novedades" | "soporte" | "cuenta" | "suscripcion" | "ayuda";

export const featureArt = (name: FeatureArtName): string | undefined =>
  Object.entries(files).find(([path]) => path.split("/").pop()!.replace(/\.\w+$/, "") === name)?.[1];
