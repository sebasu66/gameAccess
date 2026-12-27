/**
 * El MCP online es de PLUS y se apoya en la **cuenta** del jugador (Seba, 2026-12-05). El relay no le cree a la app: le pregunta al servidor
 * de cuentas (apps/api, `GET /accounts/me`) con la sesión de la cuenta y solo sigue si contesta `plus_active: true` o `trial_active: true` (la prueba gratis de la instalación donde se inició sesión). Una cuenta sin PLUS ni prueba, una
 * sesión cerrada o vencida, o ninguna cuenta, no pasan.
 */
export interface Proof { account: string }

export async function isPlus(apiUrl: string, proof: Proof): Promise<boolean> {
  if (!proof.account || proof.account.length > 400) return false;
  try {
    const answer = await fetch(`${apiUrl}/accounts/me`, { headers: { authorization: `Bearer ${proof.account}`, "cache-control": "no-store" }, signal: AbortSignal.timeout(8000) });
    if (!answer.ok) return false;
    const me = await answer.json() as { plus_active?: boolean; trial_active?: boolean };
    return me.plus_active === true || me.trial_active === true;
  } catch { return false; }
}

/** How long a «yes» holds without the app proving it again (the app sends a new proof every 30 minutes while it is open). */
export const PLUS_HOLD_SECONDS = 3600;
export const NOT_PLUS_MESSAGE = "Game Access MCP online is part of PLUS and needs the player signed in to their Game Access account. Ask them to sign in and activate PLUS in the app.";
