/**
 * Juegos nuevos: una hoja de calendario por día con los juegos que llegaron para instalar.
 * No se toca «Jugar ahora» ni nada que instale o lance.
 */
export async function open(page) {
  await page.getByRole("button", { name: "Explorar", exact: true }).first().click();
  await page.waitForTimeout(1500);
  await page.locator('button.ga-rail-item[aria-label="Juegos nuevos"]').click();
  await page.waitForTimeout(6000);
}

const VER = { role: "button", name: /^Ver los \d+$/ };
const full = { cam: { zoom: 1, ms: 1000 } };

export const steps = [
  { wait: 1500 },
  { say: "Cada día que llegan juegos, una hoja de calendario.", ms: 3200 },
  { cam: { at: { x: .3, y: .5 }, zoom: 1.5, ms: 1100 } },
  { wait: 2500 },
  { say: "Abrí la fila y mirá todos.", ms: 300 },
  { cam: { target: VER, zoom: 1.8, ms: 1000 } },
  { tap: { target: VER } },
  full,
  { wait: 4500 },
  { scroll: { dy: 700 } },
  { wait: 3000 },
  { press: "Escape" },
  { wait: 1500 },
  { say: "", ms: 600 },
];
