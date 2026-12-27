import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Maximize, Minimize, PanelLeft } from "lucide-react";
import { gsap } from "../motion/gsap";
import { requestBigPicture, useBigPicture } from "../bigPicture";
import { openSection } from "../gameArea";
import { usePlus } from "../kidMode";
import { useI18n, type TranslationKey } from "../i18n";
import { NAVIGATION, SECONDARY, placeSections, type NavigationPlaceId } from "./navigationTree";
import { useCollections } from "../collections/collections";
import { planLocked } from "./planLocks";
import { PlanLock } from "./pieces";
import { NAV_RAIL_ICONS, navRailIcon } from "./navRailIcons";
import { showGameAccessCard } from "./gameAccessCard";
import RailPanel from "./RailPanel";
import { navColor, usePaletteLook } from "./paletteLook";
import "./nav-rail.css";
import "../components/ga/AnimatedIcon";

/**
 * La barra de navegación: el árbol entero contra el borde izquierdo (Seba, 2026-11-26).
 *
 * Reemplaza a las tiras, y también a la botonera de mini LED que estaba arriba a la izquierda: información, soporte,
 * cuenta y configuración son lugares de esta barra, así que dos menús para lo mismo sobraba.
 *
 * El candado de lo que pide PLUS va adentro del globo, al lado del nombre.
 *
 * **Angosta es como está normalmente**: una tira de dibujos, y el nombre aparece al lado en un globo al pasar por
 * encima —el del diseño original, con su flechita y el borde del color del lugar, no el del navegador—. Ancha agrega
 * los nombres y el globo deja de dibujarse; su ancho no es un número a dedo, lo mide la barra por el nombre más largo.
 *
 * **En reposo los dibujos no llevan color**: van en gris casi blanco, y al pasar por encima, un poco más fuerte. El
 * color del lugar aparece recién al elegirlo. Tres estados, independientes a propósito: **desplegado** es el
 * contorno del lugar; **pertenencia**, la franja recta del costado; **elegido**, el relleno, y lo lleva una sola
 * fila en toda la barra.
 *
 * **Jugar va último**, con una separación de los demás —no clavado al pie, para que tenga lugar donde desplegarse—,
 * y su color queda puesto esté elegido o no. Los colores salen de la paleta (`paletteLook.ts`), uno por lugar.
 *
 * Tocar una categoría —Explorar, Jugar, Administrar— abre además al lado la **segunda columna** (RailPanel.tsx): sus
 * subsecciones como miniaturas animadas (Seba, 2026-12-13).
 *
 * El tercer nivel no vive acá: se resuelve en la sección que se expande o adentro de la página, según el caso.
 */
const PLACES = [...NAVIGATION, ...SECONDARY] as readonly {
  id: NavigationPlaceId; label: TranslationKey;
  sections: readonly { id: string; label: TranslationKey; desc: TranslationKey }[];
}[];
/** Jugar va último de la lista, con una separación de los demás. */
const APART: NavigationPlaceId = "play";
/** Arriba, anclados: Game Access y, debajo, Configuración (que se despliega hacia abajo). En el medio, centrados en vertical: Explorar, Librería y Jugar. */
const TOP: readonly NavigationPlaceId[] = ["gameAccess", "settings"];
const MIDDLE = [...PLACES.filter(each => each.id !== APART && !TOP.includes(each.id)), ...PLACES.filter(each => each.id === APART)];
const TOP_PLACES = TOP.map(id => PLACES.find(each => each.id === id)!).filter(Boolean);

/** Al tocar un modo, su dibujo rebota: nace chico y se asienta. */
const bounce = (event: { currentTarget: HTMLElement }) => {
  const icon = event.currentTarget.querySelector(".ga-rail-icon");
  if (icon) gsap.fromTo(icon, { scale: 0.55, rotate: -14 }, { scale: 1, rotate: 0, duration: 0.7, ease: "back.out(3.2)", overwrite: true });
};

/** Los lugares que son una sola página: se entra tocándolos, sin desplegar secciones. */
const SINGLE_PAGE: ReadonlySet<NavigationPlaceId> = new Set<NavigationPlaceId>(["gameAccess"]);

