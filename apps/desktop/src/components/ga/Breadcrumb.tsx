import { Play } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import "./crumbs.css";

/**
 * **El camino, uno solo para toda la aplicación** (Seba, 2026-11-28): el triangulito, los lugares separados por
 * barras y el último en blanco, que es dónde estás parado. Vivía solo en la ficha ancha del juego
 * (`.ga-sheet-path`); acá pasa al nivel general para que ninguna pantalla invente el suyo.
 *
 * Solo dice qué pone; cómo se ve es del sabor (`--ga-crumb-*`) y cómo se acomoda, de la pantalla que lo usa.
 */
export interface GaBreadcrumbProps {
  /** Los lugares de arriba, en orden: «Librería», «Puzles»… */
  trail: readonly string[];
  /** Dónde estás: va en blanco y se recorta si no entra. */
  current: string;
  label: string;
  /** El dibujo de la izquierda; por defecto el triangulito. `null` lo saca. */
  icon?: ReactNode | null;
  className?: string;
}

export default function GaBreadcrumb({ trail, current, label, icon, className }: GaBreadcrumbProps) {
  return <nav className={className ? `ga-crumbs ${className}` : "ga-crumbs"} aria-label={label}>
    {icon === null ? null : icon ?? <Play aria-hidden="true" />}
    {trail.map(step => <Fragment key={step}><span>{step}</span><i aria-hidden="true">/</i></Fragment>)}
    <b>{current}</b>
  </nav>;
}
