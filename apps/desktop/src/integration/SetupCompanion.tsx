/**
 * The companion that follows the player until the library is set up (docs/GUI_DESIGN.md §4.63, Seba 2026-12-07): the same
 * character that shows what the player's AI does. Awake, it prefers the middle of the screen and comes as close as it takes
 * for its arrow to reach what it points at, and says it in a speech balloon on the other side: what is pending and an offer
 * to take the player there (always a Yes / No), or in the setup what each step asks. Its drawing makes the matching gesture.
 * Left unused it shrinks, falls asleep in the bottom right corner and, a little later, goes away; a new place or step brings
 * it back. The player can drag it out of the way, and its close mark is always on it. On the right half of the screen its
 * drawing is mirrored, to look left. It steps aside while the AI is working and under the opening, any dialog or editor.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useRestricted } from "../accessRole";
import { setAppScreen, useAppScreen } from "../appScreen";
import { useBigPicture } from "../bigPicture";
import { useStartupSettled } from "../centralDialog/startupSettled";
import GaPointer, { gaPointerReach } from "../components/ga/Pointer";
import GaYesNo from "../components/ga/YesNo";
import GaBalloon from "../components/ga/Balloon";
import GaBotClose from "../components/ga/BotClose";
import { useI18n, type TranslationKey } from "../i18n";
import { useMcpWork } from "../mcp/activity";
import { buddyArt, useBuddy } from "../mcp/buddy";
import "../mcp/mcp-working.css";
import { showGameAccessCard, useGameAccessCard } from "../navigation/gameAccessCard";
import { useNavigationSelection } from "../navigation/navigationSelection";
import { markSetup, setupPending, useSetupMarks, useSetupStep, type SetupStep } from "./integrationState";
import "./integration.css";

const SAYS: Record<SetupStep, TranslationKey> = { steam: "setupSaySteam", games: "setupSayGames", move: "setupSayMove", done: "setupSayDone" };

/** Where Integration is, from the Game Access page or from another screen. */
const STRIP = '.ga-slant-item[data-section="setup"] .ga-slant-icon';
const PLACE = '.ga-rail-group[data-place="gameAccess"] > button';
const FOLLOW_MS = 300;
/** Awake without being used, then asleep in its corner, before it goes away. Only time on screen counts. */
const AWAKE_MS = 20_000, SLEEP_MS = 15_000, TICK_MS = 1000;
type Stage = "awake" | "asleep" | "gone";

/** Where to stand: the point for the head's centre, and the centre of what it points at. */
type Stand = { x: number; y: number; tx: number; ty: number } | null;
/** What stays free around it, for the window frame, and between the orb and its balloon. */
const EDGE = 24, BALLOON_GAP = 44;
/** What a balloon needs from the head's centre: beside it, over or under it, and to each side when it is over or under. */
const BESIDE = 400, OVER = 320, HALF = 150;
type Side = "left" | "right" | "above" | "below";
const TAILS = { left: "right", right: "left", above: "down-mid", below: "up" } as const;

/** The balloon goes on a side the arrow does not take: the one opposite to what it points at, and if it does not fit there
 * (dragged to an edge), the one opposite on the other axis. */
function balloonSide(x: number, y: number, tx: number, ty: number): Side {
  const across: Side = tx < x ? "right" : "left", along: Side = ty > y ? "above" : "below";
  const width = window.innerWidth, wide = x >= HALF && width - x >= HALF;
  const room: Record<Side, boolean> = { left: x >= BESIDE, right: width - x >= BESIDE, above: wide && y >= OVER, below: wide && window.innerHeight - y >= OVER };
  const order = Math.abs(tx - x) >= Math.abs(ty - y) ? [across, along] : [along, across];
  return order.find((side) => room[side]) ?? order[0];
}
const within = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
/** A press that moves less than this is a tap, not a drag. */
const DRAG_FROM = 6;

