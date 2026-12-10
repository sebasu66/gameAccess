/** Dónde queda libre el fondo: arriba, entre el dial y las capturas, sobre el video. El motivo de la imagen va ahí. */
const SPOT = .6;
/** La imagen puede correrse a la izquierda hasta dejar descubierto esto: lo tapan las capturas y el video. */
const RIGHT_EDGE = .88;
const SAMPLE = 96;

export type Picture = { ratio: number; focus: number };

/**
 * El punto, de 0 a 1 a lo ancho, donde suele estar el personaje: detalle que además se despega del color general, y
 * tonos cálidos (piel, oro, fuego).
 */
function busiest(pixels: Uint8ClampedArray, width: number, height: number): number {
  const mean = [0, 1, 2].map(channel => {
    let sum = 0;
    for (let at = channel; at < pixels.length; at += 4) sum += pixels[at];
    return sum / (width * height);
  });
  const light = (at: number) => pixels[at] * .3 + pixels[at + 1] * .6 + pixels[at + 2] * .1;
  const columns = new Array<number>(width).fill(0);
  for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
    const at = (y * width + x) * 4;
    const edge = Math.abs(light(at) - light(at + 4)) + Math.abs(light(at) - light(at + width * 4));
    const apart = Math.hypot(pixels[at] - mean[0], pixels[at + 1] - mean[1], pixels[at + 2] - mean[2]);
    columns[x] += Math.sqrt(edge * apart) + Math.max(0, pixels[at] - pixels[at + 2]) * .6;
  }
  // Se descuenta lo que hay en todas partes, para que pese lo que sobresale.
  const floor = [...columns].sort((one, other) => one - other)[Math.floor(width / 5)];
  const window = Math.round(width * .24);
  let best = .5, score = 0;
  for (let from = 0; from + window <= width; from++) {
    const centre = (from + window / 2) / width;
    // Ante un empate gana el centro, que es donde casi todas las portadas anchas ponen lo importante.
    const total = columns.slice(from, from + window).reduce((sum, value) => sum + Math.max(0, value - floor), 0) * (1 - Math.abs(centre - .5) * .3);
    if (total > score) { score = total; best = centre; }
  }
  return best;
}

/** Busca el motivo de una imagen. Si el servidor no deja leerla, se toma el centro. */
export function findFocus(source: string): Promise<number> {
  return new Promise(resolve => {
    const image = new Image();
    const give = (focus: number) => { clearTimeout(timer); resolve(focus); };
    const timer = setTimeout(() => resolve(.5), 1200);
    image.crossOrigin = "anonymous";
    image.onerror = () => give(.5);
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE;
        canvas.height = Math.max(8, Math.round(SAMPLE * image.naturalHeight / image.naturalWidth));
        const paint = canvas.getContext("2d");
        if (!paint) return give(.5);
        paint.drawImage(image, 0, 0, canvas.width, canvas.height);
        give(busiest(paint.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height));
      } catch { give(.5); }
    };
    image.src = source;
  });
}

/** Ancho y corrimiento de la imagen para que, llenando el alto, su motivo caiga en el lugar libre. */
export function frame(picture: Picture | undefined, width: number, height: number) {
  if (!picture || !width || !height) return undefined;
  const wide = Math.max(width, height * picture.ratio);
  const left = Math.min(0, Math.max(width * RIGHT_EDGE - wide, width * SPOT - wide * picture.focus));
  return { left: Math.round(left), width: Math.round(wide), right: "auto" };
}
