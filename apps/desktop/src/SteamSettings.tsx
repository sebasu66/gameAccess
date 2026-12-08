import { useEffect, useState } from "react";
import { GaButton } from "./components/ga/Buttons";
import { GaSettingRow } from "./components/ga/SettingsTable";
import { Checkbox } from "./components/ui/checkbox";
import { useI18n } from "./i18n";
import { saveSteamSettings, steamStatus, type SteamSettings as Settings, type SteamStatus } from "./steamLibrary";
import { openSection } from "./gameArea";
import { selectNavigationSection, selectNavigationTab } from "./navigation/navigationSelection";
import { guideChosen, guideState, restartSteamForGuide, setGuideForGameAccess } from "./steamGuide";

/** Settings › Steam: the Steam client Game Access found and how it is used. The accounts, whose libraries Game Access
 *  shows whole, are in Library › Manager › Accounts (AccountLibraries.tsx). */
export default function SteamSettings() {
  const { t } = useI18n();
  const native = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  const [status, setStatus] = useState<SteamStatus | null>(null);
  const [error, setError] = useState("");
  const load = () => steamStatus().then(setStatus).catch(failure => setError(String(failure)));
  useEffect(() => { if (native) void load(); }, [native]);

  const save = async (values: Partial<Settings>) => {
    setError("");
    try {
      const settings = await saveSteamSettings(values);
      setStatus(current => current ? { ...current, settings } : current);
      return true;
    } catch (failure) { setError(String(failure instanceof Error ? failure.message : failure)); return false; }
  };
  const openAccounts = () => { selectNavigationSection("manage", "inventory"); selectNavigationTab("manage", "inventory", "accounts"); openSection("manager"); };

  // The controller's Xbox button: Game Access's big picture instead of Steam's (steamGuide.ts, steam_guide.rs).
  const [guide, setGuide] = useState(guideChosen);
  const [guideNote, setGuideNote] = useState("");
  const changeGuide = async (on: boolean) => {
    setGuide(on); setError(""); setGuideNote("");
    try {
      const outcome = await setGuideForGameAccess(on);
      setGuideNote(outcome === "steam_running" ? t(on ? "steamGuideCloseSteam" : "steamGuideCloseSteamBack") : on ? t("steamGuideDone") : "");
    } catch (failure) { setError(String(failure instanceof Error ? failure.message : failure)); }
  };
  // On by default, so the pending step has to show without the player touching the option.
  useEffect(() => { if (guide && native) void guideState().then(state => { if (state.found && state.focus_pending && state.steam_running) setGuideNote(t("steamGuideCloseSteam")); }).catch(() => undefined); }, []);
  const [restarting, setRestarting] = useState(false);
  const restartSteam = async () => {
    setRestarting(true); setError(""); setGuideNote("");
    try { await restartSteamForGuide(); setGuideNote(t("steamGuideDone")); }
    catch (failure) { const said = String(failure); setGuideNote(said === "game_running" ? t("steamGuideGameRunning") : said === "steam_slow" ? t("steamGuideSlow") : said); }
    finally { setRestarting(false); }
  };
  const toggle = (id: string, label: string, hint: string, checked: boolean, name: "switch_accounts") => (
    <GaSettingRow label={label} htmlFor={id} hint={hint}>
      <Checkbox id={id} tabIndex={-1} disabled={!status?.found} checked={checked} onCheckedChange={value => void save({ [name]: value === true })} />
    </GaSettingRow>
  );

  if (!native) return <section><GaSettingRow label={t("steamTitle")} hint={t("steamDesktopOnly")} /></section>;
  const settings = status?.settings;
  return (
    <section className="ga-steam-settings">
      {!status ? <GaSettingRow label={t("steamTitle")} hint={error || t("steamLoading")} /> : !status.found ? <GaSettingRow label={t("steamTitle")} hint={t("steamNotFound")} /> : <>
        <GaSettingRow label={t("steamTitle")} hint={t("steamFound", { path: status.path, games: status.installed_count, libraries: status.libraries.length })} />
        {toggle("ga-steam-switch", t("steamSwitch"), t("steamSwitchHint"), settings?.switch_accounts ?? true, "switch_accounts")}
        <GaSettingRow label={t("steamGuide")} htmlFor="ga-steam-guide" hint={<>{t("steamGuideHint")}{guideNote ? <span role="status" className="ga-status">{guideNote}</span> : null}</>}>
          {guide && guideNote && guideNote !== t("steamGuideDone") ? <GaButton variant="primary" disabled={restarting} onClick={() => void restartSteam()}>{t(restarting ? "steamGuideRestarting" : "steamGuideRestart")}</GaButton> : null}
          <Checkbox id="ga-steam-guide" tabIndex={-1} checked={guide} onCheckedChange={value => void changeGuide(value === true)} />
        </GaSettingRow>
        <GaSettingRow label={t("navAccounts")} hint={t("steamAccountsMoved", { count: status.accounts.length })}>
          <GaButton variant="primary" onClick={openAccounts}>{t("steamOpenAccounts")}</GaButton>
        </GaSettingRow>
      </>}
      {error && status ? <p className="ga-settings-error m-0 text-sm" role="alert">{error}</p> : null}
    </section>
  );
}
