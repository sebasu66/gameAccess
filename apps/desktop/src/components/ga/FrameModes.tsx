import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { requestBigPicture, useBigPicture } from "../../bigPicture";
import { useI18n } from "../../i18n";
import type { TranslationKey } from "../../i18n";
import { NAVIGATION, SECONDARY, type NavigationModeId, type NavigationPlaceId } from "../../navigation/navigationTree";
import { HOME_PLACE } from "../../navigation/navigationTree";
import { useScreenMenu } from "../../navigation/screenMenu";
import "./frame-tools.css";

/**
 * La botonera principal del marco (vault/Navegación por tiras.md §3d): abajo, al medio, un bloque de cuatro teclas
 * pegadas —las de los extremos redondean su lado de afuera, las del medio son cuadradas— como la botonera de un
 * aparato de los noventa (Seba, 2026-11-22).
 *
 * **Las cuatro funciones son fijas**: inicio, jugar, menú y Big Picture. Esa es la regla, y es la razón de ser de una
 * tecla física al borde de la pantalla: si cambiara de función según dónde estás, se pierde la memoria muscular y
 * entonces es peor que un botón en pantalla, porque además está lejos del contenido.
 *
 * Lo único contextual es **qué hay adentro del menú**: las secciones de la pantalla en la que estás. Y cuando esa
 * lista cambia, el ícono se vuelve a dibujar rayita por rayita para avisarlo; donde no hay menú, se apaga y queda un
 * punto. La botonera no es la única forma de navegar: las tiras y la columna siguen funcionando igual.
 */

/** La animación con la que el ícono del menú avisa que sus ítems cambiaron. */
const MENU_REDRAW_MS = 420;

/** El elemento de los LEDs es un custom element, no un componente de React (declarado en FrameTools.tsx). */
type LedElement = HTMLElement & { pulse?: () => void };

const PLACES = [...NAVIGATION, ...SECONDARY] as readonly { id: NavigationPlaceId; sections: readonly { id: string; label: TranslationKey }[] }[];

export interface FrameModesProps {
  /** El lugar del árbol en el que estás, o `null` mientras las cuatro tiras son toda la pantalla. */
  mode: NavigationPlaceId | null;
  /** La sección elegida ahí: la que el menú marca. */
  section: string;
  /** Si una sección ya tiene a dónde ir (las que faltan se dibujan apagadas). */
  canOpen: (section: string) => boolean;
  onMode: (mode: NavigationModeId) => void;
  onSection: (section: string) => void;
}

