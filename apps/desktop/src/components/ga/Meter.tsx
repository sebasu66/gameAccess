/** Un nivel en celdas: se prenden las primeras `level` de `steps`. Lo que significa se dice en `label` (docs/GUI_DESIGN.md §4.45). */
import "./meter.css";

export function GaMeter({ level, steps = 5, label }: { level: number; steps?: number; label: string }) {
  return <span className="ga-meter" role="img" aria-label={label} title={label} data-level={level} data-full={level >= steps || undefined}>
    {Array.from({ length: steps }, (_, index) => <i key={index} className={index < level ? "is-on" : undefined} />)}
  </span>;
}
