/**
 * The component showcase (Settings › Appearance; Seba, 2026-12-07; docs/GUI_DESIGN.md §0d): every version the app draws
 * today of each role, working, side by side, with the one proposed as the standard marked; then the animations and effects.
 * It shows the real components, never copies, so what is seen here is what the screens draw. When the standard of a role is
 * chosen, the other versions leave the app and leave this page.
 */
import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, LayoutGrid, Pencil, RotateCcw } from "lucide-react";
import { PictureTriangle } from "../LibraryDetailPanel";
import GaAccordion from "../components/ga/Accordion";
import "../components/ga/AnimatedIcon";
import { GaBack, GaButton, GaClose, GaIconButton } from "../components/ga/Buttons";
import { GaChoice } from "../components/ga/Choice";
import { GaInspectorFrame } from "../components/ga/FloatPanel";
import { GaPlate } from "../components/ga/Plate";
import { GaPropColor, GaPropGroup, GaPropSelect, GaPropSlider, GaPropToggle } from "../components/ga/Props";
import { Seg, Slider } from "../components/ga/SettingControls";
import GaSheet from "../components/ga/Sheet";
import { GaSwitch } from "../components/ga/Switch";
import { useI18n, type TranslationKey } from "../i18n";
import { useDrawLines } from "../motion/drawLines";
import "../detail-sheet.css";
import "../library-bento.css";
import "../components/ga/inspector.css";
import { setShowcaseOpen, useShowcaseOpen } from "./showcaseState";
import "./showcase.css";

interface Specimen { name: string; where: TranslationKey; node: ReactNode; pick?: boolean }

function Role({ heading, note, specimens, open }: { heading: TranslationKey; note?: TranslationKey; specimens: Specimen[]; open?: boolean }) {
  const { t } = useI18n();
  return <GaPropGroup title={t(heading)} defaultOpen={open ?? false}>
    {note ? <p className="ga-hint">{t(note)}</p> : null}
    <ul className="ga-showcase-grid">
      {specimens.map(item => <li key={item.name + item.where} className="ga-showcase-item" data-pick={item.pick || undefined}>
        <div className="ga-showcase-stage">{item.node}</div>
        <b className="ga-showcase-name">{item.name}</b>
        <span className="ga-showcase-where">{t(item.where)}</span>
        {item.pick ? <span className="ga-showcase-pick">{t("showcasePick")}</span> : null}
      </li>)}
    </ul>
  </GaPropGroup>;
}

/** The structure drawing (motion/drawLines.ts), on a small sketch that can be drawn again. */
function LinesSketch() {
  const root = useRef<HTMLDivElement>(null);
  useDrawLines(root);
  return <div ref={root}>
    <svg className="ga-showcase-lines" viewBox="0 0 160 90" aria-hidden="true">
      <path d="M40 4V28L16 66V86" pathLength={1} data-draw="1" />
      <path d="M54 4V28L30 66V86" pathLength={1} data-draw="1" />
      {[0, 1, 2, 3, 4, 5, 6].map(n => <line key={n} x1={80 + n * 9} y1="20" x2={80 + n * 9} y2="70" pathLength={1} data-draw="2" />)}
    </svg>
  </div>;
}

function Panel() {
  const { t } = useI18n();
  const [on, setOn] = useState(true);
  const [size, setSize] = useState(40);
  const [ink, setInk] = useState("#ff8a1f");
  return <div className="ga-inspector ga-showcase-inspector"><GaInspectorFrame>
    <GaPropGroup title={t("showcaseSample")}>
      <GaPropToggle label={t("showcaseOption")} checked={on} onChange={setOn} />
      <GaPropSlider label={t("showcaseAmount")} value={size} min={0} max={100} step={1} onChange={setSize} />
      <GaPropColor label={t("showcaseColor")} value={ink} onChange={setInk} />
    </GaPropGroup>
  </GaInspectorFrame></div>;
}

