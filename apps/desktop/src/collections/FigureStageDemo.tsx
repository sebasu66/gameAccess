import { useEffect } from "react";
import FigureStage from "./FigureStage";
import "./figure-stage-demo.css";

/**
 * El escenario del personaje solo, para mirarlo en el navegador (`?figureDemo`, igual que `?iconDemo` con la hoja de
 * íconos). No es una pantalla de la aplicación: es la forma de revisar a ojo lo que se rescató de la navegación
 * vieja antes de que las colecciones lo usen.
 */
export default function FigureStageDemo() {
  // El color del escenario sale del modo, y el modo se pone en el documento (`html[data-ga-nav-mode]`, scene-frame.css):
  // en una colección lo pone la pantalla de Jugar; acá lo ponemos a mano para verlo igual que allá.
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.gaNavMode = "play";
    html.dataset.gaSceneTone = "dark";
    return () => { delete html.dataset.gaNavMode; delete html.dataset.gaSceneTone; };
  }, []);
  return <div className="ga-figure-demo">
    <FigureStage src="/styles/escena/fig-libreria-vertical.webp" fitted={false} word="Colección" number="01">
      {/* Pantalla de taller, no de la aplicación: estos textos no se traducen. */}
      <div className="ga-figure-demo-sign">
        <strong>Lo que va adentro del cartel</strong>{/* i18n-ignore */}
        <p>En una colección, los juegos. El humo sale de atrás de esta caja y sube.</p>{/* i18n-ignore */}
      </div>
    </FigureStage>
  </div>;
}