/** The middle of the screen if the arrow reaches from there; if not, as close to the middle as lets it reach. */
function standFor(box: DOMRect, face: HTMLElement): Stand {
  const head = face.offsetWidth;
  const radius = head * (.5 + (parseFloat(getComputedStyle(face).getPropertyValue("--ga-orb-room")) || 0));
  const reach = gaPointerReach(head, radius);
  const width = window.innerWidth, height = window.innerHeight;
  const tx = box.left + box.width / 2, ty = box.top + box.height / 2;
  const far = Math.hypot(tx - width / 2, ty - height / 2);
  // The way from the middle to the thing; when it sits right there, it is taken as above.
  const ux = far < 1 ? 0 : (tx - width / 2) / far, uy = far < 1 ? -1 : (ty - height / 2) / far;
  const inside = Math.min(Math.abs(box.width / 2 / ux), Math.abs(box.height / 2 / uy));
  let x = width / 2, y = height / 2;
  if (far - inside > reach.most || far - inside < reach.least) {
    x = tx - ux * (inside + reach.most);
    y = ty - uy * (inside + reach.most);
  }
  // Room for the balloon on the side away from the thing.
  const beside = radius + BALLOON_GAP + (face.parentElement?.querySelector<HTMLElement>(".ga-balloon")?.offsetWidth ?? 0);
  const low = radius + EDGE, high = height - radius - EDGE;
  x = tx < x ? within(x, low, width - beside) : within(x, beside, width - low);
  y = within(y, low, high);
  // Pushed back over the thing by the window's edges: below it, or above when there is no room below.
  if (Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom)) < radius) {
    y = box.bottom + reach.most <= high ? box.bottom + reach.most : within(box.top - reach.most, low, high);
  }
  return { x: Math.round(x), y: Math.round(y), tx: Math.round(tx), ty: Math.round(ty) };
}

/** Follows the thing to point at while it arrives or moves; null while it is not there. */
function useStand(selector: string, on: boolean): Stand {
  const [stand, setStand] = useState<Stand>(null);
  useEffect(() => {
    if (!on) return;
    const look = () => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      const face = document.querySelector<HTMLElement>(".ga-companion-face");
      const next = box?.width && face?.offsetWidth ? standFor(box, face) : null;
      setStand((was) => (was?.x === next?.x && was?.y === next?.y && was?.tx === next?.tx && was?.ty === next?.ty ? was : next));
    };
    look();
    const follow = window.setInterval(look, FOLLOW_MS);
    window.addEventListener("resize", look);
    return () => { window.clearInterval(follow); window.removeEventListener("resize", look); };
  }, [selector, on]);
  return stand;
}

