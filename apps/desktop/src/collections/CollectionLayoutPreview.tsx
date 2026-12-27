import { Settings } from "lucide-react";
import { GaIconButton } from "../components/ga/Buttons";
import { useI18n, type TranslationKey } from "../i18n";
import { LAYOUT_WIDGETS, type CollectionLayout, type CollectionPart, type LayoutWidget } from "./collections";
import { PART_LABEL } from "./CollectionGear";
import "./collection-layout-preview.css";

const WIDGET_LABEL: Record<LayoutWidget["id"], TranslationKey> = {
  banner: "colGearBanner", grid: "colWidgetGrid", stripes: "colGearStripes", wall: "colWidgetWall", side: "colGearPanel", figures: "colWidgetFigures", dials: "colWidgetDials",
};
/** Lo que se puede editar de cada pieza de una parte, dibujado como las cotas de un plano. */
const PROPS: Record<LayoutWidget["id"], readonly TranslationKey[]> = {
  banner: ["colPropLayer", "colPropLogo", "colPropTitle"],
  grid: ["colPropCover", "colPropTitle"],
  stripes: ["colPropNumber", "colPropImage", "colPropLogo", "colPropTitle", "colPropText"],
  wall: ["colPropCover"],
  side: ["colPropImage", "colPropName"],
  figures: ["colPropImage", "colPropName"],
  dials: ["colPropImage"],
};
const PIECES: Record<LayoutWidget["id"], number> = { banner: 3, grid: 10, stripes: 6, wall: 14, side: 1, figures: 7, dials: 5 };

/**
 * Los layouts dibujados **como un plano** (Seba, 2026-12-05): cada parte (widget) de la página ocupa su lugar con un
 * borde de puntos y un tono propio sobre una cuadrícula de papel, sin juegos; cada pieza dice lo que se le puede
 * editar (título, logo, imagen, descripción, número…). Con `onGear` cada parte lleva su engranaje flotante en una
 * esquina; con `mini` es la miniatura del selector de layouts (sin textos ni engranajes).
 * Solo distribución: el aspecto sale de los tokens de la vista (collection-layout-preview.css).
 */
export default function CollectionLayoutPreview({ layout, panel = false, mini = false, onGear, className }: {
  layout: CollectionLayout; panel?: boolean; /** La miniatura del selector: sin nombres ni engranajes. */ mini?: boolean;
  onGear?: (part: CollectionPart) => void; className?: string;
}) {
  const { t } = useI18n();
  const widgets = LAYOUT_WIDGETS[layout].filter(widget => !widget.optional || panel);
  return <div className={["ga-lp", className].filter(Boolean).join(" ")} data-layout={layout} data-mini={mini ? "true" : undefined} aria-hidden={mini ? "true" : undefined}>
    {widgets.map(widget => <div key={widget.id} className="ga-lp-widget" data-widget={widget.id}>
      <span className="ga-lp-name">{t(WIDGET_LABEL[widget.id])}</span>
      <span className="ga-lp-pieces" aria-hidden="true">
        {Array.from({ length: PIECES[widget.id] }, (_, index) => <i key={index} className="ga-lp-piece">
          {PROPS[widget.id].map(prop => <s key={prop} data-prop={prop}>{mini ? null : t(prop)}</s>)}
        </i>)}
      </span>
      {onGear && !mini ? <span className="ga-lp-gears">
        {widget.parts.map(part => <GaIconButton key={part} className="ga-lp-gear" icon={<Settings size={16} aria-hidden="true" />} tip
          label={t("colGearAria", { part: t(PART_LABEL[part]) })} onClick={() => onGear(part)} />)}
      </span> : null}
    </div>)}
  </div>;
}
