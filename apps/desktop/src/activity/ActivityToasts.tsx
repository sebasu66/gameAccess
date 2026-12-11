import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import toast, { useToaster } from "react-hot-toast/headless";
import { useActivity, type ActivityEntry } from "./activity";
import { getNotice, toldByToasts, useNotice } from "../notice/notice";
import { setToastSlot } from "./toastSlot";
import { noticesOf, type Notice } from "./activityFeed";
import ActivityCard from "./ActivityCard";
import { gsap, motionOk } from "../motion/gsap";
import { useAgo } from "./useAgo";
import "./toasts.css";

/**
 * La pila de avisos, arriba a la derecha (Seba, 2026-11-27). **No reserva una columna**: aparecen, se los lee y se
 * van solos; lo que quedó se mira después en el centro que abre la campanita.
 *
 * La cola la lleva **react-hot-toast en modo headless** (`react-hot-toast/headless`): la librería se ocupa de los
 * tiempos, de pausar mientras el puntero está encima y del ciclo de vida de cada aviso, y **nosotros dibujamos
 * todo**. Es a propósito: así la pila y el centro de la campanita son la misma tarjeta.
 *
 * Una por tipo, no una por aviso. Lo que está en curso se queda mientras dure; lo terminado se va al rato.
 */
/**
 * Cuánto se queda cada uno. **Ninguno se queda para siempre** (Seba, 2026-11-28): una descarga avisa que empezó y
 * después que terminó, bien o mal, y el durante se mira en la barra del pie, que para eso tiene la barra de
 * celdas. Un error se queda el doble, porque hay algo que leer y decidir.
 */
const LIFE: Record<string, number> = { error: 10_000, warning: 8_000, done: 5_000, info: 5_000 };
/** Cuántos se ven a la vez: más que esto es una lista, y para eso está el centro. */
const STACK = 4;

export default function ActivityToasts() {
  const entries = useActivity();
  const ago = useAgo();
  const { toasts, handlers } = useToaster();
  /** Lo que ya estaba al abrir la aplicación no se anuncia: son noticias viejas. */
  const opened = useRef(Date.now());
  /** Qué se levantó de cada tipo, para no volver a pedirlo en cada render. */
  const shown = useRef(new Map<string, string>());

  // Lo que ya se está diciendo en la tarjeta del aviso (GaNotice) no se repite abajo de ella, ni vuelve cuando se la
  // cierra; si la entrada cambia (terminó), eso sí es una novedad.
  const card = useNotice();
  const carded = useRef(new Map<string, string>());
  const said = (entry: ActivityEntry) => {
    const now = getNotice();
    const sign = `${entry.state}:${entry.title}:${entry.text ?? ""}`;
    if (now && now.entry === entry.key && !toldByToasts(now)) { carded.current.set(entry.key, sign); return true; }
    return carded.current.get(entry.key) === sign;
  };

  useEffect(() => {
    const fresh = entries.filter(entry => !entry.seen && (entry.startedAt >= opened.current || entry.state === "running") && !said(entry));
    const notices = noticesOf(fresh);
    const alive = new Set(notices.map(notice => notice.id));

    for (const notice of notices) {
      // Lo que identifica «este aviso»: si no cambió, el que ya está puesto sigue como está y no se le reinicia
      // el reloj.
      // Mientras algo está en curso **el texto no cuenta**: si contara, cada tramo de una descarga levantaría el
      // aviso de nuevo y nunca se iría de la pantalla.
      const sign = notice.running ? `${notice.count}:en-curso` : `${notice.count}:${notice.text}:${notice.tone}`;
      if (shown.current.get(notice.id) === sign) continue;
      shown.current.set(notice.id, sign);
      toast.custom(() => null, { id: notice.id, duration: LIFE[notice.tone] });
    }
    for (const id of [...shown.current.keys()]) {
      if (alive.has(id)) continue;
      toast.dismiss(id);
      shown.current.delete(id);
    }
  }, [entries, card?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // El contenido se busca por id al dibujar: así una descarga que avanza se actualiza sola.
  const live = new Map<string, Notice>(noticesOf(entries.filter(entry => !entry.seen && !said(entry))).map(notice => [notice.id, notice]));
  // Los que se están yendo siguen en la lista hasta que termina su animación de salida.
  const pile = toasts.slice(0, STACK + 2);

  // La columna está siempre: arriba, el lugar del aviso que pide algo; debajo, la pila.
  return createPortal(
    <div className="ga-toasts">
    <div ref={setToastSlot} className="ga-toasts-card" />
    <ol className="ga-toasts-list" onMouseEnter={handlers.startPause} onMouseLeave={handlers.endPause}>
      {pile.map((item, index) => {
        const notice = live.get(item.id);
        if (!notice) return null;
        return <Slot key={item.id} id={item.id} going={!item.visible} aria={item.ariaProps}>
          {/* La imagen ancha solo en la primera: cuatro con imagen se comen media pantalla. */}
          <ActivityCard notice={notice} withImage={index === 0} time={ago(notice.at)} onClose={() => toast.dismiss(item.id)} onOpened={() => toast.dismiss(item.id)} />
        </Slot>;
      })}
    </ol>
    </div>,
    document.body,
  );
}

/**
 * Un lugar de la pila, que se anima al entrar y al salir **con GSAP** (Seba, 2026-11-28), como el resto de la
 * aplicación. Entra corriéndose desde afuera; al salir se va y además **cierra su propio alto**, así los de abajo
 * suben en el mismo movimiento en vez de pegar un salto cuando desaparece.
 *
 * El aviso no se saca de la lista hasta que la salida termina: la librería lo deja marcado como «yéndose» y recién
 * ahí se lo quita.
 */
function Slot({ id, going, aria, children }: { id: string; going: boolean; aria: Record<string, string>; children: React.ReactNode }) {
  const box = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (!box.current || !motionOk()) return;
    // `fromTo` y no `from`: en desarrollo React monta dos veces, y un `from` cortado a la mitad deja la tarjeta
    // en el valor de arranque —invisible— porque no sabe a dónde volver.
    const tween = gsap.fromTo(box.current,
      { autoAlpha: 0, x: 28, scale: .96 },
      { autoAlpha: 1, x: 0, scale: 1, duration: .34, ease: "power3.out", clearProps: "transform,visibility" });
    return () => { tween.kill(); };
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!going || !el) return;
    if (!motionOk()) { toast.remove(id); return; }
    const gap = parseFloat(getComputedStyle(el.parentElement!).rowGap) || 0;
    gsap.set(el, { height: el.offsetHeight, overflow: "hidden" });
    const tween = gsap.to(el, {
      autoAlpha: 0, x: 28, scale: .96, height: 0, marginBottom: -gap,
      duration: .3, ease: "power2.in", onComplete: () => toast.remove(id),
    });
    return () => { tween.kill(); };
  }, [going, id]);
  return <li ref={box} className="ga-toasts-item" {...aria}>{children}</li>;
}
