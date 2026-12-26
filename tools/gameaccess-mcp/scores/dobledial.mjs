/**
 * Doble dial con juegos elegidos: gira géneros, recorre juegos rápido, elige uno y enciende su video; con cada juego siguiente
 * deja arrancar el video. Hacia adelante en el orden de géneros: Roguelike, Carreras, Lucha, Terror, Plataformas.
 */
export async function open(page) {
  await page.getByRole("button", { name: "Jugar", exact: true }).first().click();
  await page.waitForTimeout(1500);
  await page.locator("button.ga-rail-item", { hasText: "Doble dial" }).click();
  await page.waitForTimeout(6000);
}

const DIAL = { x: .2, y: .74 };          // el dial, abajo a la izquierda
const VIDEO = { role: "button", name: /el video$/ };          // "Reproducir…" o "Pausar el video"
const PLAY = { role: "button", name: "Reproducir el video" };
const zoomDial = { cam: { at: DIAL, zoom: 1.7, ms: 1100 } };
const full = { cam: { zoom: 1, ms: 1100 } };

/** Va a un juego de un género, lo elige y enciende su video; la pantalla entera mira cómo arranca. */
const choose = (genre, game, watch) => [
  zoomDial,
  { go: { genre } },
  { go: { game } },
  { cam: { target: VIDEO, zoom: 2.2, ms: 1000 } },
  { tap: { target: PLAY, optional: true } },
  full,
  { wait: watch },
];

export const steps = [
  { wait: 1200 },
  { focus: ".ga-juke" },
  { say: "Un dial elige el género…", ms: 300 },
  zoomDial,
  { press: "ArrowDown", times: 3, gap: 650 },
  { say: "…y el otro recorre sus juegos.", ms: 300 },
  { press: "ArrowRight", times: 7, gap: 300 },
  { say: "Elegís uno y arranca su video.", ms: 200 },
  ...choose("Roguelike", "Absolum", 6500),
  { say: "Cambiá de juego: cada video arranca solo.", ms: 200 },
  ...choose("Carreras", "CarX Street", 5000),
  ...choose("Lucha", "DRAGON BALL FighterZ", 5000),
  ...choose("Terror", "Dying Light: The Beast", 5000),
  ...choose("Plataformas", "Rayman Legends", 5000),
  { say: "", ms: 600 },
];
