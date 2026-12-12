import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import PlusLock, { openPlusScreen } from "./PlusLock";
import "./props.css";

/**
 * The pieces of a **properties panel**, laid out like the ones in image editors (Seba, 2026-12-05): one dense row per
 * property, its name at the start and its control at the end, so a whole group fits in a small floating window.
 */
export function GaPropRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <label className="ga-prop-row"><span className="ga-prop-name">{label}</span><span className="ga-prop-control">{children}</span></label>;
}

/** A number with its slider: drag the slider or type the value. */
export function GaPropSlider({ label, value, min, max, step, onChange }: { label: ReactNode; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  const set = (raw: string) => { const next = Number(raw); if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next))); };
  return <GaPropRow label={label}>
    <input type="range" min={min} max={max} step={step} value={value} onChange={event => set(event.target.value)} />
    <input className="ga-prop-number" type="number" min={min} max={max} step={step} value={Number(value.toFixed(2))} onChange={event => set(event.target.value)} />
  </GaPropRow>;
}

export function GaPropSelect<T extends string>({ label, value, options, onChange }: { label: ReactNode; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  return <GaPropRow label={label}>
    <select value={value} onChange={event => onChange(event.target.value as T)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
  </GaPropRow>;
}

export function GaPropColor({ label, value, onChange }: { label: ReactNode; value: string; onChange: (value: string) => void }) {
  return <GaPropRow label={label}>
    <input className="ga-prop-swatch" type="color" value={value} onChange={event => onChange(event.target.value)} />
    <code className="ga-prop-hex">{value}</code>
  </GaPropRow>;
}

export function GaPropText({ label, value, onChange, rows = 2 }: { label: ReactNode; value: string; onChange: (value: string) => void; rows?: number }) {
  return <GaPropRow label={label}><textarea rows={rows} maxLength={200} value={value} onChange={event => onChange(event.target.value)} /></GaPropRow>;
}

/** A list of layers: the eye, the kind's icon and the name, the chosen one marked. */
export function GaLayerList({ rows, onPick, onToggle, showLabel, hideLabel }: {
  rows: readonly { id: string; name: string; icon: ReactNode; hidden: boolean; selected: boolean }[];
  onPick: (id: string) => void; onToggle: (id: string) => void; showLabel: string; hideLabel: string;
}) {
  return <ul className="ga-layer-list">
    {rows.map(row => <li key={row.id} className="ga-layer-row" aria-current={row.selected || undefined} data-hidden={row.hidden || undefined}>
      <button type="button" className="ga-layer-eye" aria-label={row.hidden ? showLabel : hideLabel} aria-pressed={!row.hidden} onClick={() => onToggle(row.id)}>
        {row.hidden ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
      </button>
      <button type="button" className="ga-layer-name" onClick={() => onPick(row.id)}>{row.icon}<span>{row.name}</span></button>
    </li>)}
  </ul>;
}

/** The strip of icon buttons under a list. */
/** A list the player orders: the first item is the one that counts most. Each row has its own small buttons. */
export function GaRankList({ items }: { items: readonly { id: string; label: string; note?: string; actions: readonly { icon: ReactNode; label: string; disabled?: boolean; run: () => void }[] }[] }) {
  return <ol className="ga-rank-list">{items.map((item, at) => <li key={item.id} className="ga-rank-item">
    <span className="ga-rank-place" aria-hidden="true">{at + 1}</span>
    <span className="ga-rank-name">{item.label}{item.note ? <small>{item.note}</small> : null}</span>
    {item.actions.map(action => <button key={action.label} type="button" className="ga-prop-tool" aria-label={action.label} title={action.label} disabled={action.disabled} onClick={action.run}>{action.icon}</button>)}
  </li>)}</ol>;
}
export function GaPropTools({ children }: { children: ReactNode }) { return <div className="ga-prop-tools">{children}</div>; }
export function GaPropTool({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return <button type="button" className="ga-prop-tool" aria-label={label} title={label} onClick={onClick}>{icon}</button>;
}

/**
 * A group of properties with a small head that folds it; several can be open at once, like in an image editor. A `locked`
 * one is part of PLUS and not included: it shows the padlock, does not open, and a click goes to the subscription.
 */
export function GaPropGroup({ title, defaultOpen = true, locked = false, lockReason, children }: { title: ReactNode; defaultOpen?: boolean; locked?: boolean; lockReason?: string; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = open && !locked;
  return <section className="ga-prop-group" data-open={shown || undefined}>
    <button type="button" className="ga-prop-group-head" aria-expanded={locked ? undefined : shown} onClick={() => (locked ? openPlusScreen() : setOpen(!open))}>
      <span className="ga-prop-chevron" aria-hidden="true" />{title}{locked ? <PlusLock reason={lockReason} /> : null}</button>
    {shown ? <div className="ga-prop-group-body">{children}</div> : null}
  </section>;
}

/** The button of a properties panel: as small as a row and as wide as its words. Several share a line (GaPropButtons). */
export function GaPropButton({ icon, tone, children, ...button }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: ReactNode; tone?: "primary" | "danger" }) {
  return <button type="button" {...button} className="ga-prop-button" data-tone={tone}>{icon}<span>{children}</span></button>;
}
export function GaPropButtons({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="ga-prop-buttons" role={label ? "group" : undefined} aria-label={label}>{children}</div>;
}

export function GaPropToggle({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void }) {
  return <GaPropRow label={label}><input type="checkbox" className="ga-prop-check" checked={checked} onChange={event => onChange(event.target.checked)} /></GaPropRow>;
}

/** Thumbnails to pick one from: the pictures that come with the app. The one in use is marked; picking it again keeps it. */
export function GaPropThumbs({ items, value, onPick }: { items: readonly { id: string; name: string; url: string }[]; value?: string; onPick: (id: string) => void }) {
  return <div className="ga-prop-thumbs" role="group">
    {items.map(item => <button key={item.id} type="button" className="ga-prop-thumb" title={item.name} aria-label={item.name} aria-pressed={value === item.id} onClick={() => onPick(item.id)}>
      <img src={item.url} alt="" draggable={false} loading="lazy" />
    </button>)}
  </div>;
}
