/**
 * The detail of Manager › Games (Seba, 2026-11-19; docs/GUI_DESIGN.md §4.49).
 *
 * The first column of the screen: the game's card art on top, its figures under it, then its properties —language and
 * launch, which BASE includes, and personalization, which is PLUS (DigitalGameOptions with `layout="panel"`)— and last
 * its activity log. It shows the **last row the player picked**; with several rows ticked, a line on top says how many
 * and the properties are still the last one's, so one game is always what is being read.
 *
 * It replaces the row that unfolded (§4.20b): the log lives here, so the grid is only a list.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { heroArt } from "../activity/activityFeed";
import { AlertTriangle } from "lucide-react";
import { EyeSlash } from "@phosphor-icons/react";
import DigitalGameOptions from "../DigitalGameOptions";
import SteamCover from "../SteamCover";
import type { CatalogGame as CatalogGameType } from "../types";
import { GaButton } from "../components/ga/Buttons";
import type { RowAction } from "./RowExpand";
import { ArtworkFallback } from "../GameArt";
import { digitalProcessManager, type LibraryGame } from "../catalog/DigitalProcessManager";
import { isHiddenGame, useGameCards } from "../gameCard";
import OwnArt from "../gameImages";
import { useI18n } from "../i18n";
import { libraryDemo } from "../libraryScan";
import { localizeGameLog } from "../logText";
import { isSteamOwned } from "../steamLibrary";
import { uiDemo } from "../devDemo/uiDemo";
import type { CatalogGame } from "../types";
import type { LibraryCopy } from "./copy";
import { formatBytes } from "./format";

/** The game's log, as the unfolded row used to show it (gameaccess-log.txt: import, install, each Play, each freeze). */
function GameLog({ game, c }: { game: LibraryGame; c: LibraryCopy }) {
  const [text, setText] = useState<string | null>(null);
  const { locale } = useI18n();
  useEffect(() => {
    let live = true;
    // A folder not yet identified (no AppID) has no game log the launcher can find.
    if (game.app_id == null) { setText(""); return; }
    if (libraryDemo() || uiDemo()) { setText("2026-10-12 21:04:11 | importado | carpeta adaptada al estándar actual\n2026-10-12 21:04:12 | analisis | estado=ready; ejecutable=Game/game.exe"); return; }
    void digitalProcessManager.gameLog({ id: game.app_id, app_id: game.app_id, name: game.name } as CatalogGame)
      .then(result => { if (live) setText(result.log ?? ""); }).catch(() => { if (live) setText(""); });
    return () => { live = false; };
  }, [game.app_id, game.name]);
  const lines = localizeGameLog(text ?? "", locale).split("\n").filter(line => line.trim());
  return <div className="lm-history" tabIndex={-1}>
    {text === null ? <p>{c.working}</p> : !lines.length ? <p>{c.noHistory}</p> : lines.map((line, index) => <p key={index}>{line}</p>)}
  </div>;
}

/**
 * La imagen del juego en esta columna: **la apaisada**, no la carta.
 *
 * La columna del detalle es angosta (Seba, 2026-11-19), y una carta vertical ahí se ve como una tira: o se recorta
 * casi entera o se achica hasta no leerse. Steam trae las dos; acá va la horizontal, que es la que entra. Si el juego
 * no la tiene, cae en la carta de siempre.
 */
/**
 * El arte del juego, **la imagen ancha** (Seba, 2026-11-28): la apaisada grande que publica Steam
 * (`library_hero.jpg`, 1920 × 620), que es la que está hecha para ponerse de fondo detrás de algo. La del
 * catálogo (`header.jpg`, 460 × 215) trae el título quemado y queda de reserva.
 *
 * El lugar lo guarda la caja (`.lm-detail-art`, con su proporción fija), así que la ficha no pega un salto
 * cuando la imagen termina de bajar ni se encoge cuando el juego no tiene ninguna.
 */
function DetailArt({ game, name }: { game: CatalogGameType; name: string }) {
  const appId = game.app_id ?? null;
  const wide = game.hero_image ?? (appId ? heroArt(appId) : null) ?? game.header_image ?? game.capsule_image ?? null;
  const steam = wide ? <img className="lm-detail-wide" src={wide} alt="" draggable={false} />
    : game.app_id || game.id ? <SteamCover game={game} /> : <ArtworkFallback name={name} />;
  // La del jugador manda sobre la de Steam (gameCard.ts).
  return <OwnArt game={game} slot="banner" className="lm-detail-wide" fallback={steam} />;
}

