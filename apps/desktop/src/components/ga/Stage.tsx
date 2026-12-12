import type { ReactNode } from "react";
import "./stage.css";

/**
 * Una pantalla como las de un juego (Seba, 2026-11-30): el contenido a la izquierda, junto al menú, creciendo hacia la
 * derecha; y la ilustración anclada a la derecha, a todo el alto y fundida hacia la izquierda. Sin ilustración, el
 * contenido tiene todo el ancho. La imagen se genera con lo importante a la derecha y la izquierda tranquila.
 */
export function GaStage({ art, children }: { art?: string; children: ReactNode }) {
  return <div className="ga-stage" data-art={art ? true : undefined}>
    {art ? <img className="ga-stage-art" src={art} alt="" draggable={false} /> : null}
    <div className="ga-stage-content">{children}</div>
  </div>;
}
