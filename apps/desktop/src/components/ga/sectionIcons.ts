/**
 * Los iconos de las secciones de Game Access (la hoja de Seba, 2026-12-02): un dibujo de línea crema dentro de un
 * círculo, con fondo transparente, en `src/assets/iconos/<nombre>.webp`. Reemplazan al número de cada franja.
 */
const files = import.meta.glob("../../assets/iconos/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export type SectionIconName = "faq" | "novedades" | "soporte" | "cuenta" | "suscripcion" | "ayuda" | "integracion";

export const sectionIcon = (name: SectionIconName): string | undefined =>
  Object.entries(files).find(([path]) => path.split("/").pop()!.replace(/\.\w+$/, "") === name)?.[1];
