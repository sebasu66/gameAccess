import GaFloat from "../components/ga/FloatPanel";
import { useI18n } from "../i18n";
import "../collections/collection-editor.css";
import type { Adorn } from "./adorn";
import AdornLayers from "./AdornLayers";
import "../components/ga/inspector.css";

/**
 * El panel del adorno: la lista de elementos (de cerca a lejos) y los controles del elegido. Todo se ve al instante en
 * el escenario, donde además cada elemento se arrastra con el mouse.
 */
export default function AdornEditor({ title, adorn, selected, error, onSelect, onChange, onClose }: {
  title: string; adorn: Adorn; selected: string | null; error?: string;
  onSelect: (id: string | null) => void; onChange: (next: Adorn) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  return <GaFloat id="adorn-editor" variant="inspector" title={title} lead={t("adornLead")} onClose={onClose}>
    <AdornLayers adorn={adorn} selected={selected} onSelect={onSelect} onChange={onChange} />
    <div className="ga-adorn-fields">
      <label className="ga-path-control"><span>{t("adornFocus")}</span>
        <input type="range" min={0} max={20} step={1} value={adorn.focus} onChange={event => onChange({ ...adorn, focus: Number(event.target.value) })} />
      </label>
      <label className="ga-path-control"><span>{t("adornFocusDepth")}</span>
        <input type="range" min={0} max={100} step={1} value={adorn.focusDepth} onChange={event => onChange({ ...adorn, focusDepth: Number(event.target.value) })} />
      </label>
    </div>
    {error ? <p className="ga-status is-error" role="alert">{error}</p> : null}
  </GaFloat>;
}
