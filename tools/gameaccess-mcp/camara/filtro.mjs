/**
 * Cámara de un video: lista de «posiciones» → expresión de ffmpeg. Misma matemática que la vista previa de la página.
 * Una posición es { t, cx, cy, zoom, ms }: «a los t segundos la cámara tiene que estar mostrando la zona de centro (cx, cy)
 * —fracciones del cuadro— con ese zoom (1 = cuadro entero)». El movimiento dura `ms` y termina en t, sin empezar antes
 * de la posición anterior; entre una y otra la cámara se queda quieta. Antes de la primera: cuadro entero.
 */
const FULL = { cx: .5, cy: .5, zoom: 1 };

export function moves(keys) {
  const sorted = [...keys].sort((a, b) => a.t - b.t);
  let from = FULL, before = 0;
  return sorted.map(key => {
    const d = Math.max(0.05, (key.ms ?? 900) / 1000);
    const start = Math.max(before, key.t - d), end = Math.max(start + 0.05, key.t);
    const move = { start, end, from, to: { cx: key.cx, cy: key.cy, zoom: key.zoom } };
    from = move.to; before = end;
    return move;
  });
}

const ease = k => k * k * (3 - 2 * k);

/** La cámara en el instante t (la usa la vista previa de la página). */
export function cameraAt(keys, t) {
  let at = FULL;
  for (const m of moves(keys)) {
    if (t < m.start) return at;
    if (t < m.end) {
      const k = ease((t - m.start) / (m.end - m.start));
      return { cx: m.from.cx + (m.to.cx - m.from.cx) * k, cy: m.from.cy + (m.to.cy - m.from.cy) * k, zoom: m.from.zoom + (m.to.zoom - m.from.zoom) * k };
    }
    at = m.to;
  }
  return at;
}

const track = (list, pick) => {
  let expr = String(list.length ? pick(list.at(-1).to) : pick(FULL));
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i], a = pick(m.from), b = pick(m.to);
    const k = `((t-${m.start.toFixed(3)})/${(m.end - m.start).toFixed(3)})`;
    expr = `if(lt(t,${m.start.toFixed(3)}),${a},if(lt(t,${m.end.toFixed(3)}),${a}+(${b}-(${a}))*(${k}*${k}*(3-2*${k})),${expr}))`;
  }
  return expr;
};

/** Filtro de ffmpeg: acerca sobre el video original (a resolución nativa) y recorta con la salida del tamaño pedido. */
export function filterFor(keys, { srcW, srcH, outW, outH }) {
  const list = moves(keys);
  const Z = track(list, p => p.zoom), X = track(list, p => p.cx), Y = track(list, p => p.cy);
  const fullW = `(${outW}*(${Z}))`, fullH = `(${outH}*(${Z}))`;
  return `scale=${srcW}:${srcH},scale=w='trunc(${outW}*(${Z})/2)*2':h='trunc(${outH}*(${Z})/2)*2':eval=frame:flags=lanczos,` +
    `crop=${outW}:${outH}:x='max(0,min(${fullW}-${outW},(${X})*${fullW}-${outW / 2}))':y='max(0,min(${fullH}-${outH},(${Y})*${fullH}-${outH / 2}))',format=yuv420p`;
}
