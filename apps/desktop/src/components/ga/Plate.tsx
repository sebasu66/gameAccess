/**
 * Una placa de equipo: el cuerpo con las esquinas cortadas y la línea grabada por dentro, y su franja de título
 * (docs/GUI_DESIGN.md §4.45). Es la moldura de las bahías del rack hecha pieza, para armar pantallas temáticas.
 */
import type { ReactNode } from "react";
import "./plate.css";

export function GaPlate({ title, tools, className = "", children }: { title?: string; tools?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={`ga-plate ${className}`.trim()} aria-label={title}>
    {title ? <header className="ga-plate-head"><h3 className="ga-plate-title">{title}</h3>{tools}</header> : null}
    {children}
  </section>;
}
