import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import PictureTriangle from "./PictureTriangle";
import { gsap, Flip } from "../../motion/gsap";
import { buildSlide } from "./slideBuild";
import { useI18n } from "../../i18n";
import "./slide-deck.css";

/**
 * Presentación de slides `GaSlideDeck` (Seba, 2026-12-15): una página por vez, como la presentación de gameaccess.site.
 * La captura ocupa casi toda la página, en profundidad, sobre un piso que la refleja (como la colección de carreras); un
 * panel de vidrio compacto con el título, el texto y los botones se monta sobre su borde, y cambia de lado en cada
 * página. Lo propio de la página (el logo, los géneros, la valoración, el radar) se apoya sobre el borde de abajo de la
 * captura y las citas flotan sobre ella, más cerca: con el puntero cada plano se corre distinto (parallax). Las páginas
 * pasan solo con las flechas (abajo a la izquierda) o el teclado: nunca solas. Arriba a la izquierda, debajo del camino,
 * la cabecera de la página; la captura empieza debajo de ella. El panel reúne en una columna, de arriba abajo: el logo
 * del juego centrado y una línea con qué es y cuándo se hizo, el título y el texto de la página y, al pie, lo que la
 * acompaña (los géneros, las notas, el radar), cada parte separada por una línea apenas visible. Queda centrado con la
 * captura en lo alto y, si crece, nunca la pasa por arriba. La plantilla es fija: quien la usa solo le da el contenido.
 */
export interface GaSlide {
  key: string;
  /** La captura del juego que ocupa la página. */
  picture?: string;
  pictureOverlay?: ReactNode;
  /** De qué lado va el texto; la captura queda del otro. */
  side?: "start" | "end";
  /** La línea chica del HUD (sección, número) y el título de la página. */
  kicker?: string;
  title: string;
  titleBadge?: ReactNode;
  cardArt?: ReactNode;
  mastheadMeta?: ReactNode;
  /** La bajada: una frase debajo del título, que se lee como su subtítulo y no como el primer párrafo. */
  lead?: string;
  /** El texto de la página. */
  body?: ReactNode;
  /** En primer plano al pie, sobre el borde de abajo de la captura, junto al panel (un collage de placas). */
  base?: ReactNode;
  /** En primer plano en la otra punta de la captura, sobre su borde de abajo (el radar, un panel de datos). */
  aside?: ReactNode;
  /** Una pieza chica sobre el reflejo, debajo de la captura y con su misma perspectiva (una cita de una reseña). */
  note?: ReactNode;
  /** Los botones de la página, dentro del panel, debajo del texto. */
  actions?: ReactNode;
  /** Lo que acompaña al texto, al pie del panel en una grilla pareja: los géneros, las notas, el radar. */
  extra?: ReactNode;
}

/** Presentation content only: a report slide cannot choose its own geometry. */
export type GaReportSlide = Omit<GaSlide, "side"> & { side?: never };

type Props = (
  | { layout: "report"; slides: GaReportSlide[] }
  | { layout?: "adaptive"; slides: GaSlide[] }
) & {
  /** El nombre de la presentación para los lectores de pantalla. */
  label: string;
  /** Lo que queda fijo arriba a la derecha (acciones de toda la presentación). */
  tools?: ReactNode;
  /** Lo que encabeza el panel en todas las páginas: el logo del juego, centrado. */
  masthead?: { logo: ReactNode };
  /** La cabecera de la página (PageHead), arriba a la izquierda, debajo del camino; la captura empieza debajo. */
  heading?: ReactNode;
  /** Lo que queda junto a la navegación en todas las páginas (Me gusta, No me gusta, Ver ficha). */
  controls?: ReactNode;
  /** La presentación es nueva: su primera página se arma en vivo la primera vez que se ve (slideBuild.ts). */
  build?: boolean;
  className?: string;
};

