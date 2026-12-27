/**
 * Library › Play › By genre: one deck per genre, each game only in the deck of its main genre, or the one the player
 * chose in the game's card (gameCard.ts) (vault/Rediseño de navegación.md §5.9).
 * Like every Play view, it receives only installed games (playableGames.ts). Each deck has a muted colour plate behind it, like the profile art in the first column, with the genre's
 * name as a big cropped word; closed, a deck is four cards fanned out with the first game in front and "+N" when there are
 * more; on hover it opens a little. A click deals the cards out of the pile across the whole row (GSAP, one after another,
 * a little turned, like cards on a table; the plate itself, or its circle, opens and closes it) and the other decks slide to their new place (Flip); closing gathers the cards
 * back into the pile first. Opening another closes this one, in that order: both go through the transition queue, and
 * each step ends only when its own animations have ended (never after an estimated time), so two never overlap.
 * The cards are printed cards (paper border, scratches blended on top, a flash that follows the pointer). "✕ Close" and
 * Esc close the deck; Tab reaches a deck, Enter or Space opens it. Se reparten **todas** las cartas, achicando el
 * paso entre una y otra para que un mazo largo no tarde; las que están fuera de vista no se pintan hasta que se
 * acercan (content-visibility), así un mazo de cientos sigue siendo liviano.
 * Layout only here: sizes are in templates/base.css (`--ga-deck-*`), the look in the flavour.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Flip, gsap, motionOk } from "./motion/gsap";
import { motionLog, queueTransition } from "./motion/transitions";
import { holdInterface } from "./motion/holdInterface";
import { useI18n } from "./i18n";
import { genreLabel, primaryGenre } from "./libraryGenres";
import { getGameCard, useGameCards } from "./gameCard";
import SteamCover from "./SteamCover";
import GameSideMenu from "./GameSideMenu";
import { Gamepad2, Layers } from "lucide-react";
import type { CatalogGame } from "./types";
import "@fontsource/archivo-black/400.css";
import "./library-decks.css";

/** Cards shown in a closed deck's fan. */
const FAN = 4;
/** Cards of an open deck that are animated when it opens or closes; the rest simply appear. */
/**
 * **Se reparten todas** (Seba, 2026-11-28). Antes se repartían las primeras veinticuatro y las demás aparecían
 * fundiéndose, ya puestas en su lugar: en un mazo de veintiséis se veía cómo las dos últimas se salteaban la
 * repartida. Para que un mazo de cien no tarde un minuto, lo que se achica es el paso entre carta y carta: la
 * repartida entera nunca pasa de `DEAL_SPAN`.
 */
const DEAL_SPAN = 1.1;
const DEAL_STEP = .035;
const dealStagger = (count: number) => Math.min(DEAL_STEP, DEAL_SPAN / Math.max(1, count));
/**
 * What a closed deck holds is seen without opening it (Seba, 2026-11-17): when the pointer rests on it, the glass side
 * panel of the grid's right click (GameSideMenu) lists its games; a name opens the game, the last line opens the deck.
 */
const LIST_MAX = 10;
const LIST_AFTER_MS = 450;
const NO_GENRE = "__none";
/** Only so that a broken step cannot block the app's queue for ever; a deck's step ends when its animations end. */
const STUCK_MS = 60000;
/** A deck opening or closing holds the interface at most this long, even if a step gets stuck. */
const DECK_HOLD_MS = 4000;

interface Deck { id: string; label: string; games: CatalogGame[] }

/**
 * The games grouped by genre, each game in ONE deck, its main genre (primaryGenre): the biggest decks first, the games
 * with no genre in one deck at the end. A genre chosen in the game's card wins over the automatic one.
 */
export function genreDecks(games: readonly CatalogGame[], noGenreLabel: string): Deck[] {
  const byGenre = new Map<string, CatalogGame[]>();
  for (const game of games) {
    const id = getGameCard(game).genre ?? primaryGenre(game) ?? NO_GENRE;
    const list = byGenre.get(id);
    if (list) list.push(game); else byGenre.set(id, [game]);
  }
  const decks = [...byGenre].filter(([id]) => id !== NO_GENRE).map(([id, list]) => ({ id, label: genreLabel(id), games: list }))
    .sort((a, b) => b.games.length - a.games.length || a.label.localeCompare(b.label));
  const rest = byGenre.get(NO_GENRE);
  return rest ? [...decks, { id: NO_GENRE, label: noGenreLabel, games: rest }] : decks;
}

