import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import "./figure-stage.css";

/**
 * El escenario del personaje, rescatado de la navegación vieja (`navigation/SceneNavigation.tsx`) antes de que esa
 * pantalla se vaya con las tiras: el resplandor, la palabra parada, el anillo, las partículas, la figura y el humo
 * que sube por detrás del cartel. Acá no queda nada de navegar —ni secciones, ni lupa, ni candados de plan—: es una
 * pieza de mirar, y lo que va adentro del cartel lo pone quien la use.
 *
 * Para qué (Seba, 2026-11-26): es una de las plantillas de colección. El jugador elige el personaje, el fondo y cómo
 * se reparten los juegos en el medio; esto es el decorado alrededor. Ver vault/Navegación por tiras.md §3d.
 *
 * Todo el color y toda la medida salen de los tokens de `templates/`. Lo único que calcula acá es lo que no puede
 * ser una constante: el parpadeo de las partículas, sembrado, y el tamaño de la palabra, que depende del alto real.
 */

/** Las partículas se siembran una sola vez: si se sortearan por render, saltarían de lugar en cada pintada. */
function seedParticles(): CSSProperties[] {
  let seed = 23;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({ length: 9 }, (_, index) => {
    const size = 6 + random() * random() * 50, near = index % 3 === 0;
    return {
      left: `${(random() * 104 - 2).toFixed(1)}%`, top: `${(random() * 52).toFixed(1)}%`,
      width: `${size.toFixed(0)}px`, height: `${size.toFixed(0)}px`,
      "--ga-particle-blur": `${(near ? 6 + random() * 8 : 1.5 + random() * 4).toFixed(1)}px`,
      "--ga-particle-opacity": (.18 + random() * .5).toFixed(2),
      "--ga-particle-duration": `${(9 + random() * 14).toFixed(1)}s`,
      "--ga-particle-delay": `-${(random() * 12).toFixed(1)}s`,
      "--ga-particle-color": random() > .6 ? "var(--ga-scene-particle-white)" : "var(--ga-mode)",
    } as CSSProperties;
  });
}
const PARTICLES = seedParticles();

/** Dónde queda el personaje dentro del escenario, como lo guarda la apariencia: tamaño y corrimiento. */
export interface FigurePlacement { scale: number; x: number; y: number }

export default function FigureStage({ src, word, number, placement, fitted = true, children, className }: {
  /** La imagen del personaje. `fitted` en falso es una figura con aire alrededor, de las que vienen de fábrica. */
  src: string; fitted?: boolean;
  /** La palabra parada del fondo. La figura le pasa por delante a una letra de cada dos. */
  word: string;
  number?: string;
  placement?: FigurePlacement;
  /** Lo que va adentro del cartel: en una colección, los juegos. */
  children?: ReactNode;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLSpanElement>(null);
  const front = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // El puntero mueve cada capa un poco distinto: eso es lo que le da la profundidad. Se lee en un cuadro aparte
  // para no tocar estilos en medio del evento.
  useEffect(() => {
    const stage = root.current;
    if (!stage) return;
    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame); frame = 0;
      stage.style.setProperty("--ga-figure-pointer-x", "0");
      stage.style.setProperty("--ga-figure-pointer-y", "0");
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const bounds = stage.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
      const y = (event.clientY - bounds.top) / bounds.height * 2 - 1;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        stage.style.setProperty("--ga-figure-pointer-x", x.toFixed(3));
        stage.style.setProperty("--ga-figure-pointer-y", y.toFixed(3));
      });
    };
    const leave = (event: PointerEvent) => { if (!event.relatedTarget) reset(); };
    window.addEventListener("pointermove", move, { capture: true, passive: true });
    document.addEventListener("pointerout", leave);
    window.addEventListener("blur", reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerout", leave);
      window.removeEventListener("blur", reset);
    };
  }, []);

  // La palabra está parada: su largo depende de cuántas letras tenga, así que se achica hasta entrar en el alto que
  // le dejó el cartel. Una colección puede llamarse de cualquier manera.
  useLayoutEffect(() => {
    const label = back.current, copy = front.current, sign = panel.current;
    if (!label || !copy) return;
    const fit = () => {
      label.style.fontSize = "";
      copy.style.fontSize = "";
      const size = parseFloat(getComputedStyle(label).fontSize);
      const room = Math.max(1, (sign ? sign.offsetTop : (root.current?.offsetHeight ?? 0)) - label.offsetTop);
      if (label.offsetHeight > room) label.style.fontSize = `${Math.floor(size * room / label.offsetHeight)}px`;
      copy.style.fontSize = label.style.fontSize;
    };
    fit();
    const watch = new ResizeObserver(fit);
    if (root.current) watch.observe(root.current);
    return () => watch.disconnect();
  }, [word]);

  const letters = [...word];
  const style = placement
    ? { "--ga-figure-scale": placement.scale, "--ga-figure-x": `${placement.x}%`, "--ga-figure-y": `${placement.y}%` } as CSSProperties
    : undefined;
  return <div className={className ? `ga-figure-stage ${className}` : "ga-figure-stage"} ref={root} style={style}>
    <div className="ga-figure-art" aria-hidden="true">
      <span className="ga-figure-glow" />
      {number ? <span className="ga-figure-number">{number}</span> : null}
      <span className="ga-figure-word" ref={back}>{letters.map((letter, index) => <span key={index}>{letter === " " ? "\u00a0" : letter}</span>)}</span>
      <span className="ga-figure-ring"><svg viewBox="0 0 300 300" aria-hidden="true">
        <circle className="ga-figure-ring-main" cx="150" cy="150" r="132" pathLength="100" />
        <g className="ga-figure-ring-orbit"><circle cx="150" cy="150" r="147" /><path d="M297 150a147 147 0 0 0-147-147" /></g>
      </svg></span>
      <img src={src} alt="" className={fitted ? undefined : "ga-figure-default"} />
      {/* La copia de adelante tapa a la de atrás salvo en las letras marcadas: por ésas asoma la figura. */}
      <span className="ga-figure-word ga-figure-word-front" ref={front}>
        {letters.map((letter, index) => <span key={index} data-under={index >= 2 && index % 2 === 0 || undefined}>{letter === " " ? "\u00a0" : letter}</span>)}
      </span>
    </div>
    <span className="ga-figure-particles" aria-hidden="true">
      {PARTICLES.map((each, index) => <i key={index} className={index % 3 === 0 ? "is-near" : "is-far"} style={each} />)}
    </span>
    <div className="ga-figure-panel" ref={panel}>
      <div className="ga-figure-smoke" aria-hidden="true"><i /><b /></div>
      {children}
    </div>
  </div>;
}
