import { useCallback, useEffect, useState } from "react";
import { GaButton } from "./components/ga/Buttons";
import { useI18n } from "./i18n";
import AiConnectWizard from "./AiConnectWizard";
import { setAppScreen } from "./appScreen";
import { selectNavigationSection } from "./navigation/navigationSelection";
import { aiDisconnect, aiModels, aiSetModel, aiState, aiTest, aiTestError, type AiModel, type AiState } from "./aiConnection";
import "./ai-settings.css";

/** Settings › AI: whether a free OpenRouter key is connected, "Connect" (the wizard), "Try it", "Disconnect", which
 *  free model answers and the profile (docs/GUI_DESIGN.md §360). */
export default function AiSettings() {
  const { t } = useI18n();
  const [state, setState] = useState<AiState | null>(null);
  const [wizard, setWizard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [models, setModels] = useState<AiModel[] | null>(null);
  const [status, setStatus] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const refresh = useCallback(() => aiState().then(setState).catch(() => undefined), []);
  useEffect(() => { void refresh(); }, [refresh]);

  // The free models come and go, so the list is asked for when the screen opens with a key connected.
  const connected = state?.connected ?? false;
  useEffect(() => {
    if (!connected) return;
    let alive = true;
    void aiModels().then(list => { if (alive) setModels(list); }).catch(() => { if (alive) setModels([]); });
    return () => { alive = false; };
  }, [connected]);

  const tryIt = async () => {
    setBusy(true); setStatus(null);
    try { await aiTest(); setStatus({ tone: "ok", text: t("aiTestOk") }); }
    catch (error) { const kind = aiTestError(error); setStatus({ tone: kind === "limit" ? "warn" : "error", text: t(`aiError_${kind}`) }); }
    finally { setBusy(false); }
  };
  const disconnect = async () => {
    setBusy(true); setStatus(null);
    try { await aiDisconnect(); await refresh(); } finally { setBusy(false); }
  };
  const chooseModel = async (id: string) => {
    const model = models?.find(one => one.id === id);
    if (!model) return;
    setStatus(null);
    try { setState(await aiSetModel(model)); } catch { setStatus({ tone: "error", text: t("aiModelFailed") }); }
  };

  return <section className="ga-ai-settings">
    <p className="ga-hint">{t("aiSettingsHint")}</p>
    {state ? <div className="ga-settings-group ga-ai-settings-card">
      <div className="ga-ai-settings-text">
        <span className="ga-label">{t("aiSettingsTitle")}</span>
        <p role="status" className={`ga-status ${state.connected ? "is-ok" : "is-warn"}`}>{state.connected ? t("aiSettingsOn", { ending: state.ending }) : t("aiSettingsOff")}</p>
      </div>
      <div className="ga-ai-settings-actions">
        {state.connected ? <>
          <GaButton disabled={busy} onClick={() => void tryIt()}>{t("aiTryIt")}</GaButton>
          <GaButton disabled={busy} onClick={() => void disconnect()}>{t("aiDisconnect")}</GaButton>
        </> : <GaButton variant="primary" onClick={() => setWizard(true)}>{t("aiConnect")}</GaButton>}
      </div>
    </div> : null}
    {status ? <p role="status" className={`ga-status is-${status.tone}`}>{status.text}</p> : null}
    {state?.connected ? <div className="ga-group ga-settings-group">
      <label className="ga-label" htmlFor="ga-ai-model">{t("aiModelTitle")}</label>
      <select id="ga-ai-model" className="ga-settings-select" value={state.model} disabled={!models?.length}
        onChange={event => void chooseModel(event.target.value)}>
        {models?.some(model => model.id === state.model) ? null : <option value={state.model}>{state.model}</option>}
        {models?.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
      </select>
      <p className="ga-hint">{models === null ? t("aiModelLoading") : models.length ? t("aiModelHint") : t("aiModelNone")}</p>
    </div> : null}
    {/* El perfil tiene su propia pantalla (TasteProfileScreen.tsx): acá solo se va hasta ella. */}
    <div className="ga-actions"><GaButton onClick={() => { selectNavigationSection("explore", "tasteProfile"); setAppScreen("home"); }}>{t("navTasteProfile")}</GaButton></div>
    {wizard ? <AiConnectWizard onDone={() => { setWizard(false); void refresh(); }} /> : null}
  </section>;
}
