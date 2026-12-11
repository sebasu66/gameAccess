import { ACTIVATION_CHANGED_EVENT, getActivationTier, getInstallationId } from "./activation";
import { boundedFetch, getApiBaseUrl } from "./settings";

/**
 * La **prueba gratis de PLUS** (Seba, 2026-12-10): 14 días por instalación de Windows, llevados por el servidor
 * (apps/api/app/trials.py). Abre todas las funciones PLUS **menos la descarga acelerada**, que tiene costo: eso sigue
 * preguntando por el plan pago (`getActivationTier() === "plus"`); lo demás pregunta `hasPlusFeatures()`.
 */
const SAVED = "gameaccess:trial";
const DAY_MS = 86_400_000;

function savedEnd(): number {
  try { return Number(localStorage.getItem(SAVED)) || 0; } catch { return 0; }
}
let end = savedEnd();

/** Días que le quedan a la prueba, contando el de hoy; 0 si no empezó o ya terminó. */
export function trialDaysLeft(now = Date.now()): number {
  return end > now ? Math.ceil((end - now) / DAY_MS) : 0;
}

/** Con la prueba en marcha y sin PLUS pago. */
export const onTrial = () => getActivationTier() !== "plus" && trialDaysLeft() > 0;

/** Si las funciones PLUS están abiertas: por el plan pago o por la prueba. */
export const hasPlusFeatures = () => getActivationTier() === "plus" || trialDaysLeft() > 0;

/**
 * Le pregunta al servidor por la prueba de esta instalación (la primera vez, la empieza). Sin servidor queda lo último
 * que se supo. Devuelve si hubo respuesta.
 */
export async function refreshTrial(): Promise<boolean> {
  try {
    const base = await getApiBaseUrl();
    if (!base) return false;
    const response = await boundedFetch(fetch)(`${base}/activation/trial`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ installation_id: await getInstallationId() }),
      cache: "no-store",
    });
    if (!response.ok) return false;
    const { seconds_left } = await response.json() as { seconds_left?: number };
    if (typeof seconds_left !== "number" || !Number.isFinite(seconds_left)) return false;
    // Contado desde el reloj de esta PC: una fecha mal puesta no la alarga ni la corta.
    end = seconds_left > 0 ? Date.now() + seconds_left * 1000 : 0;
    try { localStorage.setItem(SAVED, String(end)); } catch { /* se vuelve a preguntar al abrir */ }
    window.dispatchEvent(new Event(ACTIVATION_CHANGED_EVENT));
    return true;
  } catch { return false; }
}
