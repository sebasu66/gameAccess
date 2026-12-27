import { Settings } from "lucide-react";
import { GaIconButton } from "../../components/ga/Buttons";
import { GaSwitch } from "../../components/ga/Switch";
import { useI18n } from "../../i18n";
import { PART_LABEL } from "../CollectionGear";
import { type CollectionPart, type MosaicPart, type MosaicSettings } from "../collections";
import { GridArt, MosaicBanner, MosaicColumn, MosaicGridBlueprint } from "./MosaicParts";
import "./mosaic.css";

const GEAR_PART: Record<MosaicPart, CollectionPart> = { banner: "mbanner", left: "mleft", right: "mright", grid: "grid" };
const LABEL = { banner: "colGearBanner", left: "colMosaicLeft", right: "colMosaicRight", grid: "colWidgetGrid" } as const;

/**
 * El layout **mosaico**, armado con sus partes (Seba, 2026-12-05): banner arriba, columna a cada lado y la grilla al
 * centro. En el plano (`blueprint`) las partes son estas mismas, dibujadas con sus propiedades y con un interruptor
 * para prenderlas o apagarlas (la grilla no se apaga); fuera del plano solo se dibujan las que están prendidas.
 * `onGear` le pone a cada parte su engranaje; `active` marca la parte que se está editando.
 */
export default function CollectionMosaic({ id, mosaic, blueprint = false, active, onToggle, onGear, grid }: {
  id: string; mosaic: MosaicSettings; blueprint?: boolean; active?: MosaicPart | null; onToggle?: (part: MosaicPart, on: boolean) => void; onGear?: (part: CollectionPart) => void;
  /** La grilla de verdad, cuando no se dibuja el plano. */ grid?: React.ReactNode;
}) {
  const { t } = useI18n();
  const control = (part: "banner" | "left" | "right") => blueprint && onToggle
    ? <GaSwitch label={t("colMosaicOn")} checked={mosaic[part].on} onChange={on => onToggle(part, on)} /> : undefined;
  const gear = (part: MosaicPart) => onGear
    ? <GaIconButton className="ga-lp-gear" icon={<Settings size={16} aria-hidden="true" />} tip label={t("colGearAria", { part: t(PART_LABEL[GEAR_PART[part]]) })} onClick={() => onGear(GEAR_PART[part])} /> : undefined;
  const show = (part: "banner" | "left" | "right") => blueprint || mosaic[part].on;
  return <div className="ga-mosaic" style={{ "--ga-mosaic-banner-size": mosaic.banner.size, "--ga-mosaic-left-size": mosaic.left.size, "--ga-mosaic-right-size": mosaic.right.size } as React.CSSProperties} data-blueprint={blueprint ? "true" : undefined} data-banner={mosaic.banner.on || blueprint ? "on" : "off"} data-left={mosaic.left.on || blueprint ? "on" : "off"} data-right={mosaic.right.on || blueprint ? "on" : "off"}>
    {show("banner") ? <MosaicBanner id={id} part="banner" side={mosaic.banner} blueprint={blueprint} on={mosaic.banner.on} active={active === "banner"} control={control("banner")} gear={gear("banner")} /> : null}
    {show("left") ? <MosaicColumn id={id} part="left" side={mosaic.left} blueprint={blueprint} on={mosaic.left.on} active={active === "left"} control={control("left")} gear={gear("left")} /> : null}
    {blueprint
      ? <MosaicGridBlueprint part="grid" kind={mosaic.grid.kind} bgArt={mosaic.grid.bg === "image" ? mosaic.grid.art : undefined} active={active === "grid"} gear={gear("grid")} />
      : <div className="ga-mosaic-grid" data-part="grid">{mosaic.grid.bg === "image" ? <GridArt art={mosaic.grid.art} /> : null}{grid}</div>}
    {show("right") ? <MosaicColumn id={id} mirror part="right" side={mosaic.right} blueprint={blueprint} on={mosaic.right.on} active={active === "right"} control={control("right")} gear={gear("right")} /> : null}
  </div>;
}
