/**
 * The interface's buttons, one definition each (docs/GUI_DESIGN.md §4): the primary/secondary/danger/frost
 * action, the glass cube used for commands on the main screen, the two close controls and the full-screen back
 * button. Every label comes translated from the caller.
 */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";

type Native = ButtonHTMLAttributes<HTMLButtonElement>;
const join = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");

export type GaButtonVariant = "primary" | "secondary" | "danger" | "frost";

/** Action button: --ga-btn-h high (--ga-btn-h-tall with `size="tall"`, only in the game detail row and Big Picture). */
export const GaButton = forwardRef<HTMLButtonElement, Native & { variant?: GaButtonVariant; size?: "regular" | "tall"; icon?: ReactNode }>(
  function GaButton({ variant = "secondary", size = "regular", icon, className, children, type = "button", ...rest }, ref) {
    return <button ref={ref} type={type} className={join(`ga-btn-${variant}`, size === "tall" && "ga-btn-tall", className)} {...rest}>{icon}{children}</button>;
  },
);

/**
 * Glass cube for commands on the main screen: icon only; its name unfolds next to the icon on hover or focus.
 * `pressed` makes it a toggle (orange tint and a lit line below); `badge` shows a small count (hidden at 0).
 */
export const GaIconButton = forwardRef<HTMLButtonElement, Native & { icon: ReactNode; label: string; pressed?: boolean; badge?: number; /** Its name shows as a tip over the neighbours (like the navigation rail) instead of growing the button. */ tip?: boolean }>(
  function GaIconButton({ icon, label, pressed, badge, tip, className, type = "button", ...rest }, ref) {
    return (
      <button ref={ref} type={type} className={join("ga-cube", className)} aria-label={label} aria-pressed={pressed} {...rest}>
        {icon}
        {tip ? <span className="ga-rail-tip" aria-hidden="true">{label}</span> : <span className="ga-cube-label">{label}</span>}
        {badge ? <span className="ga-cube-badge" aria-hidden="true">{badge > 99 ? "99+" : badge}</span> : null}
      </button>
    );
  },
);

/**
 * The close control, in its two sizes (Seba, 2026-12-07): the red circle with a white cross for overlays and large screens,
 * and `small` (a quiet cross) for small dialogs, floating panels, notices, alerts and notifications.
 */
export function GaClose({ label, className, small, size = small ? 16 : 20, ...rest }: Native & { label: string; small?: boolean; size?: number }) {
  return <button type="button" className={join("ga-close", small && "is-small", className)} aria-label={label} title={label} {...rest}><X size={size} aria-hidden="true" /></button>;
}

/** Back button of full-screen surfaces: same red as the close control, arrow and text, as high as any button. */
export function GaBack({ label, className, ...rest }: Native & { label: string }) {
  return <button type="button" className={join("ga-back", className)} {...rest}><ArrowLeft size={18} aria-hidden="true" />{label}</button>;
}
