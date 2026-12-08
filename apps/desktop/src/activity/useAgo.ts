import { useI18n } from "../i18n";

/**
 * Cuándo fue, dicho corto: «recién», «hace 10 min», «hace 2 h», y de ahí en más el día y la hora. Lo usan la pila
 * de avisos y el centro de la campanita, que muestran la misma tarjeta.
 */
export function useAgo() {
  const { t, locale } = useI18n();
  const tongue = locale === "es" ? "es-AR" : "en-US";
  return (at: number): string => {
    const minutes = Math.round((Date.now() - at) / 60_000);
    if (minutes < 1) return t("toastNow");
    if (minutes < 60) return t("toastMinutes", { n: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 6) return t("toastHours", { n: hours });
    const day = new Date(at); day.setHours(0, 0, 0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);
    const hour = new Date(at).toLocaleTimeString(tongue, { hour: "2-digit", minute: "2-digit" });
    if (days === 0) return `${t("activityToday")} ${hour}`;
    if (days === 1) return `${t("activityYesterday")} ${hour}`;
    return `${new Date(at).toLocaleDateString(tongue, { day: "numeric", month: "short" })} ${hour}`;
  };
}
