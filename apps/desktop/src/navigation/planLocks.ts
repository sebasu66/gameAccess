/**
 * What the BASE plan does not include (vault/Rediseño de navegación.md §5.12, «PLUS dice “Todo lo de BASE, más:”»):
 * AI-assisted search, suggestions from the player's profile and history, the MCP connector, and parental control
 * (kid mode is PLUS, kidMode.ts `usePlus`). In BASE those
 * sections and submodes keep their usual look with a padlock that says «Disponible en PLUS»; a click opens
 * Game Access › Suscripción.
 */
/**
 * Las **secciones** con candado. Control parental volvió acá: con el árbol por verbos es una sección de
 * Configuración y no un modo (navigationTree.ts, Seba 2026-11-26). Crear una colección y asignarle juegos también es
 * PLUS (vault/Colecciones.md); mirar una ya creada, no.
 */
export const PLUS_SECTIONS: readonly string[] = ["smartSearch", "aiSuggestions", "parental", "collections"];
/** Ya no hay modos con candado: el candado vive en la sección. */
export const PLUS_MODES: readonly string[] = [];
export const modeLocked = (plus: boolean, mode: string) => !plus && PLUS_MODES.includes(mode);
/**
 * Los **submodos** con candado. Sin PLUS no hay cuenta: no se guarda nada más que que el jugador se conectó
 * (Seba, 2026-11-11), y el perfil de gustos es una pestaña de las sugerencias, no una sección.
 */
export const PLUS_TABS: Readonly<Record<string, readonly string[]>> = {
  general: ["mcp"], subscription: ["account"], aiSuggestions: ["tasteProfile"],
};

/** Whether a section, or one of its submodes, is locked for a player without PLUS. */
export function planLocked(plus: boolean, section: string, tab?: string): boolean {
  if (plus) return false;
  return tab === undefined ? PLUS_SECTIONS.includes(section) : PLUS_TABS[section]?.includes(tab) ?? false;
}
