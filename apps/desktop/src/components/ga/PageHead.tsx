import type { ReactNode } from "react";
import "./page-head.css";

/**
 * The header of a page inside Explorar (Seba, 2026-12-14): the same format on every page, the way the taste profile
 * has it — a picture or an icon in a fixed box, the page title in the display face, one line of lead underneath and
 * the page's own actions on the right. Smart search, AI suggestions and the taste profile all use it.
 */
export default function PageHead({ art, title, lead, actions, id }: { art: ReactNode; title: string; lead?: ReactNode; actions?: ReactNode; id?: string }) {
  return <header className="ga-page-head">
    <div className="ga-page-art" aria-hidden="true">{art}</div>
    <div className="ga-page-text">
      <h1 id={id} className="ga-page-title">{title}</h1>
      {lead ? <p className="ga-hint ga-page-lead">{lead}</p> : null}
    </div>
    {actions ? <div className="ga-page-actions">{actions}</div> : null}
  </header>;
}