/** A deck's own muted hue, the same every time for the same genre. */
const hueOf = (id: string) => [...id].reduce((hue, character) => (hue * 31 + character.charCodeAt(0)) % 360, 7);

/** The card's light: a camera flash on its surface, where the pointer is (CSS reads --ga-glare-x / --ga-glare-y). */
function glareFollows(event: PointerEvent<HTMLElement>) {
  const art = event.currentTarget.querySelector<HTMLElement>(".ga-deck-art");
  if (!art) return;
  const box = art.getBoundingClientRect();
  art.style.setProperty("--ga-glare-x", `${Math.round((event.clientX - box.left) / box.width * 100)}%`);
  art.style.setProperty("--ga-glare-y", `${Math.round((event.clientY - box.top) / box.height * 100)}%`);
}

interface Props {
  games: CatalogGame[];
  /** The index of a game in the library's list: the room opens its detail with it. */
  indexes: Map<number, number>;
  onSelect: (index: number, openDetails?: boolean) => void;
}

/*
 * El círculo con el punto se fue (Seba, 2026-11-28), y con él el pulso que contestaba el clic: lo contesta el
 * reparto de las cartas, que arranca en el acto.
 */

/**
 * What the next layout change must animate: where the other decks and the deck's mat were, where the opening deck's pile
 * was (`deck`), or which deck just closed (`closed`).
 */
interface Job { others: Flip.FlipState | null; plate: Flip.FlipState | null; deck: string | null; closed: string | null; pile: DOMRect | null; mat: DOMRect | null;
  /** Cambio de un mazo a otro: las esperas entre el tablero, la mesa y las cartas son más cortas. */
  quick?: boolean }

/**
 * The beats (Seba, 2026-11-16). Opening: the other decks move aside, then the deck's mat grows, then the cards are dealt.
 * Closing is the same backwards: the cards gather, the mat shrinks, then the others come back. Seconds from the click.
 * The cards are dealt only once the mat has landed (matAfterOthers + mat; Seba, 2026-11-17).
 */
const BEAT = { others: .55, mat: .65, deal: .7, matAfterOthers: .35, dealAfterMat: 1, othersAfterMat: .5 };

/**
 * While the mat travels between its cell and the row, what lies on it (the pile) travels with it (Seba, 2026-11-17):
 * every frame the riders are put where the mat's corner is, so they never jump. `start` is how far the pile was from
 * its new place on the mat when the flight began (the count above it is not the same height open and closed); it
 * fades out during the flight.
 */
function rideMat(deck: HTMLElement, plate: HTMLElement, riders: HTMLElement[], duration: number, start = { x: 0, y: 0 }) {
  const follow = (progress: number) => {
    const mat = plate.getBoundingClientRect(), home = deck.getBoundingClientRect();
    gsap.set(riders, { x: mat.left - home.left + start.x * (1 - progress), y: mat.top - home.top + start.y * (1 - progress) });
  };
  follow(0);
  const flight: gsap.core.Tween = gsap.to({}, { duration, ease: "none", onUpdate: (): void => follow(flight.progress()), onComplete: () => { gsap.set(riders, { clearProps: "transform" }); } });
  return flight;
}