export default function GameDetail({ game, member, catalogGame, c, picked, actions, help }: {
  game?: LibraryGame; catalogGame?: CatalogGame; c: LibraryCopy;
  /** A game of the library with no folder yet: it has its art, its name and its two actions, and nothing to edit. */ member?: CatalogGame;
  /** How many rows are ticked: more than one, and the detail says so before showing the last one picked. */ picked: number;
  /** What this one game offers (GameLibraryManager.gameActions): the grid no longer draws them. */ actions: RowAction[];
  /** The game needs the player: this takes the place of its usual buttons and warnings. */ help?: ReactNode;
}) {
  const { t } = useI18n();
  const cards = useGameCards();
  const log = useRef<HTMLDivElement>(null);
  const id = game?.app_id ?? null;
  useEffect(() => { log.current?.scrollTo({ top: 0 }); }, [id]);
  if (!game) return <aside className="lm-detail-pane" aria-label={t("lmDetailAria")}>
    {member ? <>
      <div className="lm-detail-top">
        <div className="lm-detail-art"><DetailArt game={member} name={member.name} /></div>
        <header className="lm-detail-head"><h3 className="ga-heading lm-detail-name" title={member.name}>{member.name}</h3></header>
      </div>
      <p className="ga-hint">{t("lmNoFilesHint")}</p>
      <DetailActions actions={actions.filter(action => action.tone !== "danger")} />
      <DetailActions actions={actions.filter(action => action.tone === "danger")} className="lm-detail-risky" />
    </> : <p className="lm-empty">{t("lmDetailNone")}</p>}
  </aside>;
  const asCatalog = catalogGame ?? ({ id: id ?? 0, app_id: id, name: game.name } as CatalogGame);
  const hidden = id != null && isHiddenGame({ app_id: id, id }, cards);
  return <aside className="lm-detail-pane" aria-label={t("lmDetailAria")}>
    {picked > 1 ? <p className="lm-detail-many" role="status">{t("lmDetailMany", { count: picked })}</p> : null}
    {/* The art fills the detail's width, edge to edge, and the name sits under it. Both stay put while the rest scrolls. */}
    <div className="lm-detail-top">
      <div className="lm-detail-art"><DetailArt game={asCatalog} name={game.name} /></div>
      <header className="lm-detail-head">
        <h3 className="ga-heading lm-detail-name" title={game.name}>{game.name}</h3>
        {hidden ? <p className="lm-detail-state"><span className="lm-status" title={c.hiddenInPlayTip}><EyeSlash />{c.hiddenInPlay}</span></p> : null}
      </header>
    </div>
    {help ?? <DetailActions actions={actions.filter(action => action.tone !== "danger")} />}
    {!help && game.issues.length && (!game.unfinished || game.stalled) ? <div className="lm-needs"><b>{c.whatNeeds}</b>
      <ul>{game.issues.map(issue => <li key={issue.code}><AlertTriangle /><span>{issue.message}{issue.bytes ? <em>({formatBytes(issue.bytes)})</em> : null}</span></li>)}</ul></div> : null}
    <DigitalGameOptions key={id ?? game.name} game={asCatalog} layout="panel" cardOnly={!runnable(game)}
      extra={[{ id: "history", label: c.historyTitle, content: <div ref={log}><GameLog game={game} c={c} /></div> }]} />
    <DetailActions actions={actions.filter(action => action.tone === "danger")} className="lm-detail-risky" />
  </aside>;
}

/*
 * The game's own actions as buttons (Seba, 2026-11-19): what it offers goes **under its name**, and what cannot be
 * undone --uninstall it, delete it from disk, take it out of the library-- goes at the **very end** of the detail,
 * after its properties: up there it cut the view in two, and those are also done to several games at once from the
 * grid's selection, which keeps them.
 */
function DetailActions({ actions, className }: { actions: RowAction[]; className?: string }) {
  if (!actions.length) return null;
  return <div className={className ? `lm-detail-actions ${className}` : "lm-detail-actions"}>
    {actions.map(action => <GaButton key={action.label} variant={action.tone === "accent" ? "primary" : action.tone === "danger" ? "danger" : "secondary"}
      icon={action.icon} disabled={action.disabled} title={action.label} onClick={action.onClick}>{action.label.split(":")[0]}</GaButton>)}
  </div>;
}

/** The same rule as the grid's menu: language and launch only for a game whose files Game Access runs. */
const runnable = (game: LibraryGame) => game.app_id != null && !isSteamOwned(game) && !game.partial && game.frozen !== "deep";
