import { ACTIVATION_CHANGED_EVENT, getActivationTier, getInstallationId } from "./activation";
import { boundedFetch, getApiBaseUrl } from "./settings";

/**
 * La **prueba gratis de PLUS**: 14 días que empiezan al crear la cuenta (Seba, 2026-12-27), llevados por el servidor
 * (apps/api/app/trials.py). Abre las funciones PLUS, con la descarga acelerada de a una por vez (Seba, 2026-12-27).
 *
 * El mismo pedido devuelve la sesión con la que esta PC le pide descargas al servidor sin PLUS pago: en la prueba
 * acelera una por vez, y en BASE solo entrega lo que el servidor ya tiene guardado (device_access.py).
 */
const SAVED = "gameaccess:trial";
const SESSION = "gameaccess:trial-session";
const DAY_MS = 86_400_000;

/** La sesión de descargas de esta instalación, o null si el servidor todavía no contestó. */
export function downloadSessionToken(): string | null {
  try { return localStorage.getItem(SESSION); } catch { return null; }
}

function savedEnd(): number {
  try { return Number(localStorage.getItem(SAVED)) || 0; } catch { return 0; }
}
let end = savedEnd();

// La prueba de la cuenta (una llave PLUS de 14 días): el resto de la app la ve como PLUS, así que hay que recordarla aparte.
const ACCOUNT_SAVED = "gameaccess:account-trial";
function savedAccountEnd(): number {
  try { return Number(localStorage.getItem(ACCOUNT_SAVED)) || 0; } catch { return 0; }
}
let accountEnd = savedAccountEnd();

/** Lo que dice la cuenta: cuánto le queda a su prueba (0 si no tiene o ya paga). */
export function setAccountTrial(seconds: number): void {
  accountEnd = seconds > 0 ? Date.now() + seconds * 1000 : 0;
  try { localStorage.setItem(ACCOUNT_SAVED, String(accountEnd)); } catch { /* se vuelve a preguntar al abrir */ }
  window.dispatchEvent(new Event(ACTIVATION_CHANGED_EVENT));
}

export const accountTrialDaysLeft = (now = Date.now()) => accountEnd > now ? Math.ceil((accountEnd - now) / DAY_MS) : 0;

/** Días que le quedan a la prueba, contando el de hoy; 0 si no empezó o ya terminó. */
export function trialDaysLeft(now = Date.now()): number {
  const last = Math.max(end, accountEnd);
  return last > now ? Math.ceil((last - now) / DAY_MS) : 0;
}

/** Con la prueba en marcha y sin PLUS pago. */
export const onTrial = () => accountTrialDaysLeft() > 0 || (getActivationTier() !== "plus" && trialDaysLeft() > 0);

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
    const { seconds_left, session_token } = await response.json() as { seconds_left?: number; session_token?: string };
    if (typeof seconds_left !== "number" || !Number.isFinite(seconds_left)) return false;
    // Contado desde el reloj de esta PC: una fecha mal puesta no la alarga ni la corta.
    end = seconds_left > 0 ? Date.now() + seconds_left * 1000 : 0;
    try {
      localStorage.setItem(SAVED, String(end));
      if (session_token) localStorage.setItem(SESSION, session_token);
    } catch { /* se vuelve a preguntar al abrir */ }
    window.dispatchEvent(new Event(ACTIVATION_CHANGED_EVENT));
    return true;
  } catch { return false; }
}
