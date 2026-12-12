import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CircularScrollbar from "../CircularScrollbar";
import { useI18n } from "../i18n";
import { burnAway } from "../motion/burnAway";
import { motionOk } from "../motion/gsap";
import { clearActivity, markActivitySeen, useActivity } from "./activity";
import { noticesOf } from "./activityFeed";
import ActivityCard from "./ActivityCard";
import { useAgo } from "./useAgo";
import { useAutoClose } from "./useAutoClose";
import "./activity-center.css";

/**
 * Los avisos guardados, **en la columna de la derecha** (Seba, 2026-11-28), que es donde estaban antes: no flota ni
 * se arrastra, aparece y desaparece con la campanita de la barra de estado.
 *
 * Son **las mismas tarjetas** que pasan arriba a la derecha, una debajo de la otra y con su imagen, porque es la
 * misma cosa contada dos veces. La pila termina en un panelito con **marcar como leído** y **borrar historial**
 * (Seba, 2026-12-10); al borrar, los avisos se queman como un juego al que se le puso «no me gusta».
 *
 * Se cierra con la campanita, y sola: a los 20 segundos sin el puntero cerca o apenas se va a otro lado
 * (useAutoClose.ts).
 *
 * Va **colgada del cuerpo** y no donde la pone la campanita: la barra de estado esconde lo que se le sale
 * (`overflow: hidden`, por los textos que no entran), y la columna, aunque está fija, quedaba cortada por el
 * borde derecho de la barra: las tarjetas se veían con el texto y la imagen comidos (Seba, 2026-11-28).
 */
export default function ActivityCenter({ onClose }: { onClose?: () => void }) {
  const { t } = useI18n();
  const ago = useAgo();
  const entries = useActivity();
  const scroll = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const notices = useMemo(() => noticesOf(entries), [entries]);
  const [burning, setBurning] = useState(false);
  useAutoClose([scroll, foot], burning ? undefined : onClose);

  const read = () => { markActivitySeen(); onClose?.(); };
  // Lo que sigue en curso no se borra, así que tampoco se quema.
  const clear = () => {
    const done = () => { clearActivity(); onClose?.(); };
    const items = [...scroll.current?.querySelectorAll<HTMLElement>(".ga-center-list > li:not([data-running])") ?? []];
    if (!items.length || !motionOk()) { done(); return; }
    setBurning(true);
    // Todo: el panelito y las tarjetas, de abajo hacia arriba, una apenas después de la otra.
    const base = foot.current;
    const pieces = items.reverse().map(item => ({ card: item.firstElementChild as HTMLElement, host: item }));
    if (base?.parentElement) pieces.unshift({ card: base, host: base.parentElement });
    let left = pieces.length;
    pieces.forEach(({ card, host }, index) => burnAway(card, host, () => {
      card.style.visibility = "hidden";
      if (--left === 0) done();
    }, index * 0.09));
  };

  // Sin avisos no se muestra nada (Seba, 2026-12-04): ni columna ni mensaje de «todavía no pasó nada».
  if (!notices.length) return null;
  return createPortal(<aside className="ga-center" aria-label={t("processesTitle")}>
    <div className="ga-center-scroll" ref={scroll}>
      <ol className="ga-center-list">
        {notices.map(notice => <li key={notice.id} data-running={notice.running || undefined}><ActivityCard notice={notice} time={ago(notice.at)} onOpened={onClose} /></li>)}
      </ol>
      {/* La barra de desplazar de la casa: la línea fina con la perilla redonda (CircularScrollbar.tsx). */}
      <CircularScrollbar targetRef={scroll} label={t("processesTitle")} />
    </div>
    <div className="ga-center-foot" ref={foot}>
      <button type="button" className="ga-note-action" disabled={burning} onClick={read}>{t("activityMarkRead")}</button>
      <button type="button" className="ga-note-action" disabled={burning} onClick={clear}>{t("activityClear")}</button>
    </div>
  </aside>, document.body);
}
