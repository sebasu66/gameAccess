import type { ReactNode } from "react";
import { AlignLeft, Image as ImageIcon, LayoutGrid, Type } from "lucide-react";
import { useI18n, type TranslationKey } from "../../i18n";
import type { MosaicSide } from "../collections";
import { useOwnPictures } from "../../gameImages";
import FrameView from "../parts/FrameView";
import "./mosaic.css";

/**
 * Una propiedad editable de una parte, **en el lugar donde queda** (Seba, 2026-12-05): el título arriba, la imagen al
 * fondo, la descripción abajo. En el plano (`blueprint`) es una cota con su icono y su nombre, y muestra el valor si
 * ya lo tiene; fuera del plano solo se dibuja el valor, sin cotas.
 */
export function BlueprintSlot({ at, icon, label, value, blueprint }: { at: "top" | "center" | "bottom"; icon: ReactNode; label: string; value?: ReactNode; blueprint: boolean }) {
  if (!blueprint) return value ? <span className="ga-mp-value" data-at={at}>{value}</span> : null;
  return <span className="ga-mp-slot" data-at={at}>{icon}<b>{label}</b>{value ? <em>{value}</em> : null}</span>;
}

interface PartProps { border?: { show: boolean; color: string; width: number }; bleed?: boolean; blueprint?: boolean; active?: boolean; on?: boolean; control?: ReactNode; gear?: ReactNode; part: string }

function Frame({ border, bleed, blueprint, active, on = true, control, gear, part, className, children }: PartProps & { className: string; children: ReactNode }) {
  return <div className={["ga-mp", className].join(" ")} data-part={part} data-blueprint={blueprint ? "true" : undefined} data-active={active ? "true" : undefined} data-off={on ? undefined : "true"} data-border={border?.show ? "true" : undefined} data-bleed={bleed ? "true" : undefined}
    style={border?.show ? { "--ga-part-border-w": `${border.width}px`, "--ga-part-border-c": border.color } as React.CSSProperties : undefined}>
    {children}
    {blueprint || gear ? <span className="ga-mp-tools">{control}{gear}</span> : null}
  </div>;
}

/** Un marco del mosaico (el banner o una columna): el componente real, que en el plano muestra sus huecos. */
function MosaicFrame({ id, side, mirror = false, className, ...frame }: { id: string; side: MosaicSide; mirror?: boolean; className: string } & PartProps) {
  const part = frame.part as "banner" | "left" | "right";
  return <Frame {...frame} border={side.border} bleed={side.bleed} className={className}>
    <FrameView id={id} part={part} frame={side} mirror={mirror} blueprint={frame.blueprint === true} />
  </Frame>;
}

/** El banner de arriba. */
export const MosaicBanner = (props: { id: string; side: MosaicSide } & PartProps) => <MosaicFrame {...props} className="ga-mp-banner" />;

/** Una columna del costado; la de la derecha es la de la izquierda con las imágenes invertidas. */
export const MosaicColumn = (props: { id: string; side: MosaicSide; mirror?: boolean } & PartProps) => <MosaicFrame {...props} className="ga-mp-column" />;

/** El fondo de imagen de la grilla (`grid.bg = "image"`): sus referencias `gallery:` y `asset:` se resuelven como las de las capas. */
export function GridArt({ art, ghost = false }: { art?: string; ghost?: boolean }) {
  const picture = useOwnPictures([art]).get(art ?? "") || undefined;
  return picture ? <img className={ghost ? "ga-mp-art is-ghost" : "ga-mp-art"} src={picture} alt="" draggable={false} /> : null;
}

/** La grilla del centro, en el plano: unas cartas de ejemplo, el fondo y cómo se arma. */
export function MosaicGridBlueprint({ kind, bgArt, ...frame }: { kind: "regular" | "event"; bgArt?: string } & PartProps) {
  const { t } = useI18n();
  const cards = kind === "event" ? 7 : 12;
  return <Frame {...frame} blueprint className="ga-mp-grid">
    <GridArt art={bgArt} ghost />
    <BlueprintSlot blueprint at="top" icon={<LayoutGrid size={16} aria-hidden="true" />} label={t(kind === "event" ? "colMosaicKindEvent" : "colMosaicKindRegular")} />
    <span className="ga-mp-cards" data-kind={kind} aria-hidden="true">
      {Array.from({ length: cards }, (_, index) => <i key={index} data-big={kind === "event" && index === 0 ? "true" : undefined}>
        <ImageIcon size={16} aria-hidden="true" /><small>{t("colPropCover")}</small>
        <AlignLeft size={14} aria-hidden="true" /><small>{t("colPropTitle")}</small>
      </i>)}
    </span>
    <BlueprintSlot blueprint at="bottom" icon={<ImageIcon size={16} aria-hidden="true" />} label={t("colPropBg")} />
  </Frame>;
}

export type { TranslationKey };
