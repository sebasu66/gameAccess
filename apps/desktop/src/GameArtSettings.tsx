import { useState } from "react";
import { GaButton } from "./components/ga/Buttons";
import { useI18n } from "./i18n";
import { GRID_KEY_EVENT, gridForget, gridSaveKey, useGridState } from "./steamGridArt";
import "./game-art-settings.css";

/**
 * Configuración › Apariencia: la clave de SteamGridDB (vault/SteamGridDB.md).
 *
 * Es opcional y viene apagado. Con una clave puesta, los juegos muestran el arte **cuadrado** de ahí, que es el que
 * mejor le va a la colmena; sin ella, siguen con el de Steam y no cambia nada.
 *
 * **La clave es de cada jugador, y eso no es un capricho**: los términos de SteamGridDB limitan el servicio al uso
 * personal y no comercial, así que no podemos poner una nuestra. Se saca gratis en las preferencias de su sitio.
 */
export default function GameArtSettings() {
  const { t } = useI18n();
  const state = useGridState();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);

  const save = async () => {
    setBusy(true); setBad(false);
    try { await gridSaveKey(key); setKey(""); window.dispatchEvent(new Event(GRID_KEY_EVENT)); }
    catch { setBad(true); }
    finally { setBusy(false); }
  };
  const forget = async () => {
    setBusy(true);
    try { await gridForget(); window.dispatchEvent(new Event(GRID_KEY_EVENT)); } finally { setBusy(false); }
  };

  return <section className="ga-art-settings">
    <h3>{t("artGridTitle")}</h3>
    <p>{t("artGridLead")}</p>
    <p className="ga-hint">{t("artGridOwnKey")}</p>
    {state.connected
      ? <div className="ga-art-settings-row">
          <span className="ga-art-settings-on">{t("artGridOn", { ending: state.ending })}</span>
          <GaButton size="tall" disabled={busy} onClick={forget}>{t("artGridForget")}</GaButton>
        </div>
      : <div className="ga-art-settings-row">
          <input type="password" className="ga-field" value={key} spellCheck={false} autoComplete="off"
            placeholder={t("artGridPlaceholder")} aria-label={t("artGridTitle")}
            onChange={event => { setKey(event.target.value); setBad(false); }} />
          <GaButton variant="primary" size="tall" disabled={busy || key.trim().length < 16} onClick={save}>{t("artGridSave")}</GaButton>
        </div>}
    {bad ? <p className="ga-art-settings-bad">{t("artGridBad")}</p> : null}
  </section>;
}
