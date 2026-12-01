import { useState, type ReactNode, type SyntheticEvent } from "react";
import "./settings-table.css";

/**
 * Configuración como tabla (Seba, 2026-11-30): bloques con su título y, adentro, **una opción por fila** —nombre y
 * explicación a la izquierda, el control a la derecha—. En pantallas anchas los bloques van en varias columnas.
 */
export function GaSettingsTable({ children }: { children: ReactNode }) {
  // La explicación de la opción señalada (con el puntero o con el foco) va a un lado: las filas quedan cortas.
  const [help, setHelp] = useState<{ title: string; text: string } | null>(null);
  const show = (event: SyntheticEvent) => {
    const row = (event.target as Element).closest(".ga-setting-row");
    const text = row?.querySelector(".ga-setting-name .ga-hint")?.textContent;
    if (row && text) setHelp({ title: row.querySelector(".ga-setting-name > :first-child")?.textContent ?? "", text });
  };
  return <div className="ga-settings-screen-table" onPointerOver={show} onFocus={show}>
    <div className="ga-settings-table">{children}</div>
    <aside className="ga-settings-help" aria-live="polite">
      {help ? <><h3 className="ga-settings-help-title">{help.title}</h3><p>{help.text}</p></> : null}
    </aside>
  </div>;
}

export function GaSettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="ga-settings-block" data-panel={id} aria-label={title}>
    <h2 className="ga-settings-block-title">{title}</h2>
    {children}
  </section>;
}

export function GaSettingRow({ label, htmlFor, hint, children }: { label: ReactNode; htmlFor?: string; hint?: ReactNode; children?: ReactNode }) {
  return <div className="ga-setting-row">
    <div className="ga-setting-name">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
      {hint ? <p className="ga-hint">{hint}</p> : null}
    </div>
    <div className="ga-setting-control">{children}</div>
  </div>;
}
