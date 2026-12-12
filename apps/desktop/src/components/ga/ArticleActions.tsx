import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** El pie de la nota abierta: `undefined` fuera de una nota, `null` mientras la nota lo está armando. */
export const ArticleFoot = createContext<HTMLElement | null | undefined>(undefined);

/**
 * Los botones de una pieza: dentro de una nota sobre el humo (GaArticle) van a su pie; en cualquier otro lugar quedan
 * donde están. Un botón que envía un formulario lo nombra con `form`, porque en el pie ya no está adentro de él.
 */
export function GaArticleActions({ children }: { children: ReactNode }) {
  const foot = useContext(ArticleFoot);
  if (foot === undefined) return <div className="ga-actions">{children}</div>;
  return foot ? createPortal(children, foot) : null;
}
