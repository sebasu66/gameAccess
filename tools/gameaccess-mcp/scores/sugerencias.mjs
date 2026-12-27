/**
 * Tu IA por voz: desde el perfil de gustos, la persona le habla a su IA (por el teléfono) y la app va respondiendo:
 * se abre Búsqueda smart con los juegos, sigue la charla y se abre Sugerencias IA con el análisis de seis diapositivas.
 * Hay que correrlo con --plano --sin-recarga, con los juegos ya mostrados por la IA (show_games) y la sugerencia ya publicada (suggest_games).
 */
export async function open(page) {
  await page.locator('button.ga-rail-item[aria-label="Explorar"]').click({ timeout: 10000 });
  await page.waitForTimeout(1200);
  await page.locator('button.ga-rail-item[aria-label="Perfil de gustos"]').click({ timeout: 10000 });
  await page.waitForTimeout(4500);
}

const rail = label => ({ css: `button.ga-rail-item[aria-label="${label}"]` });
const NEXT = { css: ".ga-slides-nav > button:nth-of-type(2)" };

export const steps = [
  { wait: 1500 },
  { phone: true },
  { chat: { who: "me", text: "Hola Claude, \u00bfpod\u00e9s buscarme juegos? De RPG, estrategia, t\u00e1cticos, m\u00e1s bien indie y que no tenga ya en mi biblioteca. Mejor si se pueden jugar en cooperativo online.", hold: 1200 } },
  { chat: { who: "ia", text: "S\u00ed, dejame ver tu perfil primero.", hold: 1800 } },
  { chat: { who: "ia", text: "Aj\u00e1, ya veo\u2026 Un segundo.", hold: 2600 } },
  { chat: { who: "ia", text: "Listo: encontr\u00e9 6 juegos que te pueden gustar seg\u00fan tu perfil. Te los muestro ac\u00e1, en B\u00fasqueda smart.", hold: 1500 } },
  { tap: { target: rail("Explorar") } },
  { wait: 900 },
  { tap: { target: rail("B\u00fasqueda smart") } },
  { wait: 5500 },
  { chat: { who: "ia", text: "\u00bfQu\u00e9 te parece alguno?", hold: 1500 } },
  { chat: { who: "me", text: "Me llam\u00f3 la atenci\u00f3n Sunderfolk. \u00bfPod\u00e9s hacerme un an\u00e1lisis m\u00e1s a fondo de ese juego?", hold: 1200 } },
  { chat: { who: "ia", text: "S\u00ed, ahora te hago un an\u00e1lisis completo: una sugerencia.", hold: 3500 } },
  { tap: { target: rail("Sugerencias IA") } },
  { wait: 6500 },
  { chat: { who: "ia", text: "Listo. Son seis diapositivas: por qu\u00e9 encaja con vos, c\u00f3mo se juega, c\u00f3mo se compara con lo que jugaste, qu\u00e9 dicen cr\u00edticos y jugadores, y mi veredicto.", hold: 2000 } },
  { phone: false },
  { wait: 1500 },
  { say: "1 \u00b7 De qu\u00e9 trata", ms: 3500 },
  { tap: { target: NEXT } }, { wait: 800 },
  { say: "2 \u00b7 Por qu\u00e9 encaja con vos", ms: 3800 },
  { tap: { target: NEXT } }, { wait: 800 },
  { say: "3 \u00b7 C\u00f3mo se juega", ms: 3800 },
  { tap: { target: NEXT } }, { wait: 800 },
  { say: "4 \u00b7 Si ven\u00eds de tus juegos", ms: 3800 },
  { tap: { target: NEXT } }, { wait: 800 },
  { say: "5 \u00b7 Qu\u00e9 dicen cr\u00edticos y jugadores", ms: 3800 },
  { tap: { target: NEXT } }, { wait: 800 },
  { say: "6 \u00b7 El veredicto", ms: 4200 },
  { say: "", ms: 600 },
];
