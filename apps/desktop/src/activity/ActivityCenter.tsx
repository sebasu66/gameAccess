import { useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import CircularScrollbar from "../CircularScrollbar";
import { useI18n } from "../i18n";
import { clearActivity, useActivity } from "./activity";
import { noticesOf } from "./activityFeed";
import ActivityCard from "./ActivityCard";
import { useAgo } from "./useAgo";
import "./activity-center.css";

/**
 * Los avisos guardados, **en la columna de la derecha** (Seba, 2026-11-28), que es donde estaban antes: no flota ni
 * se arrastra, aparece y desaparece con la campanita de la barra de estado.
 *
 * Son **las mismas tarjetas** que pasan arriba a la derecha, una debajo de la otra y con su imagen, porque es la
 * misma cosa contada dos veces. Nada más: sin pestañas de filtro, sin encabezado y sin aspa —se cierra con la
 * misma campanita—; abajo, borrar lo terminado, en voz baja.
 *
 * Va **colgada del cuerpo** y no donde la pone la campanita: la barra de estado esconde lo que se le sale
 * (`overflow: hidden`, por los textos que no entran), y la columna, aunque está fija, quedaba cortada por el
 * borde derecho de la barra: las tarjetas se veían con el texto y la imagen comidos (Seba, 2026-11-28).
 */
export default function ActivityCenter() {
  const { t } = useI18n();
  const ago = useAgo();
  const entries = useActivity();
  const scroll = useRef<HTMLDivElement>(null);
  const notices = useMemo(() => noticesOf(entries), [entries]);

  // Sin avisos no se muestra nada (Seba, 2026-12-04): ni columna ni mensaje de «todavía no pasó nada».
  if (!notices.length) return null;
  return createPortal(<aside className="ga-center" aria-label={t("processesTitle")}>
    <div className="ga-center-scroll" ref={scroll}>
      <ol className="ga-center-list">
        {notices.map(notice => <li key={notice.id}><ActivityCard notice={notice} time={ago(notice.at)} /></li>)}
      </ol>
      {/* La barra de desplazar de la casa: la línea fina con la perilla redonda (CircularScrollbar.tsx). */}
      <CircularScrollbar targetRef={scroll} label={t("processesTitle")} />
    </div>
    {notices.length ? <button type="button" className="ga-center-clear" onClick={clearActivity}>{t("activityClear")}</button> : null}
  </aside>, document.body);
}
