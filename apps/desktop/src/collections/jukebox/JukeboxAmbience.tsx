import { useEffect, useRef } from "react";

type Kind = "confetti" | "speed" | "embers" | "magic" | "stars";
/** Qué se mueve detrás de cada personaje. */
const KIND: Record<string, Kind> = {
  sports: "confetti", racing: "speed", shooter: "embers", moba: "magic", sci_fi: "stars",
  action: "embers", adventure: "confetti", horror: "embers", rpg: "magic", puzzle: "magic", simulation: "stars", strategy: "embers", other: "stars",
};
const SIDE = 480;
const COUNT: Record<Kind, number> = { confetti: 70, speed: 38, embers: 70, magic: 55, stars: 90 };

type Bit = { x: number; y: number; size: number; speed: number; phase: number; second: boolean };
const born = (): Bit => ({ x: Math.random() * SIDE, y: Math.random() * SIDE, size: Math.random(), speed: .4 + Math.random(), phase: Math.random() * Math.PI * 2, second: Math.random() < .35 });
const around = (value: number) => ((value % SIDE) + SIDE) % SIDE;

/** Una luz redonda que se apaga hacia los bordes: sirve de humo, de resplandor y de foco. */
function glow(paint: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string, strength: number) {
  const fill = paint.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, colour);
  fill.addColorStop(1, "transparent");
  paint.globalAlpha = strength;
  paint.fillStyle = fill;
  paint.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Haces de luz que se mecen desde arriba. */
function beams(paint: CanvasRenderingContext2D, time: number, colour: string) {
  for (let n = 0; n < 3; n++) {
    const top = SIDE * (.15 + n * .3), sway = Math.sin(time * .6 + n * 2.1) * SIDE * .18;
    const fill = paint.createLinearGradient(0, 0, 0, SIDE);
    fill.addColorStop(0, colour);
    fill.addColorStop(1, "transparent");
    paint.globalAlpha = .22;
    paint.fillStyle = fill;
    paint.beginPath();
    paint.moveTo(top - 12, 0);
    paint.lineTo(top + 12, 0);
    paint.lineTo(top + sway + 90, SIDE);
    paint.lineTo(top + sway - 90, SIDE);
    paint.fill();
  }
}

function draw(paint: CanvasRenderingContext2D, kind: Kind, bits: Bit[], time: number, first: string, second: string) {
  paint.clearRect(0, 0, SIDE, SIDE);
  paint.globalCompositeOperation = "lighter";
  // El resplandor detrás de la cabeza respira despacio.
  glow(paint, SIDE * .36, SIDE * .42, SIDE * (.46 + Math.sin(time * 1.3) * .03), first, .32);
  if (kind === "confetti" || kind === "magic") beams(paint, time, kind === "magic" ? first : "white");
  if (kind === "embers") for (let n = 0; n < 6; n++) glow(paint, around(n * 97 + time * (14 + n * 3)), SIDE * .92 - around(n * 61 + time * 20) * .55, 95, n % 2 ? second : first, .17);
  if (kind === "magic" || kind === "stars") {
    // Un aro que gira detrás: un sello mágico o el anillo de un planeta.
    paint.save();
    paint.translate(SIDE * .38, SIDE * .46);
    if (kind === "stars") { paint.rotate(-.45); paint.scale(1, .34); }
    paint.strokeStyle = first;
    paint.globalAlpha = .55;
    for (const [radius, dash, turn] of [[150, 34, .25], [176, 6, -.16], [196, 70, .1]] as const) {
      paint.setLineDash([dash, 12]);
      paint.lineDashOffset = time * turn * radius;
      paint.lineWidth = dash > 20 ? 3 : 7;
      paint.beginPath();
      paint.arc(0, 0, radius, 0, Math.PI * 2);
      paint.stroke();
    }
    paint.restore();
  }
  for (const bit of bits) {
    const colour = bit.second ? second : first;
    paint.fillStyle = colour;
    paint.strokeStyle = colour;
    if (kind === "speed") {
      const x = SIDE - around(bit.x + time * bit.speed * 620), length = 40 + bit.size * 150;
      paint.globalAlpha = .25 + bit.size * .6;
      paint.lineWidth = 1 + bit.size * 3;
      paint.beginPath();
      paint.moveTo(x, bit.y + x * .12);
      paint.lineTo(x + length, bit.y + (x + length) * .12);
      paint.stroke();
    } else if (kind === "confetti") {
      const y = around(bit.y + time * bit.speed * 55), x = bit.x + Math.sin(time * 2 + bit.phase) * 14;
      paint.save();
      paint.translate(x, y);
      paint.rotate(time * bit.speed * 3 + bit.phase);
      paint.globalAlpha = .85;
      paint.fillRect(-4, -2 - Math.abs(Math.sin(time * 4 + bit.phase)) * 2, 7 + bit.size * 5, 4);
      paint.restore();
    } else if (kind === "stars") {
      const x = around(bit.x - time * bit.speed * bit.size * 40);
      paint.globalAlpha = .35 + Math.abs(Math.sin(time * 1.7 + bit.phase)) * .65;
      paint.fillRect(x, bit.y, 1 + bit.size * 2.4, 1 + bit.size * 2.4);
    } else {
      // Brasas y chispas mágicas suben meciéndose.
      const y = SIDE - around(SIDE - bit.y + time * bit.speed * (kind === "embers" ? 70 : 32)), x = bit.x + Math.sin(time * 1.6 + bit.phase) * 18;
      const radius = 1 + bit.size * 2.6;
      glow(paint, x, y, radius * 5, colour, .35);
      paint.globalAlpha = .5 + Math.abs(Math.sin(time * 5 + bit.phase)) * .5;
      paint.fillStyle = colour;
      paint.beginPath();
      paint.arc(x, y, radius, 0, Math.PI * 2);
      paint.fill();
    }
  }
  paint.globalAlpha = 1;
}

/**
 * El fondo vivo del círculo de la esquina, dibujado en el momento: luces y partículas propias de cada género. Los colores
 * salen del sabor (`--ga-juke-fx-a` y `--ga-juke-fx-b`). Quien pidió menos movimiento ve un cuadro quieto.
 */
export default function JukeboxAmbience({ art }: { art: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const paint = element?.getContext?.("2d");
    if (!element || !paint) return;
    const kind = KIND[art] ?? "magic";
    const bits = Array.from({ length: COUNT[kind] }, born);
    const style = getComputedStyle(element);
    const first = style.getPropertyValue("--ga-juke-fx-a").trim() || "white";
    const second = style.getPropertyValue("--ga-juke-fx-b").trim() || first;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    draw(paint, kind, bits, 1, first, second);
    if (still || typeof requestAnimationFrame === "undefined") return;
    let frame = 0, last = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      draw(paint, kind, bits, now / 1000, first, second);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [art]);
  return <canvas ref={canvas} className="ga-juke-ambience" width={SIDE} height={SIDE} />;
}