export default function SetupCompanion() {
  const { t } = useI18n();
  const screen = useAppScreen();
  const selection = useNavigationSelection();
  const card = useGameAccessCard();
  const marks = useSetupMarks();
  const step = useSetupStep();
  const buddy = useBuddy();
  const aiWorking = useMcpWork();
  const opened = useStartupSettled();
  const restricted = useRestricted();
  const bigPicture = useBigPicture();
  const root = useRef<HTMLElement>(null);
  /** "No" or the close mark close it until the app is opened again; "stop reminding me" is for good. */
  const [closed, setClosed] = useState(false);
  /** Where the player dragged it, for the place and step where they did; elsewhere it finds its own spot again. */
  const [moved, setMoved] = useState<{ here: string; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  /** The press on the head: where it started, from where the head was, and whether it became a drag. */
  const press = useRef<{ px: number; py: number; x: number; y: number; far: boolean } | null>(null);

  /** The Game Access page is on screen (not the Explore sections that share the home screen). */
  const hub = screen === "home" && selection.homeMode !== "explore";
  const inSetup = hub && card === "setup";
  const pending = setupPending(marks);
  const where = hub ? (card === null ? "cover" : "section") : "away";
  /** Awake, asleep or gone, for this place and step: another one wakes it. */
  const here = inSetup ? `setup/${step}` : where;
  const [nap, setNap] = useState<{ here: string; stage: Stage }>({ here, stage: "awake" });
  if (nap.here !== here) setNap({ here, stage: "awake" });
  // With no drawing there is no head to sleep or to tap, so the balloon stays.
  const stage: Stage = buddy === "off" || nap.here !== here ? "awake" : nap.stage;
  const awake = stage === "awake";
  const shown = !(closed || aiWorking || !opened || restricted || bigPicture || !(inSetup || pending) || stage === "gone");
  // What the orb points at: the action of the step, or the way to Integration.
  const aim = inSetup ? `[data-guide="${step}"]` : hub ? STRIP : PLACE;
  const stand = useStand(aim, shown && awake);

  useEffect(() => {
    if (!shown || buddy === "off") return;
    let unused = 0;
    const tick = window.setInterval(() => {
      const node = root.current;
      // Hidden under a dialog or the opening: that time does not count. Under the mouse or the keyboard it is being used.
      if (!node?.getClientRects().length) return;
      unused = node.matches(":hover") || node.querySelector(":focus-visible") ? 0 : unused + TICK_MS;
      if (press.current) unused = 0;
      if (unused < (awake ? AWAKE_MS : SLEEP_MS)) return;
      // Falling asleep it goes to its corner, wherever it had been dragged.
      if (awake) setMoved(null);
      setNap({ here, stage: awake ? "asleep" : "gone" });
    }, TICK_MS);
    return () => window.clearInterval(tick);
  }, [shown, awake, here, buddy]);
  if (!shown) return null;

  const say: TranslationKey = inSetup ? SAYS[step] : where === "cover" ? "setupNoticeCover" : "setupNotice";
  const go = () => { showGameAccessCard("setup"); setAppScreen("home"); };
  const held = moved?.here === here ? moved : null;
  const spot = held ?? (awake ? stand : null);
  const place = spot ? "center" : "corner";
  const aimed = spot && stand ? stand : null;
  const targetLeft = spot && aimed ? aimed.tx < spot.x : false;
  const balloon: Side = spot && aimed ? balloonSide(spot.x, spot.y, aimed.tx, aimed.ty) : "left";
  // On the right half it looks left (the corner is there); in the very middle, towards what it points at.
  const middle = spot ? Math.abs(spot.x - window.innerWidth / 2) < 2 : false;
  const facing = !spot || (middle ? targetLeft : spot.x > window.innerWidth / 2) ? "left" : "right";
  // The close mark takes the upper corner away from the arrow.
  const mark = aimed && spot && !targetLeft ? "left" : "right";

  const grab = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    press.current = { px: event.clientX, py: event.clientY, x: box.left + box.width / 2, y: box.top + box.height / 2, far: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const drag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const from = press.current;
    if (!from) return;
    const dx = event.clientX - from.px, dy = event.clientY - from.py;
    if (!from.far && Math.hypot(dx, dy) < DRAG_FROM) return;
    from.far = true;
    setDragging(true);
    const half = event.currentTarget.offsetWidth / 2;
    setMoved({ here, x: within(from.x + dx, half, window.innerWidth - half), y: within(from.y + dy, half, window.innerHeight - half) });
  };
  const release = () => {
    setDragging(false);
    // The click that follows a drag still has to know it was one.
    if (press.current && !press.current.far) press.current = null;
  };
  const tap = () => {
    const dragged = press.current?.far;
    press.current = null;
    if (dragged) return;
    setMoved(null);
    setNap({ here, stage: awake ? "asleep" : "awake" });
  };
  // Its gesture says what is going on: asking (?), attentive while it explains, done, or asleep.
  const done = step === "done" || (step === "steam" && Boolean(marks.steam)) || (step === "games" && Boolean(marks.games));
  const pose = !awake ? "idle" : !inSetup ? "waiting" : done ? "success" : "active";
  return <aside ref={root} className="ga-ai-buddy ga-companion" data-phase="idle" data-place={place} data-asleep={awake ? undefined : true} data-balloon={balloon}
    data-facing={facing} data-mark={mark} data-dragging={dragging || undefined} style={spot ? { left: spot.x, top: spot.y } : undefined} aria-label={t("setupCompanionName")}>
    {awake ? <GaBalloon kind="speech" tail={TAILS[balloon]}
      answers={inSetup ? null : <GaYesNo question={t("setupAskGo")} onYes={go} onNo={() => setClosed(true)} />}>
      {inSetup ? <b className="ga-balloon-title">{t("setupCompanionName")}</b> : null}
      <span className="ga-balloon-text" role="status" aria-live="polite">{t(say)}</span>
      {inSetup ? null : <b className="ga-balloon-ask">{t("setupAskGo")}</b>}
      {pending ? <button type="button" className="ga-balloon-quiet" onClick={() => markSetup("dismissed")}>{t("setupNoReminder")}</button> : null}
    </GaBalloon> : null}
    {buddy === "off" ? null : <button type="button" className="ga-companion-face" aria-label={t("setupCompanionName")} aria-expanded={awake}
      onPointerDown={grab} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onClick={tap}>
      {awake ? <GaPointer target={aim} /> : null}
      <img className="ga-ai-buddy-art" data-buddy={buddy} src={buddyArt(buddy, pose)} alt="" draggable={false} />
    </button>}
    <GaBotClose label={t("setupCompanionClose")} onClick={() => setClosed(true)} />
  </aside>;
}
