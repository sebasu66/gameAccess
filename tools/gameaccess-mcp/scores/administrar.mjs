/**
 * Administrar: Discos y espacio, Inventario e Importar (solo el primer paso del asistente; se cierra sin buscar nada).
 * Solo lectura. Se corre con --plano --sin-recarga.
 */
export async function open(page) {
  await page.locator('button.ga-rail-item[aria-label="Explorar"]').click({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.locator('button.ga-rail-item[aria-label="Administrar"]').click({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1200);
}
const rail = label => ({ css: `button.ga-rail-item[aria-label="${label}"]` });
const btn = name => ({ role: "button", name });

export const steps = [
  { wait: 800 },
  { tap: { target: rail("Espacio y compresión") } },
  { wait: 2500 },
  { say: "Discos y espacio: en qué disco está cada juego y cuánto queda libre.", ms: 4000 },
  { hover: { role: "button", name: "LIBERAR UN DISCO…" } }, { wait: 1800 },
  { hover: { role: "button", name: "AUTOCOMPRESIÓN…" } }, { wait: 1800 },
  { scroll: { dy: 600, steps: 16, gap: 70 } }, { wait: 1500 },
  { say: "", ms: 300 },
  { tap: { target: rail("Inventario") } },
  { wait: 3000 },
  { say: "Inventario: todos tus juegos, con su estado, carpeta, tamaño y fuente.", ms: 4000 },
  { hover: { css: "button", text: "Necesita tu ayuda" } }, { wait: 1800 },
  { hover: { css: "button", text: "Comprimidos" } }, { wait: 1800 },
  { say: "", ms: 300 },
  { tap: { target: btn("IMPORTAR JUEGOS") } },
  { wait: 2500 },
  { say: "Importar: elegís dónde buscar y Game Access encuentra tus juegos. Solo lee, no cambia nada.", ms: 4500 },
  { press: "Escape" },
  { wait: 2500 },
  { say: "", ms: 400 },
];
