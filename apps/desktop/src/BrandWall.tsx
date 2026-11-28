import { useLayoutEffect, useRef } from "react";
import { BrandWord } from "./BrandSketch";
import "./brand-wall.css";

/** Width / height of the word (a 60 x 64 cell, six rows: ACCESS). */
const ASPECT = 60 / (64 * 6);
/** Clear of the top of the screen and of the bottom tabs. */
const TOP = 98, GAP = 12;
/** De la barra de navegación a la caja de la palabra. */
const RAIL_GAP = 6;
/** Below this height the column is too narrow for the word to read as a wall drawing: it is not shown. */
const MIN_HEIGHT = .4;

/**
 * GAME / ACCESS dibujado enorme **al lado de la barra de navegación** (Seba, 2026-11-26): el dibujo que tenía el LCD
 * de la pestaña, letra por letra con el tiempo del giro de la marca, pero sobre la pantalla, pegado a la barra, cada
 * palabra centrada en el alto de la ventana (ACCESS llena sus seis filas y GAME va una fila más abajo;
 * brand-wall.css), y apenas visible: líneas finas y transparentes.
 *
 * Antes vivía en la columna vacía de la derecha, al lado de Actividad. Se mide, porque el lugar depende de la
 * ventana y de si la barra está abierta o cerrada; se achica para entrar y no se dibuja si no hay lugar.
 */
export default function BrandWall() {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      frame = 0;
      const element = host.current, rail = document.querySelector<HTMLElement>(".ga-rail");
      if (!element) return;
      if (!rail) {
        element.dataset.fits = "false";
        document.documentElement.style.removeProperty("--ga-brand-wall-w");
        return;
      }
      const css = getComputedStyle(document.documentElement);
      const frameBottom = parseFloat(css.getPropertyValue("--ga-frame-bottom")) || 0;
      // La pantalla empieza debajo de la barra de título de la aplicación (solo en la ventana de escritorio).
      const offset = parseFloat(css.getPropertyValue("--ga-frame-offset")) || 0;
      // Centrada en la ventana: tan alta como entre entre el techo de la pantalla y las pestañas de abajo.
      const half = (window.innerHeight - offset) / 2;
      const tall = 2 * Math.min(half - TOP, half - frameBottom - GAP);
      const fits = tall >= window.innerHeight * MIN_HEIGHT;
      element.dataset.fits = String(fits);
      if (!fits) { document.documentElement.style.removeProperty("--ga-brand-wall-w"); return; }
      element.style.setProperty("--wall-height", `${Math.round(tall)}px`);
      element.style.setProperty("--wall-left", `${Math.round(rail.getBoundingClientRect().right + RAIL_GAP)}px`);
      element.style.setProperty("--wall-top", `${Math.round(offset + half - tall / 2)}px`);
      // El contenido no se le encima: deja libre lo que ocupa el dibujo (nav-rail.css le suma su propio aire).
      document.documentElement.style.setProperty("--ga-brand-wall-w", `${Math.ceil(RAIL_GAP + tall * ASPECT)}px`);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(place); };
    window.addEventListener("resize", schedule);
    // The column appears after the first render and changes with the view and with side panels.
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    let watched: Element | null = null;
    const watch = () => {
      // Se vuelve a medir cuando la barra cambia de ancho (angosta o abierta).
      const column = document.querySelector(".ga-rail");
      if (column && column !== watched) { if (watched) resize?.unobserve(watched); watched = column; resize?.observe(column); }
      schedule();
    };
    const mutations = new MutationObserver(watch);
    mutations.observe(document.querySelector(".app-shell") ?? document.body, { childList: true, subtree: true });
    watch();
    return () => { window.removeEventListener("resize", schedule); resize?.disconnect(); mutations.disconnect(); window.cancelAnimationFrame(frame); };
  }, []);
  return <div ref={host} className="ga-brand-wall" data-fits="false" aria-hidden="true"><BrandWord /></div>;
}
