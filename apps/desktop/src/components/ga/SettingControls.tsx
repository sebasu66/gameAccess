/** Los controles chicos de un ajuste de apariencia: botones de opción, deslizador y campo con su nombre arriba. */
import type { ReactNode } from "react";
import "./setting-controls.css";

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (value: T) => void; label: string }) {
  return <div className="ga-rail-seg" role="group" aria-label={label}>{options.map(([key, text]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}</div>;
}

export function Slider({ id, label, value, min, max, step, unit = "", disabled, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; unit?: string; disabled?: boolean; onChange: (value: number) => void }) {
  return <label className="ga-style-control" htmlFor={id}><span>{label}</span><output htmlFor={id}>{disabled ? "auto" : `${Math.round(value * 100) / 100}${unit}`}</output><input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={e => onChange(Number(e.target.value))} /></label>;
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <div className={wide ? "ga-rail-field ga-rail-wide" : "ga-rail-field"}><span>{label}</span>{children}</div>;
}
