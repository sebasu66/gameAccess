import { Check, X } from "lucide-react";
import { useI18n } from "../../i18n";
import "./yes-no.css";

/**
 * The answer to a question of the companion (docs/GUI_DESIGN.md §4.63, Seba 2026-12-07): always these two small floating
 * buttons, the same words and signs everywhere. `question` names the pair for who cannot see it.
 */
export default function GaYesNo({ question, onYes, onNo }: { question: string; onYes: () => void; onNo: () => void }) {
  const { t } = useI18n();
  return <div className="ga-yes-no" role="group" aria-label={question}>
    <button type="button" className="ga-answer is-yes" onClick={onYes}><Check size={14} aria-hidden="true" />{t("answerYes")}</button>
    <button type="button" className="ga-answer is-no" onClick={onNo}><X size={14} aria-hidden="true" />{t("answerNo")}</button>
  </div>;
}
