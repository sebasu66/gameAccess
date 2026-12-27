import { X } from "lucide-react";
import "./yes-no.css";

/**
 * The companion's close mark (docs/GUI_DESIGN.md §4.63, Seba 2026-12-07): only the sign, no words, in its own plate. Its host
 * puts it on an upper corner of the head.
 */
export default function GaBotClose({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="ga-answer is-no ga-bot-close" aria-label={label} title={label} onClick={onClick}><X size={16} aria-hidden="true" /></button>;
}