export default function LibraryGenreDecks({ games, indexes, onSelect }: Props) {
  const { t } = useI18n();
  const cards = useGameCards();
  const decks = useMemo(() => genreDecks(games, t("bigPictureNoGenre")), [games, t, cards]);

  const [openId, setOpenId] = useState<string | null>(null);
  const wanted = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const job = useRef<Job | null>(null);
  // The deck whose games are listed in the side panel, and the wait before it opens (LIST_AFTER_MS).
  const [peek, setPeek] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const peekTimer = useRef(0);
  const stopPeek = () => { window.clearTimeout(peekTimer.current); peekTimer.current = 0; };
  useEffect(() => stopPeek, []);
  /**
   * El paso de la cola que está corriendo (Seba, 2026-11-28: «encolar las animaciones a dispararse cuando la anterior
   * termina»). Se resuelve cuando **de verdad** terminó todo lo que ese paso puso en marcha, no a un tiempo calculado.
   */
  const running = useRef<(() => void) | null>(null);
  const settle = () => { const done = running.current; running.current = null; done?.(); };
  // Si la vista se va a mitad de un paso, la cola de la aplicación no queda esperándolo.
  useEffect(() => settle, []);
  /**
   * **Primero se reserva el espacio, después se expande** (Seba, 2026-11-28). La fila de arriba empieza midiendo
   * un mazo cerrado y **crece hasta el alto final** mientras se reparten las cartas, así los mazos de abajo bajan
   * con ella en vez de quedar tapados. Un mazo de veintipico se lleva varias filas de cartas y ese alto no se
   * adivina: se mide el contenido ya dibujado y la fila se anima hasta ahí.
   */
  const holdRow = (height?: number) => {
    const grid = root.current;
    if (!grid) return;
    // En píxeles y no `var(--ga-deck-slot-h)`: GSAP después anima este mismo valor, y partiendo de una expresión
    // sin resolver el primer cuadro salía de cualquier número y la fila pegaba un salto para abajo.
    const closed = grid.querySelector<HTMLElement>(".ga-deck:not(.is-open)");
    const slot = closed ? Math.round(closed.getBoundingClientRect().height) : 0;
    const alto = height ?? slot;
    if (alto > 0) grid.style.setProperty("--ga-deck-hold-h", `${Math.round(alto)}px`);
    grid.dataset.holding = "";
    motionLog("mazos · la fila queda reservada", { alto: Math.round(alto) });
  };
  /** Suelta la fila: vuelve a medirse sola, con el mazo que la ocupa. */
  const releaseRow = () => {
    const grid = root.current;
    if (!grid || !("holding" in grid.dataset)) return;
    gsap.killTweensOf(grid);
    delete grid.dataset.holding;
    grid.style.removeProperty("--ga-deck-hold-h");
    motionLog("mazos · la fila se suelta");
  };
  /** La fila crece hasta donde pide el mazo abierto, al compás del reparto. */
  const growRow = (el: HTMLElement, at: number, duration: number) => {
    const grid = root.current;
    if (!grid) return;
    // `offsetHeight` y nunca `scrollHeight`: al medir, la pila todavía está corrida (transform) hacia donde estaba el
    // mazo cerrado; viniendo de la segunda fila contaba como alto, la fila crecía a dos y al soltarse saltaba.
    const full = el.offsetHeight;
    motionLog("mazos · la fila crece", { hasta: full, desde: at, dura: duration });
    return gsap.to(grid, { "--ga-deck-hold-h": `${full}px`, duration, ease: "expo.out", delay: at });
  };

  const deckEl = (id: string) => root.current?.querySelector<HTMLElement>(`[data-deck="${CSS.escape(id)}"]`) ?? null;
  const cardsOf = (id: string) => [...(deckEl(id)?.querySelectorAll<HTMLElement>(".ga-deck-card") ?? [])];
  const othersOf = (id: string) => [...(root.current?.children ?? [])].filter(child => child !== deckEl(id));

  /** Opening: remember where the others, the mat and the pile are, change the layout, and let the layout effect play the beats. */
  const openStep = (id: string, quick = false) => () => {
    const el = deckEl(id);
    if (!el || !motionOk()) { setOpenId(id); return; }
    const front = el.querySelector(".ga-deck-card[data-fan=\"3\"]") ?? el.querySelector(".ga-deck-card");
    job.current = { others: Flip.getState(othersOf(id)), plate: Flip.getState(el.querySelector(".ga-deck-plate")), deck: id, closed: null, pile: front?.getBoundingClientRect() ?? null, mat: el.getBoundingClientRect(), quick };
    // La fila se reserva **antes** de que el mazo se dibuje abierto: un espacio, y después crece.
    holdRow();
    // El layout effect arma las animaciones y resuelve cuando terminan.
    return new Promise<void>(resolve => { running.current = resolve; setOpenId(id); });
  };

  /** Closing: the cards gather into a pile (the last ones first); then the layout changes, the mat shrinks and the others come back. */
  const closeStep = (id: string, quick = false) => () => {
    const el = deckEl(id);
    const cards = cardsOf(id);
    if (!el || !cards.length || !motionOk()) { setOpenId(null); return; }
    // Anything left on the cards is cleared: the pile is measured from their resting places.
    gsap.killTweensOf(cards);
    gsap.set(cards, { clearProps: "transform,opacity" });
    const dealt = cards;
    const pile = dealt[0].getBoundingClientRect();
    const moves = dealt.map(card => { const box = card.getBoundingClientRect(); return { x: pile.left - box.left, y: pile.top - box.top }; });
    return new Promise<void>(resolve => {
      running.current = resolve;
      gsap.to(dealt, { x: index => moves[index].x, y: index => moves[index].y, rotation: () => gsap.utils.random(-14, 14), scale: .9, duration: .5, ease: "power3.in", stagger: { each: dealStagger(dealt.length), from: "end" },
        onComplete: () => {
          // The gathered pile keeps its place until the closed layout is drawn (the layout effect clears it), so no frame
          // shows the cards spread again. The layout effect plays the rest of the close and resolves when it ends.
          job.current = { others: Flip.getState(othersOf(id)), plate: Flip.getState(el.querySelector(".ga-deck-plate")), deck: null, closed: id, pile: dealt[0].getBoundingClientRect(), mat: el.getBoundingClientRect(), quick };
          setOpenId(null);
        } });
    });
  };

  /**
   * One request at a time, in order: closing the open deck and then opening another never overlap. Nothing of the layout
   * is touched here: a click can arrive in the middle of an animation, and every change belongs to a queued step.
   */
  const request = (target: string | null) => {
    const before = wanted.current;
    if (before === target) return;
    wanted.current = target;
    motionLog("mazos · pedido", { de: before ?? "ninguno", a: target ?? "ninguno" });
    // While a deck opens or closes nothing else can be clicked or scrolled (Seba, 2026-12-15): no half-dealt cards.
    const release = holdInterface(DECK_HOLD_MS);
    const steps: Promise<void>[] = [];
    if (before) steps.push(queueTransition(closeStep(before, Boolean(target)), "deck-close", STUCK_MS));
    if (target) steps.push(queueTransition(openStep(target, Boolean(before)), "deck-open", STUCK_MS));
    void Promise.allSettled(steps).then(release);
  };

  useLayoutEffect(() => {
    const work = job.current;
    job.current = null;
    if (!work) return;
    // El `resolve` de **este** paso: un final atrasado nunca puede dar por terminado al siguiente.
    const done = running.current;
    const closing = !work.deck;
    // The beats, in order. Opening: others (0), mat (after them), cards (after the mat). Closing: mat (0), others (after it).
    // En un cambio los demás no esperan a la mesa.
    const othersAt = closing && !work.quick ? BEAT.othersAfterMat : 0;
    // En un cambio la mesa del que llega tampoco espera al tablero.
    const matAt = closing || work.quick ? 0 : BEAT.matAfterOthers;
    motionLog(closing ? "mazos · cierra" : "mazos · abre", { mazo: work.deck ?? work.closed, otrosEn: othersAt, mesaEn: matAt });
    const target = work.deck ?? work.closed;
    const el = target ? deckEl(target) : null;
    const plate = el?.querySelector<HTMLElement>(".ga-deck-plate");
    const stack = el?.querySelector<HTMLElement>(".ga-deck-stack");
    const head = el?.querySelector<HTMLElement>(".ga-deck-head") ?? null;
    if (!el || !plate || !stack) { releaseRow(); done?.(); return; }
    /*
     * Todo lo que mueve este paso va adentro de una sola línea de tiempo (cada pieza conserva su propia demora): el
     * paso termina cuando termina la última, sea cual sea.
     */
    const all = gsap.timeline({ onComplete: () => {
      if (!closing) releaseRow();
      // Quedan las transiciones de CSS (el abanico que se vuelve a abrir al cerrar): también se esperan.
      const fans = closing ? cardsOf(target as string).flatMap(card => card.getAnimations?.() ?? []) : [];
      void Promise.allSettled(fans.map(animation => animation.finished)).then(() => done?.());
    } });
    if (work.others) {
      motionLog("mazos · el tablero se acomoda", { desde: othersAt, dura: BEAT.others });
      all.add(Flip.from(work.others, { duration: BEAT.others, ease: "power3.inOut", delay: othersAt, clearProps: "transform" }), 0);
    }
    const box = el.getBoundingClientRect();
    // Where the pile lay on the mat before the change, from the mat's corner.
    const onMat = work.pile && work.mat ? { x: work.pile.left - work.mat.left, y: work.pile.top - work.mat.top } : { x: 0, y: 0 };

    if (closing) {
      // The cards were gathered into a pile; on the small mat they stay piled (data-travel cancels the fan) and ride it
      // back to the cell; only there do they fan out again (the CSS transition) and the count comes back.
      const cards = cardsOf(target as string);
      gsap.set(cards, { clearProps: "transform,opacity" });
      el.dataset.travel = "";
      const now = stack.getBoundingClientRect();
      const start = { x: onMat.x - (now.left - box.left), y: onMat.y - (now.top - box.top) };
      if (work.plate) all.add(Flip.from(work.plate, { duration: BEAT.mat, ease: "expo.inOut", delay: matAt }), 0);
      if (head) gsap.set(head, { opacity: 0 });
      all.add(gsap.timeline()
        .add(rideMat(el, plate, [stack], matAt + BEAT.mat, start), 0)
        .call(() => { delete el.dataset.travel; }, [], matAt + BEAT.mat)
        .to(head, { opacity: 1, duration: .3, clearProps: "opacity" }, matAt + BEAT.mat), 0);
      return;
    }

    // Opening, one timeline: the pile rides the mat from the cell to the row; once the mat has landed the cards are dealt
    // from it, each a little turned, settling flat with a small overshoot; then the names, the rest and the count appear.
    const dealt = cardsOf(work.deck as string);
    const titles = [...el.querySelectorAll<HTMLElement>(".ga-deck-title")];
    const moves = dealt.map(card => { const at = card.getBoundingClientRect(); return { x: onMat.x - (at.left - box.left), y: onMat.y - (at.top - box.top) }; });
    if (work.plate) all.add(Flip.from(work.plate, { duration: BEAT.mat, ease: "expo.inOut", delay: matAt }), 0);
    // Salen de la pila de canto y giradas, como cuando se reparte de verdad; no derechas, como paneles.
    gsap.set(dealt, { x: index => moves[index].x, y: index => moves[index].y, rotation: () => gsap.utils.random(-22, 22), scale: .82,
      zIndex: index => dealt.length - index });
    gsap.set(titles, { opacity: 0 });
    if (head) gsap.set(head, { opacity: 0, y: -10 });
    // Se reparte apenas la mesa llegó; abriendo desde cero hay una pausa más larga, porque antes se acomodó el tablero.
    const landed = work.quick ? BEAT.mat : BEAT.dealAfterMat;
    // El vuelo de cada carta en tres tiempos, que es lo que lo hace carta y no panel: viaja rápido y frena
    // (`power4.out`), endereza el giro de más (`back.out`) y recién al final planta el tamaño con un golpecito.
    const step = dealStagger(dealt.length);
    const span = BEAT.deal + step * dealt.length;
    all.add(gsap.timeline()
      .add(rideMat(el, plate, [stack], landed), 0)
      .to(dealt, { x: 0, y: 0, duration: BEAT.deal, ease: "power4.out", stagger: { each: step } }, landed)
      .to(dealt, { rotation: 0, duration: BEAT.deal * .9, ease: "back.out(2.2)", stagger: { each: step } }, landed)
      .to(dealt, { scale: 1, duration: BEAT.deal * .7, ease: "back.out(3)", stagger: { each: step } }, landed + BEAT.deal * .18)
      .to(titles, { opacity: 1, duration: .3, stagger: { each: step }, clearProps: "opacity" }, landed + BEAT.deal * .6)
      .to(head, { opacity: 1, y: 0, duration: .4, clearProps: "transform,opacity" }, landed)
      .call(() => el.scrollIntoView({ behavior: "smooth", block: "nearest" }), [], landed)
      // Los tres tiempos pisan la misma propiedad, así que se limpia una sola vez, cuando terminaron todos: con
      // un `clearProps` en cada uno, el que terminaba antes dejaba su valor escrito y las cartas quedaban con
      // transformaciones puestas.
      .set(dealt, { clearProps: "transform,zIndex" }, landed + span), 0);
    const growing = growRow(el, landed, span);
    if (growing) all.add(growing, 0);
  }, [openId]);

  // Only the cards near the screen carry their scratches and light (a deck of hundreds would blend hundreds of layers).
  useEffect(() => {
    if (!openId) return;
    const watcher = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle("is-near", entry.isIntersecting)), { rootMargin: "300px" });
    cardsOf(openId).forEach(card => watcher.observe(card));
    return () => watcher.disconnect();
  }, [openId]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      // Sobre lo último pedido, no sobre lo que se ve: Esc también cierra un mazo que todavía se está abriendo.
      const id = wanted.current;
      if (event.key !== "Escape" || !id) return;
      event.stopPropagation();
      request(null);
      root.current?.querySelector<HTMLElement>(`[data-deck="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  });

  if (!decks.length) return null;
  return <div ref={root} className="ga-decks">
      {decks.map(deck => {
        const open = deck.id === openId;
        // El hueco del mazo abierto: se queda en su lugar mientras él está arriba, para que nadie más se corra.
        const slot = open ? <span key={`${deck.id}-slot`} className="ga-deck-slot" aria-hidden="true" /> : null;
        // A deck of one card does not open (Seba, 2026-11-16): its mat stays as it is and the card opens its game, like
        // any card of the library.
        const single = deck.games.length === 1;
        const openGame = () => { const at = indexes.get(deck.games[0].id); if (at != null) onSelect(at); };
        return [slot, <div key={deck.id} data-deck={deck.id} className={open ? "ga-deck is-open" : single ? "ga-deck is-single" : "ga-deck"} style={{ "--ga-deck-hue": hueOf(deck.id), "--ga-deck-chars": Math.max(4, deck.label.length) } as CSSProperties}
          role="button" tabIndex={open ? -1 : 0} aria-expanded={single ? undefined : open}
          aria-label={single ? t("deckSingleAria", { name: deck.label, game: deck.games[0].name }) : t("deckAria", { name: deck.label, n: deck.games.length })}
          onPointerEnter={event => { if (open || single || openId) return; const anchor = event.currentTarget; stopPeek(); peekTimer.current = window.setTimeout(() => setPeek({ id: deck.id, anchor }), LIST_AFTER_MS); }}
          onPointerLeave={stopPeek}
          onClick={event => { stopPeek(); setPeek(null); if (single) { openGame(); return; } request(wanted.current === deck.id ? null : deck.id); }}
          onKeyDown={event => { if (!open && event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); if (single) openGame(); else request(deck.id); } }}>
          <span className="ga-deck-plate" aria-hidden="true"><span className="ga-deck-word">{deck.label}</span></span>
          {/* Cuántos juegos, y nada más: la cruz se fue (Seba, 2026-11-28). El mazo abierto se cierra tocándolo
              de nuevo o con Esc, que es lo que ya hacía. */}
          <div className="ga-deck-head">
            <small className="ga-deck-count">{single ? t("deckOneGame") : t("deckGames", { n: deck.games.length })}</small>
          </div>
          <div className="ga-deck-stack">
            {(open ? deck.games : deck.games.slice(0, FAN)).map((game, index) => <button type="button" key={game.id}
              className="ga-deck-card" data-fan={open ? undefined : FAN - 1 - index} data-library-game-id={game.id}
              tabIndex={open ? 0 : -1} aria-label={game.name} onPointerMove={glareFollows}
              onClick={event => { event.stopPropagation(); const at = indexes.get(game.id); if (at != null) onSelect(at); }}>
              <span className="ga-deck-art"><span className="ga-deck-face"><SteamCover game={game} retain /></span></span>
              {open ? <span className="ga-deck-title">{game.name}</span> : null}
            </button>)}
            <i className="ga-deck-glow" aria-hidden="true" />
          </div>
        </div>];
      })}
      {(() => {
        const deck = peek && !openId ? decks.find(entry => entry.id === peek.id) : undefined;
        if (!peek || !deck) return null;
        const items = deck.games.slice(0, LIST_MAX).map(game => ({ key: String(game.id), label: game.name, icon: <Gamepad2 size={16} />,
          run: () => { const at = indexes.get(game.id); if (at != null) onSelect(at); } }));
        items.push({ key: "deck", label: t("deckListAll", { n: deck.games.length }), icon: <Layers size={16} />, run: () => request(deck.id) });
        return <GameSideMenu key={deck.id} anchor={peek.anchor} label={t("deckListAria", { name: deck.label })} items={items} takeFocus={false} onClose={() => setPeek(current => current?.id === deck.id ? null : current)} />;
      })()}
  </div>;
}
