/** "3 days ago" in the player's language, from a "2026-10-16 18:02:00" date. */
export function ago(iso: string | undefined, locale: string): string | null {
  const when = iso ? Date.parse(iso.replace(" ", "T")) : NaN;
  if (!Number.isFinite(when)) return null;
  const days = Math.round((when - Date.now()) / 86400000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(days) >= 365) return format.format(Math.round(days / 365), "year");
  if (Math.abs(days) >= 30) return format.format(Math.round(days / 30), "month");
  return format.format(days, "day");
}
