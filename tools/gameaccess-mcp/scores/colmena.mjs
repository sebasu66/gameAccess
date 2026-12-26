/**
 * Colmena: los géneros como hexágonos. Se entra a un género, se ven sus juegos y se vuelve; con zoom solo donde se toca.
 * No se toca ningún juego (así no se lanza nada).
 */
export async function open(page) {
  await page.getByRole("button", { name: "Jugar", exact: true }).first().click();
  await page.waitForTimeout(1500);
  await page.locator('button.ga-rail-item[aria-label="Colmena"]').click();
  await page.waitForTimeout(6000);
}

// Los hexágonos son botones dentro del SVG; el riel tiene otros con el mismo nombre (la colección «Carreras»).
const genre = name => ({ css: `svg button[aria-label="${name}"]` });
const full = { cam: { zoom: 1, ms: 1000 } };

/** Entra a un género: acerca al hexágono, lo toca, muestra sus juegos y vuelve. */
const visit = (name, watch) => [
  { cam: { target: genre(name), zoom: 1.6, ms: 1000 } },
  { tap: { target: genre(name) } },
  full,
  { wait: watch },
  { press: "Escape" },          // «Volver · Esc»: se ve cómo la colmena se cierra
  { wait: 1400 },
  { wait: 1200 },
];

export const steps = [
  { wait: 1500 },
  { say: "Tus géneros, como una colmena.", ms: 2800 },
  { say: "Tocá uno…", ms: 300 },
  ...visit("Lucha", 3800),
  { say: "…y aparecen sus juegos.", ms: 300 },
  ...visit("Carreras", 3800),
  ...visit("Acción", 3800),
  { say: "Volvés y elegís otro.", ms: 300 },
  ...visit("Deportes", 3800),
  { say: "", ms: 600 },
];
