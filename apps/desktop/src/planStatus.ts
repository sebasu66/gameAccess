import { useSyncExternalStore } from "react";
import { ACTIVATION_CHANGED_EVENT, getActivationTier, getRegularAccess } from "./activation";
import { useI18n } from "./i18n";

const subscribe = (listener: () => void) => {
  window.addEventListener(ACTIVATION_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ACTIVATION_CHANGED_EVENT, listener);
};

/** El plan que está puesto en esta PC, con lo que se sepa de su llave: lo mismo para «Mi cuenta» y «Suscripción». */
export function usePlanStatus() {
  const { t, locale } = useI18n();
  const tier = useSyncExternalStore(subscribe, getActivationTier, () => null);
  const access = useSyncExternalStore(subscribe, getRegularAccess, () => null);
  const plus = tier === "plus";
  const until = plus && access?.expires_at ? new Date(access.expires_at).toLocaleDateString(locale) : "";
  return {
    plus,
    text: plus ? (until ? t("pcPlusUntil", { date: until }) : t("pcPlus")) : t("pcBase"),
    /** Solo el final de la llave: alcanza para reconocerla sin dejarla a la vista. */
    keyEnd: plus && access?.key ? access.key.slice(-4) : "",
  };
}
