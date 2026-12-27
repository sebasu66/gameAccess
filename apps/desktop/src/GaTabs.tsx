import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import PlusLock, { openPlusScreen } from "./components/ga/PlusLock";
import { PanelMoulding, TabShape } from "./components/ga/FrameShape";
import "./components/ga/tab-frame.css";

export interface GaTab { id: string; label: string; content: ReactNode;
  /** Part of PLUS and not included: the tab shows a padlock, does not open, and a click on it takes the player to the
   *  subscription screen, as the navigation's submodes do (docs/GUI_DESIGN.md §4.48). */ locked?: boolean;
  /** What that padlock's tooltip says. */ lockReason?: string }

/**
 * Template for any screen that would otherwise grow without limit: one sub-section visible at a
 * time. Look and colours live in tabs.css (`.ga-tabs`); every selector gets its own muted colour.
 */
/** `frame`: slanted selectors over one panel drawn as a blueprint (components/ga/tab-frame.css). */
export default function GaTabs({ tabs, initial, label, frame, animateFrame = true, selectedId, onSelect }: { tabs: GaTab[]; initial?: string; label: string; frame?: boolean; animateFrame?: boolean;
  /** Controlled use: the parent owns which tab is open (to open one from outside, like the downloads button). */ selectedId?: string; onSelect?: (id: string) => void }) {
  const base = useId();
  const open = tabs.filter(tab => !tab.locked);
  const [own, setOwn] = useState(initial && open.some(tab => tab.id === initial) ? initial : open[0]?.id);
  const selected = selectedId ?? own;
  const setSelected = (id: string) => { setOwn(id); onSelect?.(id); };
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = open.find(tab => tab.id === selected) ?? open[0];
  const move = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const target = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
    if (target < 0 || tabs[target].locked) return;
    event.preventDefault();
    setSelected(tabs[target].id);
    buttons.current[tabs[target].id]?.focus();
  };
  if (!current) return null;
  const panel = <div className="ga-tabs-panel" role="tabpanel" id={`${base}-panel-${current.id}`} aria-labelledby={`${base}-tab-${current.id}`}>{current.content}</div>;
  return <div className={frame ? "ga-tabs is-frame" : "ga-tabs"}>
    <div className="ga-tabs-list" role="tablist" aria-label={label}>
      {tabs.map((tab, index) => <button key={tab.id} ref={node => { buttons.current[tab.id] = node; }} type="button" role="tab"
        id={`${base}-tab-${tab.id}`} aria-controls={tab.locked ? undefined : `${base}-panel-${tab.id}`} aria-selected={!tab.locked && tab.id === current.id}
        tabIndex={tab.id === current.id ? 0 : -1} className="ga-tab" data-locked={tab.locked || undefined} data-tab-index={index % 6}
        onClick={() => tab.locked ? openPlusScreen() : setSelected(tab.id)} onKeyDown={event => move(event, index)}>{frame ? <TabShape animate={animateFrame} delay={.45 + index * .12} /> : null}{tab.label}{tab.locked ? <PlusLock reason={tab.lockReason} /> : null}</button>)}
    </div>
    {frame ? <div className="ga-tabs-body">{panel}<PanelMoulding animate={animateFrame} delay={.7} /></div> : panel}
  </div>;
}
