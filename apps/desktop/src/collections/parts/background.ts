/**
 * El **fondo** de un marco (Seba, 2026-12-05): un color liso, un degradé o una imagen. Es un componente aparte porque lo
 * llevan todos los marcos (banner, columnas, paneles); lo dibuja PartBackground.tsx, que también trae su editor.
 */
export const BACKGROUND_KINDS = ["none", "color", "gradient", "image"] as const;
export type BackgroundKind = (typeof BACKGROUND_KINDS)[number];

export interface PartBackground {
  kind: BackgroundKind;
  color: string;
  /** El segundo color del degradé. */
  color2: string;
  /** El ángulo del degradé, en grados. */
  angle: number;
  /** La opacidad de cada color (el del degradé y el liso usan el primero y el segundo), de 0 a 1; en una imagen, la de la imagen. */
  alpha: number;
  alpha2: number;
  art?: string;
}

export const NO_BACKGROUND: PartBackground = { kind: "none", color: "#2a2a36", color2: "#0c0c12", angle: 160, alpha: 1, alpha2: 1 };

const hex = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

/** Lo guardado, leído con desconfianza: lo desconocido vuelve a lo de fábrica. */
export function readBackground(raw: unknown): PartBackground {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const angle = typeof from.angle === "number" && Number.isFinite(from.angle) ? Math.min(360, Math.max(0, from.angle)) : NO_BACKGROUND.angle;
  const unit = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
  return {
    alpha: unit(from.alpha), alpha2: unit(from.alpha2),
    kind: (BACKGROUND_KINDS as readonly unknown[]).includes(from.kind) ? from.kind as BackgroundKind : "none",
    color: hex(from.color, NO_BACKGROUND.color), color2: hex(from.color2, NO_BACKGROUND.color2), angle,
    art: typeof from.art === "string" ? from.art : undefined,
  };
}

/** La imagen del fondo, para contar su peso antes de guardar. */
export const backgroundPictures = (bg: PartBackground): Array<string | undefined> => [bg.kind === "image" ? bg.art : undefined];

/** Un color con su opacidad, para CSS. */
export const withAlpha = (color: string, alpha: number) => alpha >= 1 ? color : `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;
