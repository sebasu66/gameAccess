import { useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { GaButton, GaIconButton } from "../../components/ga/Buttons";
import { useI18n } from "../../i18n";
import { genreConceptIds, genreLabel, offeredGenres } from "../../libraryGenres";
import { libraryMembership } from "../../libraryMembership";
import SteamCover from "../../SteamCover";
import type { CatalogGame } from "../../types";
import { useGameText } from "../CollectionRace";
import { gameKey } from "../collections";
import { assignStripe, RACE_BARS, RACE_TONES, raceLook, raceStripes, type RaceSlot, type RaceTemplate } from "../raceTemplate";
import { DEFAULT_TEMPLATE } from "../templates";
import PictureChoices from "./PictureChoices";

/**
 * Las franjas: primero la categoría (un género), que filtra la lista; después, franja por franja, qué juego va. El
 * logo y la descripción salen del juego; la imagen también, y se puede cambiar por otra.
 */
export default function StripesTab({ race, games, stripe, onStripe, onRace }: {
  race: RaceTemplate; games: readonly CatalogGame[]; stripe: number; onStripe: (place: number) => void; onRace: (next: RaceTemplate) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const library = useSyncExternalStore(libraryMembership.subscribe, libraryMembership.getGames, libraryMembership.getGames);
  const offered = offeredGenres([...library, ...games].flatMap(game => game.genres ?? []));
  const genre = race.genre;
  const genres = genre && !offered.includes(genre) ? [genre, ...offered] : offered;
  const stripes = raceStripes(race);
  const place = Math.min(stripe, stripes.length - 1);
  const key = stripes[place];
  const game = key === null ? undefined : games.find(item => gameKey(item) === key);
  const wanted = query.trim().toLocaleLowerCase();
  // Cualquier juego puede ir en cualquier barra: el género solo ayuda a acortar la lista.
  const list = games.filter(item => (!genre || genreConceptIds(item.genres).includes(genre)) && item.name.toLocaleLowerCase().includes(wanted));
  const look = key === null ? undefined : raceLook(race, key, place);
  const slot = key === null ? undefined : race.games?.[key];
  const found = useGameText(game);
  const saveSlot = (change: RaceSlot) => { if (key !== null) onRace({ ...race, games: { ...race.games, [key]: { ...slot, ...change } } }); };
  const swap = (to: number) => {
    const next = [...stripes];
    [next[place], next[to]] = [next[to], next[place]];
    onRace({ ...race, stripes: [...next, ...(race.stripes ?? []).slice(next.length)] });
    onStripe(to);
  };

  return <>
    <label className="ga-path-control">
      <span>{t("studioGenre")}</span>
      <select value={genre ?? ""} onChange={event => onRace({ ...race, genre: event.target.value || undefined })}>
        <option value="">{t("studioGenrePick")}</option>
        {genres.map(item => <option key={item} value={item}>{genreLabel(item)}</option>)}
      </select>
    </label>

    <div className="ga-col-edit-group" role="group" aria-label={t("studioBars")}>
      <span className="ga-col-edit-head">{t("studioBars")}</span>
      <div className="ga-col-edit-choices">
        {RACE_BARS.map(count => <button key={count} type="button" className="ga-col-edit-choice" aria-pressed={stripes.length === count}
          onClick={() => { onRace({ ...race, bars: count }); onStripe(Math.min(place, count - 1)); }}>{count}</button>)}
      </div>
    </div>

    <div className="ga-col-edit-group" role="group" aria-label={t("studioTabStripes")}>
      <span className="ga-col-edit-head">{t("studioStripe", { n: place + 1 })} · {game?.name ?? t("studioStripeEmpty")}</span>
      <div className="ga-col-edit-choices">
        {stripes.map((item, index) => <button key={index} type="button" className="ga-col-edit-choice ga-studio-tab" data-empty={item === null || undefined}
          aria-pressed={index === place} aria-label={t("studioStripe", { n: index + 1 })} onClick={() => onStripe(index)}>{index + 1}</button>)}
        <GaIconButton icon={<ChevronLeft size={16} />} label={t("studioMoveLeft")} disabled={place === 0} onClick={() => swap(place - 1)} />
        <GaIconButton icon={<ChevronRight size={16} />} label={t("studioMoveRight")} disabled={place === stripes.length - 1} onClick={() => swap(place + 1)} />
        <GaIconButton icon={<X size={16} />} label={t("studioClearStripe")} disabled={key === null} onClick={() => onRace(assignStripe(race, place, null))} />
      </div>
    </div>

    <div className="ga-col-edit-group">
      <label className="ga-path-control">
        <span>{t("studioPickGame")}</span>
        <input type="search" value={query} placeholder={t("studioSearch")} onChange={event => setQuery(event.target.value)} />
      </label>
      {!list.length ? <p className="ga-hint">{t("studioNoGames")}</p> : <ul className="ga-studio-games">
        {list.map(item => {
          const at = stripes.indexOf(gameKey(item));
          return <li key={item.id}>
            <button type="button" className="ga-studio-game" aria-pressed={at === place} onClick={() => onRace(assignStripe(race, place, gameKey(item)))}>
              <span className="ga-studio-cover"><SteamCover game={item} /></span>
              <span className="ga-studio-game-name">{item.name}</span>
              {at >= 0 ? <span className="ga-studio-game-at">{t("studioInStripe", { n: at + 1 })}</span> : null}
            </button>
          </li>;
        })}
      </ul>}
      <p className="ga-hint">{t("studioInstalledOnly")}</p>
    </div>

    {look && game ? <>
      <PictureChoices label={t("studioArt")} set={DEFAULT_TEMPLATE.gallery} kind="juegos" value={look.art}
        none={{ label: t("studioArtGame"), pressed: !look.art }} onPick={art => saveSlot({ art })} />
      <div className="ga-col-edit-group" role="group" aria-label={t("studioTone")}>
        <span className="ga-col-edit-head">{t("studioTone")}</span>
        <div className="ga-col-edit-choices">
          {RACE_TONES.map((tone, index) => <button key={tone} type="button" className="ga-col-edit-choice ga-race-swatch" data-tone={tone}
            aria-pressed={look.tone === tone} aria-label={t("studioToneN", { n: index + 1 })} onClick={() => saveSlot({ tone })} />)}
        </div>
      </div>
      <label className="ga-path-control">
        <span>{t("studioNumber")}</span>
        <input type="text" maxLength={3} value={slot?.number ?? ""} placeholder={look.number} onChange={event => saveSlot({ number: event.target.value || undefined })} />
      </label>
      <label className="ga-path-control">
        <span>{t("studioText")}</span>
        <textarea rows={3} maxLength={400} value={slot?.text ?? ""} placeholder={found} onChange={event => saveSlot({ text: event.target.value || undefined })} />
      </label>
      <p className="ga-hint">{t("studioTextHint")}</p>
    </> : key !== null ? <div className="ga-actions"><p className="ga-status is-warn">{t("studioNotInstalled")}</p>
      <GaButton onClick={() => onRace(assignStripe(race, place, null))}>{t("studioClearStripe")}</GaButton></div> : null}
  </>;
}
