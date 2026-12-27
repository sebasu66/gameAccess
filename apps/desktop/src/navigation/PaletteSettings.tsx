import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { GaButton } from "../components/ga/Buttons";
import { Field } from "../components/ga/SettingControls";
import { useI18n, type TranslationKey } from "../i18n";
import { NAVIGATION, SECONDARY, type NavigationPlaceId } from "./navigationTree";
import {
  APP_SCOPE, DEFAULT_NAV_COLORS, DEFAULT_PALETTE, DETAIL_SCOPE, READY_PALETTES, navColor, paletteFor, playScope,
  savePalette, usePaletteLook, type Gradient, type Palette, type PaletteLook,
} from "./paletteLook";
import "./palette-settings.css";

/**
 * Configuración › Apariencia › Estilo: la paleta (paletteLook.ts, Seba 2026-11-26).
 *
 * Una paleta son dos degradés, el del fondo y el del resalte. Se elige el ámbito arriba —la aplicación, la ficha de
 * juego o cada vista de Jugar— y lo que se toca abajo es el de ese ámbito; el que no tiene propia hereda la de la
 * aplicación. «Aplicar a todo» copia la que estás viendo al ámbito de la aplicación.
 *
 * Abajo, aparte, el color de cada lugar de la barra de navegación: ahí el color no es decoración, dice de qué lugar
 * es cada fila, así que se elige uno por uno y no sale de la paleta.
 */

const PLACES = [...NAVIGATION, ...SECONDARY] as readonly { id: NavigationPlaceId; label: TranslationKey }[];
const PLAY = NAVIGATION.find(mode => mode.id === "play");

/** Los ámbitos que se pueden pintar: la aplicación, la ficha, y cada vista de Jugar. */
const SCOPES: { id: string; label: TranslationKey }[] = [
  { id: APP_SCOPE, label: "paletteScopeApp" },
  { id: DETAIL_SCOPE, label: "paletteScopeDetail" },
  ...(PLAY?.sections ?? []).map(section => ({ id: playScope(section.id), label: section.label })),
];

function GradientField({ label, value, onChange }: { label: string; value: Gradient; onChange: (next: Gradient) => void }) {
  return <Field label={label}>
    <div className="ga-palette-pair">
      <input type="color" value={value.from} onChange={event => onChange({ ...value, from: event.target.value })} aria-label={label} />
      <span className="ga-palette-sample" style={{ background: `linear-gradient(90deg, ${value.from}, ${value.to})` }} aria-hidden="true" />
      <input type="color" value={value.to} onChange={event => onChange({ ...value, to: event.target.value })} aria-label={label} />
    </div>
  </Field>;
}

export default function PaletteSettings({ part = "palette" }: { part?: "palette" | "nav" }) {
  const { t } = useI18n();
  const look = usePaletteLook();
  const [scope, setScope] = useState<string>(APP_SCOPE);
  const chosen = paletteFor(look, scope);

  const write = (next: Partial<PaletteLook>) => savePalette({ ...look, ...next });
  const setPalette = (next: Palette) => write({ scopes: { ...look.scopes, [scope]: next } });

  if (part === "nav") return <section className="ga-palette" aria-label={t("paletteNav")}>
    <div>
      <div className="ga-palette-nav">
        {PLACES.map(place => <label key={place.id} className="ga-palette-nav-item">
          <input type="color" value={navColor(look, place.id)} aria-label={t(place.label)}
            onChange={event => write({ nav: { ...look.nav, [place.id]: event.target.value } })} />
          <span>{t(place.label)}</span>
        </label>)}
      </div>
    </div>
    <div className="ga-palette-actions">
      <GaButton variant="secondary" onClick={() => write({ nav: {} })}><RotateCcw aria-hidden="true" />{t("paletteNavReset")}</GaButton>
    </div>
  </section>;

  return <section className="ga-palette" aria-label={t("paletteTitle")}>
    <Field label={t("paletteScope")}>
      <select value={scope} onChange={event => setScope(event.target.value)}>
        {SCOPES.map(each => <option key={each.id} value={each.id}>{t(each.label)}</option>)}
      </select>
    </Field>

    <Field label={t("paletteReady")}>
      <div className="ga-palette-ready">
        {READY_PALETTES.map(ready => <button key={ready.id} type="button" className="ga-palette-chip"
          aria-label={ready.id} title={ready.id}
          onClick={() => setPalette({ background: ready.background, highlight: ready.highlight })}>
          <span style={{ background: `linear-gradient(135deg, ${ready.background.from}, ${ready.background.to})` }} aria-hidden="true" />
          <span style={{ background: `linear-gradient(135deg, ${ready.highlight.from}, ${ready.highlight.to})` }} aria-hidden="true" />
        </button>)}
      </div>
    </Field>

    <GradientField label={t("paletteBackground")} value={chosen.background} onChange={background => setPalette({ ...chosen, background })} />
    <GradientField label={t("paletteHighlight")} value={chosen.highlight} onChange={highlight => setPalette({ ...chosen, highlight })} />

    <div className="ga-palette-actions">
      {/* Copia la que estás viendo al ámbito de la aplicación: con eso manda en todas las pantallas. */}
      <GaButton onClick={() => write({ scopes: { ...look.scopes, [APP_SCOPE]: chosen } })}>{t("paletteApplyAll")}</GaButton>
      <GaButton variant="secondary" onClick={() => {
        const scopes = { ...look.scopes };
        if (scope === APP_SCOPE) scopes[APP_SCOPE] = DEFAULT_PALETTE; else delete scopes[scope];
        write({ scopes });
      }}><RotateCcw aria-hidden="true" />{t("paletteReset")}</GaButton>
    </div>

  </section>;
}

export { DEFAULT_NAV_COLORS };
