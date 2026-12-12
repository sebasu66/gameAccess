import type { ReactNode } from "react";
import "./content-area.css";

/**
 * **El contenedor maestro del contenido** (Seba, 2026-11-28): el mismo para todas las páginas que muestran algo
 * —texto, grillas, exploración, configuración, ayuda—, para que no haya una estructura por pantalla. Antes cada
 * una traía su aire y venía de un lugar distinto: 28 px las de Inicio, 32 el Manager, 34 los mazos, repartidos
 * entre el relleno del contenedor, el del marco que se desplaza y el de la pantalla.
 *
 * Acá adentro va **el contenido**. Lo que enmarca —un banner, el fondo, la tira con el personaje de una
 * colección— va afuera y puede llegar al borde: es adorno, no contenido.
 *
 * Las páginas del jugador (las colecciones) pueden tener la suya; todo lo demás usa ésta.
 */
export default function GaContent({ children, className, scroll = false }: { children: ReactNode; className?: string; scroll?: boolean }) {
  return <div className={`ga-content${scroll ? " is-scroll" : ""}${className ? ` ${className}` : ""}`}>{children}</div>;
}