function Page() {
  const { t } = useI18n();
  const [on, setOn] = useState(true);
  const [pick, setPick] = useState<"a" | "b">("a");
  const [amount, setAmount] = useState(40);
  const [turn, setTurn] = useState(0);
  const prev = t("showcasePrev"), next = t("showcaseNext");
  const options = [{ value: "a" as const, label: t("showcaseOptionA") }, { value: "b" as const, label: t("showcaseOptionB") }];
  const nothing = () => undefined;

  return <div className="ga-showcase-roles">
    <Role open heading="showcaseArrows" specimens={[
      { name: ".ga-sheet-nav-btn", where: "showcaseWhereDetail", pick: true, node: <>
        <button type="button" className="ga-sheet-nav-btn is-prev" aria-label={prev}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" className="ga-sheet-nav-btn is-next" aria-label={next}><ChevronRight aria-hidden="true" /></button>
      </> },
      { name: "PictureTriangle", where: "showcaseWhereGallery", node: <>
        <button type="button" className="ga-showcase-tri" aria-label={prev}><PictureTriangle side="left" /></button>
        <button type="button" className="ga-showcase-tri" aria-label={next}><PictureTriangle side="right" /></button>
      </> },
      { name: ".ga-media-strip-arrow", where: "showcaseWhereThumbs", node: <>
        <button type="button" className="ga-media-strip-arrow" aria-label={prev}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" className="ga-media-strip-arrow" aria-label={next}><ChevronRight aria-hidden="true" /></button>
      </> },
      { name: ".ga-bento-strip-arrow", where: "showcaseWhereStrips", node: <>
        <button type="button" className="ga-bento-strip-arrow" aria-label={prev}><ChevronLeft size={18} aria-hidden="true" /></button>
        <button type="button" className="ga-bento-strip-arrow" aria-label={next}><ChevronRight size={18} aria-hidden="true" /></button>
      </> },
      { name: "GaIconButton", where: "showcaseWhereCollections", node: <>
        <GaIconButton icon={<ChevronLeft size={18} />} label={prev} />
        <GaIconButton icon={<ChevronRight size={18} />} label={next} />
      </> },
      { name: "GaButton", where: "showcaseWhereSteps", node: <>
        <GaButton icon={<ArrowLeft size={16} aria-hidden="true" />}>{prev}</GaButton>
        <GaButton icon={<ArrowRight size={16} aria-hidden="true" />}>{next}</GaButton>
      </> },
    ]} />
    <Role heading="showcaseButtons" specimens={[
      { name: "GaButton primary", where: "showcaseWherePrimary", pick: true, node: <GaButton variant="primary">{t("showcaseAction")}</GaButton> },
      { name: "GaButton secondary", where: "showcaseWhereSecondary", pick: true, node: <GaButton>{t("showcaseAction")}</GaButton> },
      { name: "GaButton danger", where: "showcaseWhereDanger", pick: true, node: <GaButton variant="danger">{t("showcaseAction")}</GaButton> },
      { name: "GaButton frost", where: "showcaseWhereFrost", node: <GaButton variant="frost">{t("showcaseAction")}</GaButton> },
      { name: "GaIconButton", where: "showcaseWhereIcon", pick: true, node: <GaIconButton icon={<Pencil size={18} />} label={t("showcaseAction")} /> },
    ]} />
    <Role heading="showcaseLeave" specimens={[
      { name: "GaClose", where: "showcaseWhereClose", pick: true, node: <GaClose label={t("close")} onClick={nothing} /> },
      { name: "GaClose small", where: "showcaseWhereCloseSmall", pick: true, node: <GaClose small label={t("close")} onClick={nothing} /> },
      { name: "GaBack", where: "showcaseWhereBack", node: <GaBack label={t("back")} onClick={nothing} /> },
      { name: "GaButton", where: "showcaseWhereSections", node: <GaButton icon={<ArrowLeft size={18} aria-hidden="true" />}>{t("back")}</GaButton> },
    ]} />
    <Role heading="showcaseYesNo" specimens={[
      { name: "GaPropToggle", where: "showcaseWherePanel", pick: true, node: <GaPropToggle label={t("showcaseOption")} checked={on} onChange={setOn} /> },
      { name: "GaSwitch", where: "showcaseWhereSettings", node: <GaSwitch checked={on} onChange={setOn} label={t("showcaseOption")} /> },
      { name: ".ga-style-toggle", where: "showcaseWhereSettings", node: <label className="ga-style-toggle"><input type="checkbox" checked={on} onChange={event => setOn(event.target.checked)} />{t("showcaseOption")}</label> },
    ]} />
    <Role heading="showcaseChoose" specimens={[
      { name: "GaPropSelect", where: "showcaseWherePanel", pick: true, node: <GaPropSelect label={t("showcaseOption")} value={pick} options={options} onChange={setPick} /> },
      { name: "GaChoice", where: "showcaseWhereSheets", node: <GaChoice label={t("showcaseOption")} value={pick} options={options} onChange={setPick} /> },
      { name: "Seg", where: "showcaseWhereAppearance", node: <Seg label={t("showcaseOption")} value={pick} options={options.map(option => [option.value, option.label])} onChange={setPick} /> },
    ]} />
    <Role heading="showcaseNumber" specimens={[
      { name: "GaPropSlider", where: "showcaseWherePanel", pick: true, node: <GaPropSlider label={t("showcaseAmount")} value={amount} min={0} max={100} step={1} onChange={setAmount} /> },
      { name: "Slider", where: "showcaseWhereAppearance", node: <Slider id="ga-showcase-slider" label={t("showcaseAmount")} value={amount} min={0} max={100} step={1} onChange={setAmount} /> },
    ]} />
    <Role heading="showcaseFold" note="showcaseNoTabs" specimens={[
      { name: "GaPropGroup", where: "showcaseWherePanel", pick: true, node: <GaPropGroup title={t("showcaseSample")}><p>{t("showcaseSampleText")}</p></GaPropGroup> },
      { name: "GaAccordion", where: "showcaseWhereManager", node: <GaAccordion label={t("showcaseSample")} items={[{ id: "a", label: t("showcaseOptionA"), content: <p>{t("showcaseSampleText")}</p> }, { id: "b", label: t("showcaseOptionB"), content: <p>{t("showcaseSampleText")}</p> }]} /> },
    ]} />
    <Role heading="showcaseText" specimens={[
      { name: ".ga-heading", where: "showcaseWhereHeading", pick: true, node: <b className="ga-heading">{t("showcaseSample")}</b> },
      { name: ".ga-label", where: "showcaseWhereLabel", pick: true, node: <span className="ga-label">{t("showcaseSample")}</span> },
      { name: "p", where: "showcaseWhereBody", pick: true, node: <p>{t("showcaseSampleText")}</p> },
      { name: ".ga-hint", where: "showcaseWhereHint", pick: true, node: <p className="ga-hint">{t("showcaseSampleText")}</p> },
      { name: ".ga-status", where: "showcaseWhereStatus", pick: true, node: <div className="ga-stack"><p className="ga-status is-ok">{t("showcaseSample")}</p><p className="ga-status is-warn">{t("showcaseSample")}</p><p className="ga-status is-error">{t("showcaseSample")}</p></div> },
    ]} />
    <Role heading="showcasePanels" specimens={[
      { name: "GaPropGroup + .ga-inspector", where: "showcaseWherePencil", pick: true, node: <Panel /> },
      { name: "GaPlate", where: "showcaseWherePlate", node: <GaPlate title={t("showcaseSample")}><p>{t("showcaseSampleText")}</p></GaPlate> },
    ]} />
    <Role heading="showcaseMotion" note="showcaseMotionNote" specimens={[
      { name: "useDrawLines", where: "showcaseWhereLines", pick: true, node: <div className="ga-stack">
        <LinesSketch key={turn} />
        <GaButton icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => setTurn(turn + 1)}>{t("showcaseAgain")}</GaButton>
      </div> },
      { name: "ga-animated-icon", where: "showcaseWhereAnimatedIcon", pick: true, node: <span className="ga-showcase-icon"><ga-animated-icon active=""><LayoutGrid aria-hidden="true" /></ga-animated-icon></span> },
      { name: "ga-hub-scan", where: "showcaseWhereScan", node: <p className="ga-hint">{t("showcaseScanPending")}</p> },
    ]} />
  </div>;
}

export default function Showcase() {
  const { t } = useI18n();
  const open = useShowcaseOpen();
  if (!open) return null;
  return <GaSheet className="ga-showcase" title={t("showcaseTitle")} lead={t("showcaseLead")} onClose={() => setShowcaseOpen(false)}>
    <Page />
  </GaSheet>;
}

/** The row of Settings › Appearance that opens it. */
export function ShowcaseEntry() {
  const { t } = useI18n();
  return <div className="ga-stack">
    <p className="ga-hint">{t("showcaseLead")}</p>
    <div className="ga-actions"><GaButton icon={<LayoutGrid size={16} aria-hidden="true" />} onClick={() => setShowcaseOpen(true)}>{t("showcaseOpen")}</GaButton></div>
    <Showcase />
  </div>;
}
