/**
 * Right-click on Escena (Seba 2026-11-16): on the menu, the colours (a whole palette, or one mode's gradient, chosen or
 * the player's own); on the figure, its image, scale and position. It closes with Escape, a click outside or its close
 * button. Everything else of the look is in Settings › Appearance.
 *
 * **Al costado de lo que se está editando, nunca encima** (Seba, 2026-11-19): el panel no se puede mover, así que si
 * aparece donde cayó el clic tapa justo la parte que uno vino a mirar. La petición trae la caja de esa parte y el
 * panel se pone al lado: a la derecha si entra, si no a la izquierda, y si tampoco, debajo.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GaButton, GaClose } from "../components/ga/Buttons";
import { useI18n } from "../i18n";
import { selectNavigationSection } from "./navigationSelection";
import { FigureControl, GradientControl, ModeChoice, PaletteControl } from "./SceneLookControls";
import type { SceneMode } from "./sceneLook";
import { resetScene } from "./sceneLookActions";

/** La caja de lo que se está editando, en coordenadas de la ventana. */
export type SceneMenuArea = { left: number; top: number; right: number; bottom: number };
export type SceneMenuRequest = { kind: "colors" | "figure"; around: SceneMenuArea; mode: SceneMode };

/** Dónde va el panel para quedar al lado de `around` sin salirse de la ventana ni taparla. */
export function placeBeside(around: SceneMenuArea, panel: { width: number; height: number },
  window: { width: number; height: number }, gap: number): { left: number; top: number } {
  const fits = (left: number) => left >= gap && left + panel.width <= window.width - gap;
  const right = around.right + gap, left = around.left - panel.width - gap;
  const x = fits(right) ? right : fits(left) ? left : Math.max(gap, Math.min(right, window.width - panel.width - gap));
  // Arranca a la altura de lo que se edita y sube lo justo para entrar entera.
  const y = Math.max(gap, Math.min(around.top, window.height - panel.height - gap));
  return { left: x, top: y };
}

export default function SceneLookMenu({ request, onClose }: { request: SceneMenuRequest; onClose: () => void }) {
  const { t } = useI18n();
  const panel = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState(request.mode);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => setMode(request.mode), [request]);
  // Se mide el panel ya dibujado y se lo pone al lado de lo que se edita; hasta entonces no se ve (place === null).
  useLayoutEffect(() => {
    const box = panel.current?.getBoundingClientRect();
    if (!box) return;
    setPlace(placeBeside(request.around, box, { width: window.innerWidth, height: window.innerHeight }, 12));
  }, [request, mode]);
  useEffect(() => {
    panel.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } };
    const outside = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node)) onClose(); };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", outside, true);
    return () => { window.removeEventListener("keydown", key, true); window.removeEventListener("pointerdown", outside, true); };
  }, [onClose]);
  const title = request.kind === "colors" ? t("lookMenuColors") : t("lookMenuFigure");
  return createPortal(<div ref={panel} className="ga-scene-look-menu" role="dialog" aria-label={title} tabIndex={-1} style={{ left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : "hidden" }}
    onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}>
    <header className="ga-scene-look-menu-head"><span className="ga-label">{title}</span><GaClose small label={t("close")} onClick={onClose} /></header>
    {request.kind === "colors" && <PaletteControl />}
    <ModeChoice value={mode} onChange={setMode} />
    {request.kind === "colors" ? <GradientControl mode={mode} /> : <FigureControl mode={mode} />}
    {request.kind === "colors" && <p className="ga-hint">{t("lookInkAuto")}</p>}
    <div className="ga-scene-look-actions">
      <GaButton onClick={() => { selectNavigationSection("settings", "appearance"); onClose(); }}>{t("lookMenuMore")}</GaButton>
      <GaButton onClick={resetScene}>{t("lookResetEscena")}</GaButton>
    </div>
  </div>, document.body);
}
