/**
 * Tienda, desde el inicio: la columna de navegación (con zoom, para que se vean los submenús), el buscador con resultados,
 * el «me gusta» sobre la carátula (vista general) y la ficha de un juego con su video.
 * El «me gusta» se aprieta y se vuelve a apretar: el perfil de gustos real queda igual que antes.
 */
export async function open(page) {
  await page.waitForTimeout(3000);       // se empieza en el inicio, con la columna plegada
}

const rail = label => ({ css: `button.ga-rail-item[aria-label="${label}"]` });
const SEARCH = { role: "textbox" };
const CARD = { role: "button", name: /^Seleccionar Hollow Knight: Silksong/ };
const LIKE = { css: 'button.ga-rate-thumb[aria-label="Me gusta: Hollow Knight: Silksong"]' };
const full = { cam: { zoom: 1, ms: 1000 } };

export const steps = [
  { wait: 1500 },
  { say: "Desde el inicio, Explorar te muestra cada sección.", ms: 2200 },
  { cam: { at: { x: .14, y: .48 }, zoom: 1.5, ms: 1100 } },    // la región de la columna, con lugar para el submenú
  { tap: { target: rail("Explorar") } },
  { wait: 3200 },                                                // se ve el submenú completo que se abrió
  { say: "Un clic y estás en la tienda.", ms: 300 },
  { tap: { target: rail("Tienda") } },
  { wait: 2200 },                                                // se ve cómo navega a la tienda
  full,
  { wait: 1500 },
  { cut: "inicio-termina" },
  { wait: 1200 },
  { cam: { at: { x: .5, y: .3 }, zoom: 1.4, ms: 1000 } },
  { say: "Buscás por nombre…", ms: 200 },
  { tap: { target: SEARCH } },
  { type: { text: "hollow", gap: 170 } },
  { wait: 3000 },
  full,
  { wait: 2000 },
  { say: "Un clic en el pulgar y la tienda aprende lo que te gusta.", ms: 300 },
  { cam: { target: CARD, zoom: 1.5, ms: 1100 } },
  { hover: CARD },
  { wait: 900 },
  { tap: { target: LIKE } },
  { wait: 2200 },
  { tap: { target: LIKE } },       // se deshace: el perfil real queda igual
  { wait: 1500 },
  { say: "Y abrís la ficha de cualquier juego.", ms: 300 },
  full,
  { tap: { target: CARD } },
  { wait: 6500 },
  { say: "Video, capturas y qué tanto va con vos.", ms: 300 },
  { wait: 4500 },
  { say: "Y volvés a la tienda cuando quieras.", ms: 300 },
  { press: "Escape" },                                              // se cierra la ficha y se vuelve a la tienda
  { wait: 3000 },
  { say: "", ms: 200 },
  { tap: { target: rail("Explorar") } },                           // y desde ahí, a Perfil de gustos
  { wait: 1600 },
  { tap: { target: rail("Perfil de gustos") } },
  { wait: 4000 },
  { say: "", ms: 600 },
];
