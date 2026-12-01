import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useOwnPictures } from "../gameImages";
import type { Adorn, AdornLayer } from "./adorn";
import "./adorn.css";

/**
 * Dibuja un adorno. Cada elemento va en tres cajas, para que no se pisen las transformaciones: la de afuera lo ubica y
 * lo corre con el parallax (según su profundidad), la del medio lo hace flotar o girar, y adentro va el dibujo.
 *
 * **Autofoco:** queda nítido el plano que señala el puntero (el elemento más chico que lo contiene) y los demás se
 * desenfocan cuanto más lejos están en profundidad.
 */
export default function AdornStage({ adorn, ratio, selected, onSelect, onMove }: {
  adorn: Adorn;
  /** La proporción (ancho sobre alto) de la composición. */
  ratio: number;
  /** Solo al editar: el elemento marcado, elegir otro y arrastrarlo. */
  selected?: string | null;
  onSelect?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const pictures = useOwnPictures(adorn.layers.map(layer => layer.src));

  const canvas = useRef<HTMLDivElement>(null);
  const at = (event: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width * 100, y: (event.clientY - box.top) / box.height * 100 };
  };
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (drag.current && onMove) {
      const point = at(event);
      onMove(drag.current.id, Math.round((point.x - drag.current.dx) * 10) / 10, Math.round((point.y - drag.current.dy) * 10) / 10);
      return;
    }
    event.currentTarget.style.setProperty("--ga-adorn-mx", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    event.currentTarget.style.setProperty("--ga-adorn-my", ((event.clientY - box.top) / box.height - .5).toFixed(3));
    if (!adorn.focus) return;
    let best: number | null = null, area = Infinity;
    for (const node of event.currentTarget.querySelectorAll<HTMLElement>("[data-depth]")) {
      const rect = node.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (inside && rect.width * rect.height < area) { area = rect.width * rect.height; best = Number(node.dataset.depth); }
    }
    setFocused(best);
  };
  const rest = () => {
    stage.current?.style.removeProperty("--ga-adorn-mx");
    stage.current?.style.removeProperty("--ga-adorn-my");
    setFocused(null);
  };
  const grab = (event: PointerEvent<HTMLElement>, layer: AdornLayer) => {
    if (!onSelect || event.button !== 0) return;
    onSelect(layer.id);
    const point = at(event);
    drag.current = { id: layer.id, dx: point.x - layer.x, dy: point.y - layer.y };
    stage.current?.setPointerCapture(event.pointerId);
  };

  const sharp = focused ?? adorn.focusDepth;
  const smoke = adorn.smoke ?? 1;
  return <div ref={stage} className={onSelect ? "ga-adorn is-editing" : "ga-adorn"} onPointerMove={follow} onPointerLeave={rest}
    onPointerUp={() => { drag.current = null; }}
    style={{ "--ga-adorn-strength": adorn.parallax ?? 1 } as CSSProperties}>
    {/* La composición tiene proporción fija: lo puesto uno sobre otro sigue calzado con cualquier ventana. */}
    <div ref={canvas} className="ga-adorn-canvas" style={{ aspectRatio: ratio }}>
    {adorn.layers.map((layer, index) => {
      if (layer.kind === "smoke" && !smoke) return null;
      const blur = layer.blur + adorn.focus * Math.abs(layer.depth - sharp) / 100;
      const picture = layer.src ? pictures.get(layer.src) || undefined : undefined;
      const style = {
        left: `${layer.x}%`, top: `${layer.y}%`, zIndex: Math.round(layer.depth),
        opacity: layer.kind === "smoke" ? Math.min(1, layer.opacity * smoke) : layer.opacity, mixBlendMode: layer.blend, filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined,
        "--ga-adorn-size": layer.size, "--ga-adorn-pull": ((layer.depth - 50) / 50).toFixed(2), "--ga-adorn-color": layer.color,
        // Cada elemento arranca en otro momento del vaivén, siempre el mismo.
        "--ga-adorn-time": `${layer.time}s`, "--ga-adorn-delay": `${-(index * 1.37 % layer.time).toFixed(2)}s`,
      } as CSSProperties;
      return <div key={layer.id} className="ga-adorn-layer" data-kind={layer.kind} data-depth={layer.depth}
        data-selected={selected === layer.id || undefined} style={style} onPointerDown={event => grab(event, layer)}>
        <div className="ga-adorn-motion" data-motion={layer.motion}>
          {layer.kind === "text" ? <span className="ga-adorn-text">{layer.text}</span>
            : layer.kind === "smoke" ? <span className="ga-adorn-smoke"><i /><b /></span>
              : picture ? <span className="ga-adorn-picture" data-flip={layer.flip || undefined}>
                <img src={picture} alt="" draggable={false} />
                {layer.tint ? <span className="ga-adorn-tint" style={{ opacity: layer.tint, maskImage: `url("${picture}")`, WebkitMaskImage: `url("${picture}")` }} /> : null}
              </span> : null}
        </div>
      </div>;
    })}
    </div>
  </div>;
}
