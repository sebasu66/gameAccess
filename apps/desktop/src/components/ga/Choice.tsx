import type { ReactNode } from "react";

/**
 * One choice inside a sheet or a floating window: its name above in `ga-label` and a list selector under it. Every place
 * that asks "which one?" uses this, so none writes a button per option (Seba, 2026-12-05: too much space).
 */
export function GaChoice<T extends string>({ label, hint, value, options, onChange, disabled }: {
  label: ReactNode; hint?: ReactNode; value: T; options: readonly { value: T; label: ReactNode }[]; onChange: (value: T) => void; disabled?: boolean;
}) {
  return <div className="ga-midsheet-block">
    <label className="ga-path-control">
      <span>{label}</span>
      <select value={value} disabled={disabled} onChange={event => onChange(event.target.value as T)}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
    {hint ? <p className="ga-hint">{hint}</p> : null}
  </div>;
}