const WIDE_KEY = "gameaccess:nav-rail-wide";
/** Angosta es el estado normal: solo los dibujos. Ancha es la que el jugador pide, y se le recuerda. */
const readWide = () => { try { return localStorage.getItem(WIDE_KEY) === "1"; } catch { return false; } };

export default function NavRail({ place, section, reachable, onSection, onLocked }: {
  place: NavigationPlaceId;
  section: string;
  reachable: (place: NavigationPlaceId, section: string) => boolean;
  onSection: (place: NavigationPlaceId, section: string) => void;
  onLocked: () => void;
}) {
  const { t } = useI18n();
  const plus = usePlus();
  // Las colecciones del jugador son secciones de Jugar como las demás, solo que no están escritas en el árbol.
  const collections = useCollections();
  // El color de cada lugar sale de la paleta (Apariencia): acá no hay colores escritos.
  const palette = usePaletteLook();
  const root = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(readWide);
  /**
   * Qué lugares están desplegados. **Desplegar no es navegar** (Seba, 2026-11-27): tocar un lugar abre o cierra su
   * lista y nada más; a una pantalla se va eligiendo una sección. Antes el toque hacía las dos cosas, así que abrir
   * un lugar para mirar qué tenía te mandaba de prepo a la primera de sus secciones.
   *
   * Y abre al instante: el estado es de acá, no se espera a que la pantalla cambie.
   */
  const [opened, setOpened] = useState<readonly NavigationPlaceId[]>([place]);
  /**
   * **Como mucho dos lugares abiertos**: el que estás usando, que está abierto siempre, y uno más para mirar
   * (Seba, 2026-11-27). Con todos abiertos son demasiadas filas: en una ventana baja se juntan con las teclas del
   * pie y los dibujos quedan inservibles. Al abrir otro invitado, el invitado anterior se cierra.
   */
  useEffect(() => { setOpened(was => { const guest = was.find(each => each !== place); return guest ? [place, guest] : [place]; }); }, [place]);
  // El ancho de la barra es el ancho de la primera columna, y de eso depende dónde empieza el contenido: por eso el
  // estado va en el documento y no acá adentro (nav-rail.css lo lee para `--ga-nav-content-left`).
  // Antes de medir, no después: las etiquetas solo existen con la barra abierta, y si el atributo se pusiera en un
  // efecto común la medición correría con la barra todavía angosta y daría cero.
  useLayoutEffect(() => {
    document.documentElement.dataset.gaRail = wide ? "wide" : "narrow";
    try { localStorage.setItem(WIDE_KEY, wide ? "1" : "0"); } catch { /* esta sesión nomás */ }
  }, [wide]);
  // Ni la medida del ancho ni la marca `data-ga-rail` se borran al desmontar: en desarrollo React monta dos veces y
  // la limpieza del primer montaje corría **después** del segundo, dejando el documento sin la marca. Sin ella, la
  // hoja vieja de la escena ganaba y el contenido arrancaba 600 px a la derecha, con un vacío enorme al lado de la
  // barra (Seba, 2026-11-27). Que queden puestas no molesta: la barra las vuelve a escribir en cada montaje.

  /**
   * Abierta, el ancho lo manda el nombre más largo, no un número puesto a dedo: se miden las etiquetas sin recortar
   * y la hoja le suma el lugar del dibujo y los márgenes. Se vuelve a medir cuando cambia el idioma o lo que hay en
   * la barra, porque el nombre más largo puede pasar a ser otro.
   */
  const labels = PLACES.flatMap(each => [t(each.label), ...placeSections(each.id, collections).map(item => item.text ?? t(item.label))]).join("|");
  useLayoutEffect(() => {
    const rail = root.current;
    if (!rail || !wide) return;
    // Lo que mide cada fila es: lo que hay a la izquierda del nombre —el dibujo, la separación y el margen, que no
    // es el mismo en un lugar que en una sección— más el nombre entero más el margen de la derecha. `scrollWidth`
    // da el nombre entero justamente porque está recortado: con `overflow` visible devolvería el ya recortado.
    const widths = [...rail.querySelectorAll<HTMLElement>(".ga-rail-label")].map(label => {
      const item = label.closest<HTMLElement>(".ga-rail-item");
      if (!item) return label.scrollWidth;
      const left = label.getBoundingClientRect().left - item.getBoundingClientRect().left;
      return left + label.scrollWidth + parseFloat(getComputedStyle(item).paddingRight || "0");
    });
    const widest = widths.length ? Math.max(...widths) : 0;
    if (widest) document.documentElement.style.setProperty("--ga-rail-measured", `${Math.ceil(widest)}px`);
    // También al abrir o cerrar un lugar: los nombres de adentro recién existen entonces, y puede que alguno sea
    // más largo que todos los de afuera.
  }, [wide, labels, place, opened]);

  /**
   * ¿Entran las filas? Si no, la lista pasa a deslizarse (`data-tight`). Se mide en vez de dejarla siempre
   * deslizable porque una caja que se desliza recorta el globo con el nombre, que sale hacia la derecha.
   */
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const places = list.current;
    if (!places) return;
    const check = () => { places.toggleAttribute("data-tight", places.scrollHeight > places.clientHeight + 1); };
    const watch = new ResizeObserver(check);
    watch.observe(places);
    if (places.parentElement) watch.observe(places.parentElement);
    check();
    return () => watch.disconnect();
  }, [opened, wide, collections]);

  const big = useBigPicture();
  /** La categoría cuyas subsecciones muestra la segunda columna, o ninguna. */
  const [panel, setPanel] = useState<NavigationPlaceId | null>(null);
  useEffect(() => { setPanel(null); }, [place, section, big]);
  const closePanel = () => {
    setPanel(null);
    root.current?.querySelector<HTMLElement>(`[data-place="${panel}"] > .ga-rail-place`)?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!panel) return;
    const press = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setPanel(null); };
    // Primero en la fila: Escape cierra la columna y nada más de lo que haya atrás. Un diálogo abierto encima manda.
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[aria-modal="true"], .ga-detail-overlay')) return;
      event.preventDefault();
      event.stopPropagation();
      closePanel();
    };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", press, true); window.removeEventListener("keydown", key, true); };
  }, [panel]); // eslint-disable-line react-hooks/exhaustive-deps
  const panelPlace = PLACES.find(each => each.id === panel);

  const toggle = (id: NavigationPlaceId) => setOpened(was => {
    // El lugar donde estás no se cierra: siempre hay uno activo y está abierto (Seba, 2026-11-27).
    if (id === place) return was.includes(id) ? was : [...was, id];
    if (was.includes(id)) return was.filter(each => each !== id);
    // Queda el activo y el recién abierto; el invitado de antes se va.
    return [...was.filter(each => each === place), id];
  });

  /** Tocar una categoría: la despliega y abre sus miniaturas; otra vez, cierra las miniaturas y la pliega. */
  const showPlace = (id: NavigationPlaceId) => {
    // La configuración no son páginas para mirar en miniatura: solo se despliega, como siempre.
    if (id === "settings") { setPanel(null); toggle(id); return; }
    if (panel === id) { setPanel(null); toggle(id); return; }
    if (!opened.includes(id)) toggle(id);
    setPanel(id);
  };

  const group = (each: (typeof PLACES)[number]) => {
    const here = each.id === place;
    const open = opened.includes(each.id);
    if (SINGLE_PAGE.has(each.id)) return <li key={each.id} className="ga-rail-group" data-place={each.id} data-here={here || undefined}
      style={{ "--ga-rail-group": navColor(palette, each.id) } as CSSProperties}>
      <button type="button" className="ga-rail-item ga-rail-place" aria-current={here ? "page" : undefined} aria-label={t(each.label)} onPointerDown={bounce}
        onClick={() => { setPanel(null); showGameAccessCard(null); if (!here) onSection(each.id, each.sections[0].id); }}>
        <span className="ga-rail-icon" aria-hidden="true"><ga-animated-icon active={here ? "" : undefined}>{NAV_RAIL_ICONS[each.id]}</ga-animated-icon></span>
        <span className="ga-rail-label">{t(each.label)}</span>
        <span className="ga-rail-tip" aria-hidden="true">{t(each.label)}</span>
      </button>
    </li>;
    return <li key={each.id} className="ga-rail-group" data-place={each.id} data-open={open || undefined} data-here={here || undefined}
      style={{ "--ga-rail-group": navColor(palette, each.id) } as CSSProperties}>
      <button type="button" className="ga-rail-item ga-rail-place" aria-expanded={open} aria-label={t(each.label)} onPointerDown={bounce}
        onClick={() => showPlace(each.id)}>
        <span className="ga-rail-icon" aria-hidden="true">{NAV_RAIL_ICONS[each.id]}</span>
        <span className="ga-rail-label">{t(each.label)}</span>
        <span className="ga-rail-tip" aria-hidden="true">{t(each.label)}</span>
        {/* El triangulito dice que este lugar se despliega; girado, que ya lo está. */}
        <span className="ga-rail-corner" aria-hidden="true" />
      </button>
      {/* La lista está siempre puesta: así la apertura se puede animar y no hay un salto al montarse. */}
      <div className="ga-rail-fold"><ul className="ga-rail-sections">
        {placeSections(each.id, collections).map(item => {
          const locked = planLocked(plus, item.id);
          const chosen = here && item.id === section;
          // El nombre de una colección va tal cual: lo escribió el jugador, no sale de una traducción.
          const name = item.text ?? t(item.label);
          return <li key={item.id}>
            <button type="button" className="ga-rail-item ga-rail-section" aria-current={chosen ? "page" : undefined}
              aria-label={name} disabled={!locked && !reachable(each.id, item.id)}
              onClick={() => { setPanel(null); if (locked) onLocked(); else if (!chosen) onSection(each.id, item.id); }}>
              <span className="ga-rail-icon" aria-hidden="true"><ga-animated-icon active={chosen ? "" : undefined}>{navRailIcon(item.id)}</ga-animated-icon></span>
              <span className="ga-rail-label">{name}</span>
              {/* El candado va adentro del globo: angosta no hay lugar en la fila, y ahí se lee junto al nombre. */}
              <span className="ga-rail-tip" aria-hidden="true">{name}{locked && <PlanLock />}</span>
            </button>
          </li>;
        })}
      </ul></div>
    </li>;
  };

  return <nav className="ga-rail" data-panel={panel ?? undefined} ref={root} aria-label={t("navModesAria")}>
    <ul className="ga-rail-top">{TOP_PLACES.map(group)}</ul>
    <ul className="ga-rail-places" ref={list}>{MIDDLE.map(group)}</ul>
    {/* Big Picture al pie, al lado del que pliega la barra: es lo unico que se rescato de la botonera del marco,
        que quedo redundante con esta barra (Seba, 2026-11-27). No es un lugar del arbol —no se «esta» en Big
        Picture, se entra y se sale—, por eso va suelto aca abajo y no entre los modos. */}
    <button type="button" className="ga-rail-item ga-rail-big" aria-pressed={big}
      aria-label={t(big ? "bigScreenExit" : "bigScreenEnter")}
      onClick={() => { if (!big) openSection("play"); requestBigPicture(); }}>
      <span className="ga-rail-icon" aria-hidden="true">{big ? <Minimize /> : <Maximize />}</span>
      <span className="ga-rail-label">{t(big ? "bigScreenExit" : "bigScreenEnter")}</span>
      <span className="ga-rail-tip" aria-hidden="true">{t(big ? "bigScreenExit" : "bigScreenEnter")}</span>
    </button>
    <button type="button" className="ga-rail-item ga-rail-toggle" aria-expanded={wide}
      aria-label={t(wide ? "navDrawerClose" : "navDrawerOpen")}
      onClick={() => setWide(was => !was)}>
      <span className="ga-rail-icon" aria-hidden="true"><PanelLeft /></span>
      <span className="ga-rail-label">{t(wide ? "navDrawerClose" : "navDrawerOpen")}</span>
      <span className="ga-rail-tip" aria-hidden="true">{t(wide ? "navDrawerClose" : "navDrawerOpen")}</span>
    </button>
    {panelPlace ? <RailPanel place={panelPlace.id} title={panelPlace.label} accent={navColor(palette, panelPlace.id)} sections={placeSections(panelPlace.id, collections)}
      current={place === panelPlace.id ? section : undefined}
      locked={item => planLocked(plus, item)} reachable={item => reachable(panelPlace.id, item)}
      onPick={item => { setPanel(null); if (planLocked(plus, item)) onLocked(); else if (place !== panelPlace.id || section !== item) onSection(panelPlace.id, item); }}
      onClose={closePanel} /> : null}
  </nav>;
}
