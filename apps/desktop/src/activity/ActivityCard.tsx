import type { ReactNode } from "react";
import { AlertTriangle, Check, Download, Info, Loader2, X, type LucideIcon } from "lucide-react";
import { GaClose } from "../components/ga/Buttons";
import { useI18n } from "../i18n";
import type { ActivitySeverity } from "./activity";
import type { Notice } from "./activityFeed";
import "./activity-card.css";

/**
 * **La tarjeta de un aviso, una sola para todos lados** (Seba, 2026-11-27): la que aparece arriba a la derecha y la
 * que arma el centro de la campanita son esta misma. Antes eran dos diseños para la misma cosa.
 *
 * Es la grilla que dibujó Seba: **dos columnas**, la del estado a la izquierda ocupando todo el alto, y a la
 * derecha las filas —qué está pasando con la hora, el texto, la imagen ancha del juego y los botones—. Las filas
 * que no tienen nada no se dibujan y las demás suben; el dibujo del estado no se mueve nunca de su lugar.
 *
 * El estado es **un círculo liso de color con el símbolo blanco en el medio** (Seba): se lee de un vistazo y de
 * lejos, sin leer una palabra.
 */
/** El símbolo blanco del círculo: una equis cuando algo falló, el triángulo para un aviso, el tilde cuando salió
 *  bien (Seba, 2026-11-28). */
const TONE_ICON: Record<ActivitySeverity, LucideIcon> = {
  error: X, warning: AlertTriangle, done: Check, info: Info,
};

export interface ActivityCardProps {
  notice: Notice;
  /** La imagen ancha solo donde hay lugar: en la pila, en la primera; en el centro, en todas. */
  withImage?: boolean;
  /** Cuándo fue, ya dicho en palabras. */
  time: string;
  onClose?: () => void;
  /** Renglones propios de un aviso (sus pasos, su avance, un registro), antes de los botones. */
  children?: ReactNode;
}

export default function ActivityCard({ notice, withImage = true, time, onClose, children }: ActivityCardProps) {
  const { t } = useI18n();
  const Icon = notice.running ? Loader2 : notice.category === "downloads" && notice.tone === "info" ? Download : TONE_ICON[notice.tone];
  const image = withImage ? notice.image : undefined;
  return <article className="ga-note" data-tone={notice.tone} data-running={notice.running || undefined}>
    <span className="ga-note-state" aria-hidden="true">
      <Icon size={notice.tone === "error" && !notice.running ? 20 : 18} strokeWidth={2.6} className={notice.running ? "ga-note-spin" : undefined} />
    </span>
    <div className="ga-note-body">
    <div className="ga-note-head">
      <b>{notice.title}{notice.count > 1 ? ` · ${notice.count}` : ""}</b>
      <time dateTime={new Date(notice.at).toISOString()}>{time}</time>
      {onClose ? <GaClose small className="ga-note-close" label={t("close")} onClick={onClose} /> : null}
    </div>
    {/* En `span` y no en `p`: un párrafo trae el margen de la regla general de los textos, y acá el espacio lo
        pone la grilla. */}
    <span className="ga-note-text">{notice.text}</span>
    {image ? <span className="ga-note-art"><img src={image} alt="" draggable={false} loading="lazy" /></span> : null}
    {children}
    {notice.actions?.length ? <div className="ga-note-actions">
      {notice.actions.map((action, index) => <button key={action.label} type="button" title={action.title}
        className={["ga-note-action", (action.main ?? index === 0) && "is-main", action.danger && "is-danger"].filter(Boolean).join(" ")} onClick={action.run}>{action.label}</button>)}
    </div> : null}
    </div>
  </article>;
}
