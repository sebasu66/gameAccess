/**
 * El cabezal del rack de Manager › Espacio (Seba, 2026-11-30; docs/GUI_DESIGN.md §4.45): ocupa todo el alto que sobra
 * encima de las bahías, así la columna de los discos llega siempre de punta a punta. Se dibuja en SVG a la medida que
 * le toca, con las molduras de la bahía y su cable, que sube desde la primera. Cuanto más alto, más cosas entran: el
 * nombre, el resumen de los discos, la barra con lo que ocupa cada uno y, en lo que quede, las rejillas de ventilación.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useI18n } from "../i18n";
import type { LibraryDrive } from "../catalog/DigitalProcessManager";
import { formatBytes } from "./format";
import { driveColor, ledColor } from "./libraryDrives";
import "./rack.css";

/** El nombre de la pieza: el mismo en los dos idiomas. */
const RACK_NAME = "HDD RACK";

export default function RackCrown({ drives, busy }: { drives: LibraryDrive[]; busy: boolean }) {
  const { t } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const [{ width: w, height: h }, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const box = host.current;
    if (!box) return undefined;
    const measure = () => {
      const rect = box.getBoundingClientRect();
      setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  // Las fracciones del ancho que la bahía ya usa (templates/base.css): dónde empieza su columna y por dónde va el cable.
  const style = host.current ? getComputedStyle(host.current) : null;
  const fraction = (name: string, fallback: number) => {
    const value = Number.parseFloat(style?.getPropertyValue(name) ?? "");
    return Number.isFinite(value) ? value : fallback;
  };
  const column = w * fraction("--ga-rack-column-x", .824), wire = w * fraction("--ga-rack-wire-x", .948);

  const total = drives.reduce((sum, drive) => sum + drive.total_bytes, 0);
  const free = drives.reduce((sum, drive) => sum + drive.free_bytes, 0);
  const left = w * .006, right = w * .994, cut = w * .018, inset = w * .0065;
  const pad = w * .06, end = column - w * .035, span = end - pad;

  // El nombre se achica si el cabezal es bajo; el resto entra por orden mientras haya lugar.
  const title = Math.max(18, Math.min(w * .095, h * .27));
  const small = Math.max(10, w * .023);
  const titleY = Math.min(h / 2 + title * .36, w * .032 + title);
  const subY = titleY + small * 1.8;
  const hasSub = h >= subY + small;
  const figuresH = w * .1, barH = w * .08, ventPitch = w * .034, floor = h - w * .02;
  let y = subY + w * .016;
  const figuresY = hasSub && y + figuresH <= floor ? y : null;
  if (figuresY !== null) y += figuresH + w * .02;
  const barY = figuresY !== null && y + barH <= floor ? y : null;
  if (barY !== null) y += barH;
  const vents = barY === null ? 0 : Math.max(0, Math.floor((floor - y) / ventPitch));

  const plate = (d: number) => `M ${left + cut + d} ${1 + d} H ${right - cut - d} L ${right - d} ${1 + cut + d} V ${h - 1 - d - cut} L ${right - cut - d} ${h - 1 - d} H ${left + cut + d} L ${left + d} ${h - 1 - d - cut} V ${1 + cut + d} Z`;
  const slot = (x: number, top: number, width: number, height: number) => {
    const c = height / 2;
    return `M ${x + c} ${top} H ${x + width - c} L ${x + width} ${top + c} L ${x + width - c} ${top + height} H ${x + c} L ${x} ${top + c} Z`;
  };

  const figures = [
    { label: t("rackCapacity"), value: formatBytes(total) },
    { label: t("hddUsed"), value: formatBytes(total - free) },
    { label: t("hddFree"), value: formatBytes(free) },
  ];
  const summary = `${t("rackDisks", { count: drives.length })} · ${t(busy ? "rackBusy" : "hddIdle")}`;
  let barX = pad;

  return <div ref={host} className={`lm-rack-crown${busy ? " is-busy" : ""}`}>
    {w > 0 && h > 40 ? <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" focusable="false"
      aria-label={`${RACK_NAME}. ${summary}. ${figures.map(item => `${item.label}: ${item.value}`).join(". ")}`}>
      <path className="lm-crown-plate" d={plate(0)} />
      <path className="lm-crown-line" d={plate(inset)} />
      {/* La columna y el cable que suben desde la primera bahía. */}
      <path className="lm-crown-line" d={`M ${column} ${inset + 1} V ${h - inset - 1}`} />
      <path className="lm-crown-wire" d={`M ${wire} ${h} V ${Math.min(h * .5, w * .045)} M ${wire} ${Math.min(h * .5, w * .1)} H ${column}`} />
      <path className="lm-crown-accent" d={`M ${w * .034} ${inset + 1} L ${w * .058} ${inset + w * .025} H ${w * .17}`} />
      {h > w * .34 ? <path className="lm-crown-tab" d={`M ${right - inset} ${h * .38} l ${-w * .01} ${w * .012} V ${h * .62} l ${w * .01} ${w * .012} Z`} /> : null}
      {/* Una luz por disco, con su color, como las ventanas de las bahías. */}
      {drives.map((drive, index) => {
        const top = w * .125 + index * w * .032;
        return top + w * .02 < h - cut ? <rect key={drive.letter} className="lm-crown-led" x={column + w * .035} y={top} width={w * .055} height={w * .016} rx={w * .004}
          style={{ "--lm-led": ledColor(drive.letter) } as CSSProperties} /> : null;
      })}

      <text className="lm-crown-title" x={pad} y={titleY} style={{ fontSize: title }}>{RACK_NAME}</text>
      {hasSub ? <text className="lm-crown-sub" x={pad} y={subY} style={{ fontSize: small }}>{summary}</text> : null}

      {figuresY !== null ? <g>
        <path className="lm-crown-line is-soft" d={`M ${pad} ${figuresY} H ${end}`} />
        {figures.map((item, index) => <g key={item.label} transform={`translate(${pad + index * span / 3} ${figuresY})`}>
          <text className="lm-crown-sub" y={small * 1.6} style={{ fontSize: small }}>{item.label}</text>
          <text className="lm-crown-value" y={small * 1.6 + w * .045} style={{ fontSize: w * .04 }}>{item.value}</text>
        </g>)}
      </g> : null}

      {barY !== null ? <g>
        <path className="lm-crown-line is-soft" d={slot(pad, barY + w * .012, span, w * .048)} />
        <rect className="lm-crown-track" x={pad + w * .018} y={barY + w * .02} width={span - w * .036} height={w * .032} />
        {drives.map(drive => {
          const width = total > 0 ? (drive.total_bytes - drive.free_bytes) / total * (span - w * .036) : 0;
          const x = barX + w * .018;
          barX += width;
          return <rect key={drive.letter} className="lm-crown-part" x={x} y={barY + w * .02} width={Math.max(0, width - 1)} height={w * .032} style={{ "--lm-drive": driveColor(drive.letter) } as CSSProperties} />;
        })}
        {Array.from({ length: 23 }, (_, index) => <path key={index} className="lm-crown-tick" d={`M ${pad + w * .018 + (index + 1) * (span - w * .036) / 24} ${barY + w * .02} v ${w * .032}`} />)}
      </g> : null}

      {Array.from({ length: vents }, (_, index) => <g key={index}>
        <path className="lm-crown-vent" d={slot(pad, y + index * ventPitch + ventPitch * .35, span * .48, ventPitch * .4)} />
        <path className="lm-crown-vent" d={slot(pad + span * .52, y + index * ventPitch + ventPitch * .35, span * .48, ventPitch * .4)} />
      </g>)}
    </svg> : null}
  </div>;
}
