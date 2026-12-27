import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ActivityCard from "../activity/ActivityCard";
import { heroArt, type Notice as ToastNotice } from "../activity/activityFeed";
import type { ActivitySeverity } from "../activity/activity";
import { useToastSlot } from "../activity/toastSlot";
import { useAgo } from "../activity/useAgo";
import { gsap, motionOk, useGSAP } from "../motion/gsap";
import { useI18n } from "../i18n";
import { hideNotice, NOTICE_TIMER_MS, toldByToasts, useNotice, type Notice, type NoticeDetails, type NoticeTone } from "./notice";
import { useOpeningSettled } from "../centralDialog/openingSettled";
import "./notice.css";

/** El color de la tarjeta según lo que dice el aviso. */
const SEVERITY: Record<NoticeTone, ActivitySeverity> = { ok: "done", info: "info", frost: "info", danger: "warning", error: "error" };

/** The notice's folded section: its text loads the first time it opens and scrolls inside it. */
function NoticeDetailsSection({ details }: { details: NoticeDetails }) {
  const { t } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const opened = useRef(false);
  const toggle = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!event.currentTarget.open || opened.current) return;
    opened.current = true;
    void details.load().then(setText, error => setText(String(error instanceof Error ? error.message : error)));
  };
  return <details className="ga-notice-details" onToggle={toggle}>
    <summary>{details.label}</summary>
    <pre>{text ?? t("noticeDetailsLoading")}</pre>
  </details>;
}

/**
 * The single notice, mounted once at the app root (docs/GUI_DESIGN.md §4.9). It is **a toast**: the same card as the
 * pile at the top right (ActivityCard), at the head of that column, with what a toast does not have: its buttons, steps,
 * progress or log.
 */
export default function GaNotice() {
  const { t } = useI18n();
  const ago = useAgo();
  const raised = useNotice();
  const slot = useToastSlot();
  // With the toasts on screen, what only tells something is left to them.
  const told = Boolean(slot && raised && toldByToasts(raised));
  const notice = told ? null : raised;
  useEffect(() => { if (told && raised) hideNotice(raised.id); }, [told, raised?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The opening (the cover with its doors) protects the device: nothing shows over it; the notice waits until it opened.
  const opened = useOpeningSettled();
  const [shown, setShown] = useState<Notice | null>(notice);
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const raisedAt = useMemo(() => Date.now(), [shown?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new notice shows at once; when the store empties, the visible one animates out first, as a toast does.
  useEffect(() => {
    if (notice) { leaving.current = false; setShown(notice); return; }
    if (!shown || !root.current || !motionOk()) { setShown(null); return; }
    leaving.current = true;
    const tween = gsap.to(root.current, { autoAlpha: 0, x: 28, scale: .96, duration: .3, ease: "power2.in", onComplete: () => { if (leaving.current) setShown(null); } });
    return () => { tween.kill(); };
  }, [notice]); // eslint-disable-line react-hooks/exhaustive-deps

  useGSAP(() => {
    if (!shown || !root.current || !motionOk()) return;
    gsap.fromTo(root.current, { autoAlpha: 0, x: 28, scale: .96 }, { autoAlpha: 1, x: 0, scale: 1, duration: .34, ease: "power3.out", overwrite: true, clearProps: "transform,visibility" });
  }, { dependencies: [shown?.id, opened], scope: root });

  // A good result closes itself after a while; the wait stops while the pointer is over it.
  const [held, setHeld] = useState(false);
  const left = useRef(NOTICE_TIMER_MS);
  useEffect(() => { left.current = NOTICE_TIMER_MS; }, [shown?.id]);
  useEffect(() => {
    if (!shown?.timer || !opened || held) return;
    const from = Date.now();
    const wait = window.setTimeout(() => hideNotice(shown.id), left.current);
    return () => { window.clearTimeout(wait); left.current = Math.max(0, left.current - (Date.now() - from)); };
  }, [shown?.id, shown?.timer, opened, held]);

  // Error and confirmation notices take the keyboard focus on their first button; Esc presses the first (Cancel/Close).
  useEffect(() => {
    if (!shown || !opened || shown.timer || !shown.actions.length) return;
    const first = root.current?.querySelector<HTMLButtonElement>(".ga-note-action");
    first?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); shown.actions[0].run(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [shown?.id, opened]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown || !opened) return null;
  const running = Boolean(shown.steps?.some(step => step.state === "running")) || shown.progress === null || (shown.progress !== undefined && shown.progress < 1 && shown.tone !== "error");
  const toast: ToastNotice = {
    id: `notice-${shown.id}`, category: "app", title: shown.title, count: 1, text: shown.text ?? "", tone: SEVERITY[shown.tone], running,
    image: shown.game?.appId ? heroArt(shown.game.appId) : shown.game?.image ?? undefined, at: raisedAt,
    actions: shown.actions.map(action => ({ label: action.label, run: action.run, title: action.title,
      main: action.kind !== undefined && action.kind !== "secondary", danger: action.kind === "danger" })),
  };
  const card = (
    <div ref={root} className="ga-notice" data-tone={shown.tone} role={shown.tone === "error" ? "alert" : "status"} aria-live="polite" aria-label={t("toastRegion")}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      {/* Mientras hay un proceso andando y nada que apretar, no se cierra: se perdería de vista. */}
      <ActivityCard notice={toast} time={ago(raisedAt)} onClose={running && !shown.actions.length ? undefined : () => hideNotice(shown.id)}>
        {shown.steps?.length ? (
          <ol className="ga-notice-steps">{shown.steps.map((step, index) => <li key={index} data-state={step.state}><i aria-hidden="true" />{step.label}</li>)}</ol>
        ) : null}
        {shown.progress !== undefined ? <i className="ga-notice-progress" data-indeterminate={shown.progress === null || undefined}><b style={shown.progress === null ? undefined : { transform: `scaleX(${shown.progress})` }} /></i> : null}
        {shown.details ? <NoticeDetailsSection key={shown.id} details={shown.details} /> : null}
      </ActivityCard>
    </div>
  );
  return slot ? createPortal(card, slot) : card;
}
