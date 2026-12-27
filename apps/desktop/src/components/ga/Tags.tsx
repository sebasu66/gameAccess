/**
 * A row of small tags (Seba, 2026-12-04): how a game is played (co-op, online, local...) or whether it meets what the
 * player asked (met, partly, not). `tone` colours the tag by its role; the look is the flavor's (ga-tags.css only lays
 * them out).
 */
import { Check, Minus, X } from "lucide-react";
import type { ReactNode } from "react";
import "./tags.css";

export type GaTagTone = "plain" | "ok" | "part" | "no";
export interface GaTagItem { key: string; label: ReactNode; tone?: GaTagTone; icon?: ReactNode }

const mark = (tone: GaTagTone | undefined): ReactNode => tone === "ok" ? <Check size={13} aria-hidden="true" /> : tone === "part" ? <Minus size={13} aria-hidden="true" /> : tone === "no" ? <X size={13} aria-hidden="true" /> : null;

export function GaTags({ items, label }: { items: readonly GaTagItem[]; label?: string }) {
  if (!items.length) return null;
  return <ul className="ga-tags" aria-label={label}>
    {items.map(item => <li key={item.key} className="ga-tag" data-tone={item.tone ?? "plain"}>{item.icon ?? mark(item.tone)}<span>{item.label}</span></li>)}
  </ul>;
}
