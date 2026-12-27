import { useState, type ReactNode } from "react";
import { useI18n } from "../../i18n";
import { ArticleFoot } from "./ArticleActions";
import { GaClose } from "./Buttons";
import { GaSmoke } from "./GaSmoke";
import "./magazine.css";

/** Datos con su nombre al lado, uno por renglón. */
export function GaFacts({ rows }: { rows: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return <dl className="ga-facts">{rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>;
}

/** Notas cortas, una debajo de otra; `numbered` les pone su número grande a la izquierda. */
export function GaPoints({ numbered, items }: { numbered?: boolean; items: ReadonlyArray<{ key: string; content: ReactNode }> }) {
  const List = numbered ? "ol" : "ul";
  return <List className="ga-magazine-points" data-numbered={numbered || undefined}>
    {items.map((item, index) => <li key={item.key} className="ga-magazine-point">
      {numbered ? <span className="ga-magazine-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span> : null}
      <div>{item.content}</div>
    </li>)}
  </List>;
}

/**
 * Una nota abierta sobre el humo (docs/GUI_DESIGN.md §4.59, Seba 2026-11-30): sin panel ni borde, el contenido va
 * directo sobre el humo, en **una columna centrada que lo alinea todo**: el título y el contenido arrancan en su borde
 * izquierdo; el único botón de cerrar y los botones del pie (ArticleActions.tsx) terminan en el derecho. Una raya
 * separa el encabezado y otra el pie. `size` elige el ancho de la columna según lo que lleva. `backdrop` es su
 * ilustración, tenue, con su esquina en la del contenido, la del cerrar.
 */
/** El ancho de la columna: un formulario, un texto para leer o cosas lado a lado. */
export type GaArticleSize = "narrow" | "regular" | "wide";

export function GaArticle({ title, size = "wide", backdrop, onClose, children }: { title: string; size?: GaArticleSize; backdrop?: ReactNode; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  return <GaSmoke className={`ga-article is-${size}`} label={title} onClose={onClose}>
    {backdrop ? <div className="ga-article-art" aria-hidden="true">{backdrop}</div> : null}
    <header className="ga-article-head">
      <h2 className="ga-magazine-title">{title}</h2>
      <GaClose label={t("close")} onClick={onClose} data-autofocus />
    </header>
    <div className="ga-article-body">
      <ArticleFoot.Provider value={foot}><div className="ga-article-content ga-stack">{children}</div></ArticleFoot.Provider>
    </div>
    <footer className="ga-article-foot" ref={setFoot} />
  </GaSmoke>;
}
