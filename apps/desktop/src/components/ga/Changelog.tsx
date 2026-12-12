/**
 * Un registro de cambios: cada versión con su fecha, su texto de presentación y los cambios agrupados por tipo, el tipo
 * en su propia columna (docs/GUI_DESIGN.md §4.61).
 */
import type { ReactNode } from "react";
import "./changelog.css";

export interface GaReleaseGroup { key: string; label: string; items: { key: string; content: ReactNode }[] }

export function GaRelease({ title, date, summary, groups }: { title: string; date?: string; summary?: ReactNode; groups: GaReleaseGroup[] }) {
  return <section className="ga-release">
    <header className="ga-release-head"><h3 className="ga-heading">{title}</h3>{date ? <span className="ga-hint">{date}</span> : null}</header>
    {summary ? <div className="ga-release-summary">{summary}</div> : null}
    {groups.map(group => <div key={group.key} className="ga-release-group" data-kind={group.key}>
      <h4 className="ga-label">{group.label}</h4>
      <ul>{group.items.map(item => <li key={item.key}>{item.content}</li>)}</ul>
    </div>)}
  </section>;
}
