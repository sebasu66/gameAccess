/**
 * Una frase de «todavía no hay nada» con su enlace a Configuración › General › Control por IA. El texto va con un
 * marcador en el lugar del enlace; acá se parte y el marcador se cambia por el botón.
 */
import { useI18n } from "../../i18n";
import { goToSettingsTab } from "../../navigation/goToSection";
import "./ai-connect-text.css";

const MARK = "\uE000";

export function AiConnectText({ textKey }: { textKey: "smartSearchEmpty" | "aiSuggestEmpty" }) {
  const { t } = useI18n();
  const [before, after] = t(textKey, { connect: MARK }).split(MARK);
  return <>
    {before}
    <button type="button" className="ga-hint-link" onClick={() => goToSettingsTab("general", "mcp")}>{t("aiConnectLink")}</button>
    {after}
  </>;
}
