import { useSyncExternalStore } from "react";
import { ACTIVATION_CHANGED_EVENT, getActivationTier, getRegularAccess } from "./activation";
import { useI18n } from "./i18n";
import { onTrial, trialDaysLeft } from "./trial";

const subscribe = (listener: () => void) => {
  window.addEventListener(ACTIVATION_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ACTIVATION_CHANGED_EVENT, listener);
};

/** El plan que está puesto en esta PC, con lo que se sepa de su llave: lo mismo para «Mi cuenta» y «Suscripción». */
export function usePlanStatus() {
  const { t, locale } = useI18n();
  const tier = useSyncExternalStore(subscribe, getActivationTier, () => null);
  const access = useSyncExternalStore(subscribe, getRegularAccess, () => null);
  const days = useSyncExternalStore(subscribe, () => trialDaysLeft(), () => 0);
  const trial = days > 0 && onTrial();
  const paid = tier === "plus" && !trial;
  const until = paid && access?.expires_at ? new Date(access.expires_at).toLocaleDateString(locale) : "";
  return {
    /** Con las funciones PLUS abiertas: pagas o de prueba. */
    plus: paid || trial,
    trial,
    trialDays: trial ? days : 0,
    text: trial ? t("pcPlusTrial", { n: days }) : paid ? (until ? t("pcPlusUntil", { date: until }) : t("pcPlus")) : t("pcBase"),
    /** Solo el final de la llave: alcanza para reconocerla sin dejarla a la vista. */
    keyEnd: paid && access?.key ? access.key.slice(-4) : "",
  };
}
