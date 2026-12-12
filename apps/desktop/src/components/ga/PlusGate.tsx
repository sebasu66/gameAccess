/**
 * Lo que pide PLUS no saca al jugador de donde está (Seba, 2026-11-30): sale este diálogo chico sobre el humo, que lo
 * explica y deja ir a ver los planes o seguir como estaba. Esc, «Cancelar» o un clic afuera: no pasa nada.
 *
 * `askForPlus()` lo pide desde cualquier lado; `PlusGate` se monta una vez y es quien lo dibuja.
 */
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useI18n } from "../../i18n";
import { GaButton } from "./Buttons";
import { GaSmoke } from "./GaSmoke";
import "./plus-gate.css";

const ASK_PLUS_EVENT = "gameaccess:ask-plus";
export const askForPlus = (): void => { window.dispatchEvent(new Event(ASK_PLUS_EVENT)); };

export default function PlusGate({ onSeePlans }: { onSeePlans: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(ASK_PLUS_EVENT, show);
    return () => window.removeEventListener(ASK_PLUS_EVENT, show);
  }, []);
  if (!open) return null;
  const close = () => setOpen(false);
  return <GaSmoke className="ga-plus-gate is-card" label={t("plusGateTitle")} onClose={close}>
    <div className="ga-stack">
      <h2 className="ga-heading">{t("plusGateTitle")}</h2>
      <p>{t("plusGateText")}</p>
      <div className="ga-actions">
        <GaButton variant="primary" data-autofocus icon={<Sparkles size={16} aria-hidden="true" />} onClick={() => { close(); onSeePlans(); }}>{t("plusGateSee")}</GaButton>
        <GaButton onClick={close}>{t("noticeCancel")}</GaButton>
      </div>
    </div>
  </GaSmoke>;
}