export default function FrameModes({ mode, section, canOpen, onMode, onSection }: FrameModesProps) {
  const { t } = useI18n();
  const strip = useRef<HTMLDivElement>(null);
  const menuLed = useRef<LedElement>(null);
  const [open, setOpen] = useState(false);
  const big = useBigPicture();
  // Los ítems del menú: los de la pantalla cuando publica los suyos (screenMenu.ts), y si no, las secciones del
  // lugar del árbol en el que estás.
  const screen = useScreenMenu();
  const sections = mode === null ? [] : PLACES.find(place => place.id === mode)?.sections ?? [];
  const listed = screen ? screen.items : sections.map(item => ({ id: item.id, text: t(item.label), current: item.id === section }));
  // **Siempre hay un ítem marcado, por definición** (Seba, 2026-11-27): un menú de navegación dice dónde estás, y
  // «en ningún lado» no es una respuesta. Si la pantalla no marcó ninguno, queda el primero.
  const items = listed.length && !listed.some(item => item.current)
    ? listed.map((item, index) => (index === 0 ? { ...item, current: true } : item))
    : listed;
  const hasMenu = items.length > 0;
  // Lo que identifica a «este menú»: si cambia, el ícono se redibuja.
  const menuKey = items.map(item => item.id + item.text).join();

  // El elemento de los LEDs solo acepta un color en un atributo, así que los tokens del marco se pasan a mano.
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const read = (name: string) => style.getPropertyValue(name).trim();
    const common = read("--ga-tools-led"), play = read("--ga-modes-play-led");
    strip.current?.querySelectorAll<HTMLElement>("icono-led").forEach((led, index) => {
      const colour = index === 1 ? play : common;
      if (/^#[0-9a-f]{6}$/i.test(colour)) led.setAttribute("color", colour);
    });
  }, []);

  /**
   * «Acá hay un menú nuevo»: al cambiar los ítems, las rayitas se borran y se vuelven a dibujar de a una. Cambiar
   * `reveal-ms` ya dispara el redibujo en el elemento. Al final se deja en 0 a propósito: si la ventana pasa a
   * segundo plano, el navegador deja de entregar cuadros y la animación se quedaría a mitad de camino.
   */
  useEffect(() => {
    const led = menuLed.current;
    if (!led) return;
    led.setAttribute("reveal-mode", "slide");
    led.setAttribute("reveal-ms", String(MENU_REDRAW_MS));
    const done = window.setTimeout(() => led.setAttribute("reveal-ms", "0"), MENU_REDRAW_MS + 150);
    return () => window.clearTimeout(done);
  }, [menuKey]);

  // El menú se cierra al cambiar de pantalla, con Escape y al tocar fuera.
  useEffect(() => setOpen(false), [menuKey, section]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const away = (event: MouseEvent) => { if (!(event.target instanceof Node) || !strip.current?.contains(event.target)) setOpen(false); };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", away); };
  }, [open]);

  const pulse = (index: number) => strip.current?.querySelectorAll<LedElement>("icono-led")[index]?.pulse?.();
  const press = (index: number, run: () => void) => { pulse(index); run(); };

  const panel = <div className="ga-modes-dock" ref={strip}>
    {open && hasMenu ? <ul className="ga-modes-menu" aria-label={t("navKeyMenu")}>
      {items.map(item => <li key={item.id}>
        <button type="button" className="ga-modes-menu-item" aria-current={item.current ? "page" : undefined}
          disabled={!screen && !canOpen(item.id)}
          onClick={() => { setOpen(false); if (screen) screen.pick(item.id); else onSection(item.id); }}>{item.text}</button>
      </li>)}
    </ul> : null}
    <div className="ga-modes" role="group" aria-label={t("navModesAria")}>
      <button type="button" className="ga-mode-key" aria-pressed={mode === HOME_PLACE} aria-label={t("navKeyHome")} title={t("navKeyHome")}
        onClick={() => press(0, () => onMode(HOME_PLACE))}>
        <icono-led src="/ga/botonera/casa.svg" density="16" brightness="2" color-mode="mono" reveal-ms="0" />
      </button>
      <button type="button" className="ga-mode-key" aria-pressed={mode === "play"} aria-label={t("navModePlay")} title={t("navModePlay")}
        onClick={() => press(1, () => onMode("play"))}>
        <icono-led src="/ga/botonera/play.svg" density="16" brightness="2" color-mode="mono" reveal-ms="0" />
      </button>
      <button type="button" className="ga-mode-key" aria-pressed={open} aria-expanded={open} aria-label={t("navKeyMenu")} title={t("navKeyMenu")}
        disabled={!hasMenu} onClick={() => press(2, () => setOpen(was => !was))}>
        <icono-led ref={menuLed} src={hasMenu ? "/ga/botonera/menu.svg" : "/ga/botonera/punto.svg"} density="16" brightness="2" color-mode="mono" reveal-ms="0" />
      </button>
      <button type="button" className="ga-mode-key" aria-pressed={big} aria-label={t(big ? "bigScreenExit" : "bigScreenEnter")} title={t(big ? "bigScreenExit" : "bigScreenEnter")}
        onClick={() => press(3, () => { if (!big) onMode("play"); requestBigPicture(); })}>
        <icono-led src="/ga/botonera/pantalla.png" density="16" brightness="2" color-mode="mono" reveal-ms="0" />
      </button>
    </div>
  </div>;
  // Va al body como el resto del marco: dentro de la capa del shell (z-index 50) el metal del bisel la taparía.
  return typeof document === "undefined" ? panel : createPortal(panel, document.body);
}
