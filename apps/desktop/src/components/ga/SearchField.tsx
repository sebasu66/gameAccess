import { forwardRef, type InputHTMLAttributes } from "react";
import { Search, Sparkles, X } from "lucide-react";
import "./search-field.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "placeholder" | "className"> & {
  value: string;
  onChange: (text: string) => void;
  /** Shown while the field is empty; also its name, unless `aria-label` says another. */
  hint: string;
  /** The sparkles instead of the magnifier: the search is a request in words. */
  ai?: boolean;
  onIcon?: () => void;
  /** With it, a button empties the field. */
  clearLabel?: string;
  onClear?: () => void;
  /** Shorter, for a popover or a panel. */
  compact?: boolean;
  className?: string;
};

/**
 * The app's one search field (docs/GUI_DESIGN.md §4.68, Seba, 2026-12-12): every screen and dialog that searches draws
 * this. It only draws: what is typed and what it does stay with whoever uses it, so no search carries to another screen.
 */
export const GaSearchField = forwardRef<HTMLInputElement, Props>(function GaSearchField(
  { value, onChange, hint, ai, onIcon, clearLabel, onClear, compact, className, type = "text", ...input }, ref) {
  return <label className={["ga-search", compact ? "is-compact" : "", className ?? ""].filter(Boolean).join(" ")}>
    <span className="ga-search-lead" aria-hidden="true" data-pressable={onIcon ? "" : undefined} onClick={onIcon}>{ai ? <Sparkles /> : <Search />}</span>
    <span className="ga-search-text">
      <input ref={ref} type={type} enterKeyHint="search" autoComplete="off" placeholder={hint} aria-label={hint} {...input} value={value} onChange={event => onChange(event.target.value)} />
      {value ? null : <span className="ga-search-hint" aria-hidden="true">{hint}</span>}
    </span>
    {clearLabel && onClear ? <button type="button" onClick={onClear} aria-label={clearLabel}><X aria-hidden="true" /></button> : null}
  </label>;
});
