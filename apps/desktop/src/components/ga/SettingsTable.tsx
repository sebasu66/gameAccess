import type { ReactNode } from "react";
import "./settings-table.css";

/**
 * Configuración como la de un videojuego (Seba, 2026-12-03): bloques anchos, **como mucho dos columnas**, y en cada uno
 * **una opción por fila**: el nombre (y su explicación) a la izquierda, el control a la derecha. Solo distribución:
 * medidas de `templates/base.css`, líneas y letras del sabor.
 */
export function GaSettingsTable({ children }: { children: ReactNode }) {
  return <div className="ga-settings-screen-table"><div className="ga-settings-table">{children}</div></div>;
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
