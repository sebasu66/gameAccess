/**
 * Perfil de gustos (solo lectura: no se toca ningún dato del perfil): el radar, lo que te gusta y lo que no, y de dónde sale.
 * Arranca ya en la pantalla, porque el video de la Tienda termina entrando acá.
 */
export async function open(page) {
  await page.locator('button.ga-rail-item[aria-label="Explorar"]').click({ timeout: 10000 });
  await page.waitForTimeout(1200);
  await page.locator('button.ga-rail-item[aria-label="Perfil de gustos"]').click({ timeout: 10000 });
  await page.waitForTimeout(5000);
}

const label = text => ({ css: "svg text", text });
const more = text => ({ css: 'svg text[role="button"]', text });
const source = title => ({ css: "button .ga-source-title", text: title });

export const steps = [
  { wait: 1500 },
  { say: "Tu perfil resume lo que te gusta y lo que preferís evitar.", ms: 3500 },
  { say: "Cada eje del círculo es un tipo de juego: hacia afuera, afinidad.", ms: 300 },
  { hover: label("exploración") },
  { wait: 1800 },
  { hover: label("acción") },
  { wait: 1800 },
  { hover: label("casual") },
  { wait: 1800 },
  { say: "A los lados, los juegos que marcaste: a la izquierda los que te gustan, a la derecha los que no.", ms: 300 },
  { hover: more("+23 más") },
  { wait: 2200 },
  { hover: more("+8 más") },
  { wait: 2200 },
  { say: "Y abajo ves de dónde sale todo.", ms: 300 },
  { scroll: { dy: 700, steps: 18, gap: 70 } },
  { wait: 1200 },
  { hover: source("Likes y dislikes") },
  { wait: 1800 },
  { hover: source("Biblioteca") },
  { wait: 1800 },
  { hover: source("Historial de partidas") },
  { wait: 1800 },
  { hover: source("Tus textos") },
  { wait: 2200 },
  { say: "", ms: 600 },
];
