import { useLayoutEffect, useRef } from "react";
import { useI18n } from "../i18n";
import { NAVIGATION, type NavigationModeId } from "./navigationTree";

/** The real section and its existing tabs, above the original screen content. */
/** `onLocked` stays in the shape for the shell, though the title itself no longer opens the plans (§4.53). */
export default function SceneContentTitle({ mode, section }: { mode: NavigationModeId; section: string; onLocked: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const current = NAVIGATION.find(item => item.id === mode)!;
  const chosen = current.sections.find(item => item.id === section) ?? current.sections[0];
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => document.documentElement.style.setProperty("--ga-scene-content-top", `${Math.ceil(el.getBoundingClientRect().bottom)}px`);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    update();
    return () => { observer.disconnect(); document.documentElement.style.removeProperty("--ga-scene-content-top"); };
  }, [mode, section]);
  return <div className="ga-scene-content-title" ref={ref}>
    <div className="ga-scene-content-heading"><span>{t(current.label)}</span><h1 className="ga-scene-title">{t(chosen.label)}</h1></div>
    {/* The third level is not here: it hangs off the item of the navigation menu (§4.53, SubmodeLens.tsx). */}
  </div>;
}