function setReportShotRatio(image: HTMLImageElement | null) {
  if (!image?.naturalWidth || !image.naturalHeight) return;
  const shot = image.parentElement;
  if (!shot?.clientWidth || !shot.clientHeight) return;
  const ratio = image.naturalWidth / image.naturalHeight;
  shot.style.setProperty("--ga-report-shot-ratio", String(ratio));
  shot.style.setProperty("--ga-report-shot-image-width", Math.min(shot.clientWidth, shot.clientHeight * ratio) + "px");
  shot.style.setProperty("--ga-report-shot-image-top", Math.max(0, shot.clientHeight - shot.clientWidth / ratio) + "px");
}

export function GaSlideDeck({ slides, label, tools, masthead, heading, controls, build, className, layout = "adaptive" }: Props) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLElement>(null);
  const count = slides.length;
  const at = Math.min(index, Math.max(0, count - 1));
  const turn = useCallback((next: number) => setIndex(Math.max(0, Math.min(count - 1, next))), [count]);

  // Qué presentación es: la lista de slides se arma de nuevo en cada render de quien la usa, así que la animación de
  // entrada no puede depender del objeto (se repetía sin parar en la app instalada); depende de las claves.
  const signature = slides.map(slide => slide.key).join("|");

  // Solo la primera vez y solo la primera página: se lee de una referencia para que dejar de ser nueva no la repita.
  const building = useRef(build);
  const built = useRef("");

  // Al entrar una página, el panel llega desde su costado, su contenido sube y lo de primer plano aparece desde el piso.
  useLayoutEffect(() => {
    const page = root.current?.querySelector<HTMLElement>(".ga-slides-slide[data-on]");
    if (!page) return undefined;
    if (building.current && at === 0 && built.current !== signature && root.current) {
      return buildSlide(page, root.current, () => { built.current = signature; });
    }
    const parts = (selector: string) => page.querySelectorAll(selector);
    const from = page.dataset.side === "end" ? 60 : -60;
    const fixedReportUi = layout === "report";
    const timeline = gsap.timeline({ defaults: { ease: "power3.out" } })
      .fromTo(parts(".ga-slides-card"), { x: from, opacity: 0 }, { x: 0, opacity: 1, duration: .8 }, .1)
      .fromTo(parts(".ga-slides-column > *"), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: .55, stagger: .06 }, .3)
      .fromTo(parts(".ga-slides-base > *, .ga-slides-aside"), { y: 40, opacity: 0, scale: .94 }, { y: 0, opacity: 1, scale: 1, duration: .8, stagger: .1 }, .5)
      .fromTo(parts(".ga-slides-note"), { y: fixedReportUi ? 0 : -16, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: .25 }, .9);
    return () => { timeline.kill(); gsap.set(page.querySelectorAll(".ga-slides-card, .ga-slides-column > *, .ga-slides-base > *, .ga-slides-aside, .ga-slides-note"), { clearProps: "transform,opacity" }); };
  }, [at, signature, layout]);

  // Project the stable report frame once per resize, never from the active image.
  useLayoutEffect(() => {
    const deck = root.current;
    const shot = deck?.querySelector<HTMLElement>(".ga-slides-shot");
    const page = shot?.closest<HTMLElement>(".ga-slides-slide");
    if (layout !== "report" || !deck || !shot || !page) return;
    const alignFrame = () => {
      deck.querySelectorAll<HTMLImageElement>(".ga-slides-shot > img").forEach(setReportShotRatio);
      const style = getComputedStyle(page);
      const camera = Number.parseFloat(style.perspective);
      const depth = Number.parseFloat(style.getPropertyValue("--ga-slides-depth")) || 0;
      const turn = -(Number.parseFloat(style.getPropertyValue("--ga-slides-turn")) || 0) * Math.PI / 180;
      const viewCenter = page.clientWidth / 2;
      const origin = shot.offsetLeft + shot.offsetWidth / 2;
      if (!Number.isFinite(camera) || camera <= 0 || !shot.offsetWidth) return;
      const projectedShift = (edge: number) => {
        const x = origin + edge * Math.cos(turn);
        const z = depth - edge * Math.sin(turn);
        return viewCenter + (x - viewCenter) * camera / (camera - z) - (origin + edge);
      };
      const nearZ = depth + shot.offsetWidth / 2 * Math.sin(turn);
      const verticalCenter = page.clientHeight / 2;
      const nearScale = camera / (camera - nearZ);
      const projectY = (y: number) => verticalCenter + (y - verticalCenter) * nearScale;
      const floor = page.querySelector<HTMLElement>(".ga-slides-floor");
      if (floor?.offsetHeight) {
        const horizon = page.clientHeight - floor.offsetHeight;
        const bottom = verticalCenter + (horizon - verticalCenter) / nearScale;
        deck.style.setProperty("--ga-report-floor-comp", (bottom - horizon) + "px");
        const farZ = depth - shot.offsetWidth / 2 * Math.sin(turn);
        const farBottom = verticalCenter + (bottom - verticalCenter) * camera / (camera - farZ);
        deck.style.setProperty("--ga-report-far-bottom", farBottom + "px");
      }
      deck.style.setProperty("--ga-report-inner-top", projectY(shot.offsetTop) + "px");
      deck.style.setProperty("--ga-report-inner-bottom", (page.clientHeight - projectY(shot.offsetTop + shot.offsetHeight)) + "px");
      deck.style.setProperty("--ga-report-frame-left-shift", projectedShift(-shot.offsetWidth / 2) + "px");
      deck.style.setProperty("--ga-report-frame-right-shift", -projectedShift(shot.offsetWidth / 2) + "px");
    };
    const observer = new ResizeObserver(alignFrame);
    observer.observe(deck);
    observer.observe(shot);
    alignFrame();
    return () => {
      observer.disconnect();
      deck.style.removeProperty("--ga-report-floor-comp");
      deck.style.removeProperty("--ga-report-far-bottom");
      deck.style.removeProperty("--ga-report-inner-top");
      deck.style.removeProperty("--ga-report-inner-bottom");
      deck.style.removeProperty("--ga-report-frame-left-shift");
      deck.style.removeProperty("--ga-report-frame-right-shift");
    };
  }, [layout, signature]);

  // El parallax: dónde está el puntero dentro de la presentación (de -0,5 a 0,5); cada plano se corre distinto.
  useLayoutEffect(() => {
    const deck = root.current;
    if (layout === "report") return;
    const page = deck?.querySelector<HTMLElement>(".ga-slides-slide[data-on]");
    const image = page?.querySelector<HTMLImageElement>(".ga-slides-shot > img");
    const quote = page?.querySelector<HTMLElement>(".ga-slides-note");
    const shot = image?.parentElement;
    const footer = deck?.querySelector<HTMLElement>(".ga-slides-footer");
    const actions = footer?.querySelector<HTMLElement>(".ga-slides-controls");
    const nav = footer?.querySelector<HTMLElement>(".ga-slides-nav");
    const cardSlot = page?.querySelector<HTMLElement>(".ga-slides-card-slot");
    if (!deck || !page || !image || !shot) return;
    let frame = 0;
    const measure = () => {
      const imageBounds = image.getBoundingClientRect();
      const quoteBounds = quote?.getBoundingClientRect();
      const scale = deck.getBoundingClientRect().width / Math.max(1, deck.offsetWidth);
      if (!imageBounds.width || !scale) return;
      if (quote && quoteBounds?.width) {
        const offset = Number.parseFloat(quote.style.getPropertyValue("--ga-review-edge-offset")) || 0;
        const delta = (quoteBounds.right - imageBounds.right) / scale;
        if (Math.abs(delta) > 0.5) quote.style.setProperty("--ga-review-edge-offset", (offset + delta) + "px");
      }
      if (footer && actions && deck.clientWidth > 900) {
        const bounds = footer.getBoundingClientRect();
        const actionWidth = actions.getBoundingClientRect().width;
        const card = cardSlot?.getBoundingClientRect();
        const navWidth = (nav?.offsetWidth ?? 0) * scale;
        const navLeft = card && navWidth ? (card.left + card.right - navWidth) / 2 : bounds.left;
        if (nav && card) footer.style.setProperty("--ga-card-nav-left", ((navLeft - bounds.left) / scale) + "px");
        const gap = 16 * scale;
        let actionsLeft = imageBounds.left;
        if (navWidth && actionsLeft < navLeft + navWidth + gap && actionsLeft + actionWidth > navLeft - gap) {
          actionsLeft = imageBounds.left < navLeft ? navLeft - gap - actionWidth : navLeft + navWidth + gap;
        }
        footer.style.setProperty("--ga-picture-actions-left", ((actionsLeft - bounds.left) / scale) + "px");
        const isMirrored = page.dataset.side === "end";
        const turn = Number.parseFloat(getComputedStyle(page).getPropertyValue("--ga-slides-turn")) || 0;
        const slope = Math.tan(turn * 0.20 * Math.PI / 180) * (isMirrored ? -1 : 1);
        const imageAt = (x: number) => imageBounds.bottom - Math.max(0, slope * imageBounds.width)
          + slope * Math.min(imageBounds.width, Math.max(0, x - imageBounds.left));
        const reviewGap = quoteBounds?.width && !isMirrored
          ? quoteBounds.top + Math.max(0, slope * quoteBounds.width) - imageBounds.bottom
          : 34 * scale;
        const actionBounds = actions.getBoundingClientRect();
        const currentY = Number.parseFloat(footer.style.getPropertyValue("--ga-picture-actions-y")) || 0;
        const targetTop = imageAt(actionsLeft) + Math.max(12 * scale, reviewGap - 16 * scale);
        const currentTop = actionBounds.top + Math.max(0, -slope * actionBounds.width);
        const shift = currentY + (targetTop - currentTop) / scale;
        footer.style.setProperty("--ga-picture-actions-y", Math.min(0, shift) + "px");
      } else {
        footer?.style.removeProperty("--ga-picture-actions-left");
        footer?.style.removeProperty("--ga-picture-actions-y");
        footer?.style.removeProperty("--ga-card-nav-left");
      }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    observer.observe(deck);
    observer.observe(image);
    if (quote) observer.observe(quote);
    if (actions) observer.observe(actions);
    if (cardSlot) observer.observe(cardSlot);
    shot.addEventListener("transitionend", schedule);
    image.addEventListener("load", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      shot.removeEventListener("transitionend", schedule);
      image.removeEventListener("load", schedule);
    };
  }, [at, signature, layout]);

  useLayoutEffect(() => {
    if (layout !== "report") return;
    const column = root.current?.querySelector<HTMLElement>(".ga-slides-slide[data-on] .ga-slides-column");
    const card = column?.parentElement;
    if (!column || !card) return;
    const update = () => {
      card.toggleAttribute("data-more-below", column.scrollHeight - column.clientHeight - column.scrollTop > 2);
    };
    const observer = new ResizeObserver(update);
    observer.observe(column);
    for (const child of column.children) observer.observe(child);
    column.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      column.removeEventListener("scroll", update);
      card.removeAttribute("data-more-below");
    };
  }, [at, signature, layout]);

  const follow = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ga-slides-mx", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    event.currentTarget.style.setProperty("--ga-slides-my", ((event.clientY - box.top) / box.height - .5).toFixed(3));
  };
  const rest = (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.style.removeProperty("--ga-slides-mx");
    event.currentTarget.style.removeProperty("--ga-slides-my");
  };
  const resizePanel = (column: HTMLDivElement, expand: boolean) => { const slot = column.closest<HTMLElement>(".ga-slides-card-slot"); const card = column.parentElement; if (!slot || !card || slot.hasAttribute("data-expanded") === expand) return; const state = Flip.getState(card); slot.toggleAttribute("data-expanded", expand); Flip.from(state, { duration: .35, ease: "power2.out", scale: false }); };
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest("input, textarea")) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); turn(at + 1); }
    if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); turn(at - 1); }
  };

  return <section ref={root} className={"ga-slides" + (className ? " " + className : "")} data-layout={layout} aria-label={label} aria-roledescription="carousel"
    tabIndex={-1} onKeyDown={keys} onPointerMove={follow} onPointerLeave={rest}>
    {slides.map((slide, n) => {
      const on = n === at;
      return <article key={slide.key} className="ga-slides-slide" data-side={layout === "report" ? "start" : (slide.side ?? (n % 2 ? "end" : "start"))} data-on={on || undefined}
        data-past={n < at || undefined} aria-hidden={!on} aria-roledescription="slide" aria-label={t("deckPage", { n: n + 1, total: count })}>
        {slide.picture ? <div className="ga-slides-wash" aria-hidden="true"><img src={slide.picture} alt="" draggable={false} /></div> : null}
        <div className="ga-slides-world">
          {slide.picture ? <figure className="ga-slides-shot" aria-hidden={slide.pictureOverlay ? undefined : true}><img src={slide.picture} alt="" draggable={false} ref={layout === "report" ? setReportShotRatio : undefined} onLoad={layout === "report" ? event => setReportShotRatio(event.currentTarget) : undefined} />{slide.pictureOverlay ? <div className="ga-slides-shot-overlay">{slide.pictureOverlay}</div> : null}</figure> : null}
          <div className="ga-slides-floor" aria-hidden="true" />
        </div>
        {slide.aside ? <div className="ga-slides-aside">{slide.aside}</div> : null}
        {slide.base ? <footer className="ga-slides-base">{slide.base}</footer> : null}
        {layout !== "report" && slide.note ? <div className="ga-slides-note">{slide.note}</div> : null}
        <div className="ga-slides-card-slot">
          <div className="ga-slides-card">{slide.cardArt ? <div className="ga-slides-card-watermark">{slide.cardArt}</div> : null}<div className="ga-slides-column" tabIndex={on ? 0 : -1} onPointerEnter={(event) => { const el = event.currentTarget; if (layout !== "report" && on && el.scrollHeight > el.clientHeight + 1) resizePanel(el, true); }} onPointerLeave={layout === "report" ? undefined : event => resizePanel(event.currentTarget, false)}>
            {masthead ? <header className="ga-slides-masthead">
              <div className="ga-slides-logo">{masthead.logo}</div>
              {slide.mastheadMeta ?? null}
            </header> : null}
            <div className="ga-slides-headline" data-title-badge={slide.titleBadge ? true : undefined}>
              {slide.titleBadge ?? null}
              <div className="ga-slides-heads">
                {slide.kicker ? <span className="ga-slides-kicker">{slide.kicker}</span> : null}
                <h2 className="ga-slides-title">{slide.title}</h2>
                {slide.lead ? <p className="ga-slides-lead">{slide.lead}</p> : null}
              </div>
            </div>
            {slide.body ? <div className="ga-slides-copy">{slide.body}</div> : null}
            {slide.actions ? <div className="ga-slides-actions">{slide.actions}</div> : null}
            {slide.extra || (!slide.picture && slide.pictureOverlay) ? <div className="ga-slides-extra">{slide.extra}{!slide.picture ? slide.pictureOverlay : null}</div> : null}
          </div></div>
        </div>
      </article>;
    })}
    {heading ? <div className="ga-slides-heading">{heading}</div> : null}
    {tools ? <div className="ga-slides-tools">{tools}</div> : null}
    {layout === "report" && slides[at]?.note ? <div className="ga-slides-note ga-slides-note-fixed">{slides[at].note}</div> : null}
    {count > 1 || controls ? <footer className="ga-slides-footer">
      {count > 1 ? <nav className="ga-slides-nav" aria-label={label}>
      <button type="button" className="ga-slides-page-arrow" disabled={!at} aria-label={t("folioPrev")} title={t("folioPrev")} onClick={() => turn(at - 1)}><PictureTriangle side="left" /></button>
      <span className="ga-slides-count" aria-live="polite" aria-label={t("deckPage", { n: at + 1, total: count })}>{t("deckCount", { n: String(at + 1).padStart(2, "0"), total: String(count).padStart(2, "0") })}</span>
      <button type="button" className="ga-slides-page-arrow" disabled={at + 1 >= count} aria-label={t("folioNext")} title={t("folioNext")} onClick={() => turn(at + 1)}><PictureTriangle side="right" /></button></nav> : null}
      {controls ? <div className="ga-slides-controls">{controls}</div> : null}
    </footer> : null}
  </section>;
}
