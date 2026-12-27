import type { CSSProperties } from "react";
import type { AdornLayer } from "./adorn";

/**
 * From a layer's properties to CSS (AdornStage.tsx). The effects that follow the drawn shape (color adjustments, shadow,
 * blur) go in one `filter` on the outer box; the transform goes on the drawing; text and picture have their own pieces.
 * Lengths are fractions of the box's width (`cqw`), so a composition looks the same at any size.
 */
const cq = (tenths: number) => `${(tenths * .1).toFixed(3)}cqw`;
const mix = (color: string, alpha: number) => `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;

export function layerFilter(layer: AdornLayer, blur: number): string | undefined {
  const parts: string[] = [];
  if (layer.brightness !== 100) parts.push(`brightness(${layer.brightness}%)`);
  if (layer.contrast !== 100) parts.push(`contrast(${layer.contrast}%)`);
  if (layer.saturate !== 100) parts.push(`saturate(${layer.saturate}%)`);
  if (layer.hue) parts.push(`hue-rotate(${layer.hue}deg)`);
  if (layer.gray) parts.push(`grayscale(${layer.gray})`);
  if (layer.sepia) parts.push(`sepia(${layer.sepia})`);
  if (layer.invert) parts.push(`invert(${layer.invert})`);
  if (layer.shadowAlpha) parts.push(`drop-shadow(${cq(layer.shadowX)} ${cq(layer.shadowY)} ${cq(layer.shadowBlur)} ${mix(layer.shadowColor, layer.shadowAlpha)})`);
  if (blur) parts.push(`blur(${blur.toFixed(1)}px)`);
  return parts.length ? parts.join(" ") : undefined;
}

/** Rotation, skew, stretch and mirrors, around the center of the drawing. */
export function layerTransform(layer: AdornLayer): CSSProperties {
  const parts: string[] = [];
  if (layer.rotate) parts.push(`rotate(${layer.rotate}deg)`);
  if (layer.skewX || layer.skewY) parts.push(`skew(${layer.skewX}deg, ${layer.skewY}deg)`);
  const sx = layer.flip ? -1 : 1, sy = (layer.flipY ? -1 : 1) * layer.stretch / 100;
  if (sx !== 1 || sy !== 1) parts.push(`scale(${sx}, ${sy})`);
  return parts.length ? { transform: parts.join(" ") } : {};
}

/** The box behind a text, and the letters themselves (weight, style, spacing, gradient, outline). */
export function textBoxStyle(layer: AdornLayer): CSSProperties {
  const em = layer.boxPad / 10;
  return {
    textAlign: layer.align, ...(layer.boxAlpha ? { background: mix(layer.boxColor, layer.boxAlpha), padding: `${em}em ${em * 2}em`, borderRadius: `${layer.boxRadius / 10}em` } : {}),
  };
}
export function textInkStyle(layer: AdornLayer): CSSProperties {
  const style: CSSProperties = {
    fontWeight: layer.weight, fontStyle: layer.italic ? "italic" : undefined, textDecoration: layer.underline ? "underline" : undefined,
    textTransform: layer.upper ? "uppercase" : undefined, letterSpacing: layer.spacing ? `${layer.spacing / 100}em` : undefined, lineHeight: layer.leading,
    color: layer.color,
  };
  // The gradient is drawn by a copy of the text over it (adorn.css), so the outline can stay under the fill.
  if (layer.gradient) (style as Record<string, string>)["--ga-adorn-grad"] = `linear-gradient(${layer.angle}deg, ${layer.color} ${Math.round((1 - layer.gradient) * 100)}%, ${layer.color2})`;
  if (layer.strokeWidth) { style.WebkitTextStroke = `${cq(layer.strokeWidth)} ${layer.strokeColor}`; style.paintOrder = "stroke fill"; }
  return style;
}

/** A picture: rounded corners, a border and soft edges. */
export function pictureStyle(layer: AdornLayer): CSSProperties {
  const style: CSSProperties = {};
  if (layer.radius) { style.borderRadius = `${layer.radius}%`; style.overflow = "hidden"; }
  if (layer.strokeWidth) { style.outline = `${cq(layer.strokeWidth)} solid ${layer.strokeColor}`; style.outlineOffset = `-${cq(layer.strokeWidth)}`; }
  if (layer.fade) {
    const edge = `transparent, #000 ${layer.fade}%, #000 ${100 - layer.fade}%, transparent`;
    style.maskImage = `linear-gradient(to right, ${edge}), linear-gradient(to bottom, ${edge})`;
    style.WebkitMaskImage = style.maskImage;
    style.maskComposite = "intersect"; style.WebkitMaskComposite = "source-in";
  }
  return style;
}
