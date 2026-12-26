import { ChevronDown, ChevronUp, X } from "lucide-react";
import { GaButton } from "./components/ga/Buttons";
import { GaRankList } from "./components/ga/Props";
import { cardGenres, withCardGenres, type GameCard } from "./gameCard";
import { useI18n } from "./i18n";
import { deckGenres, genreLabel } from "./libraryGenres";

/**
 * The game's genres in the card editor (Seba, 2026-12-10): a game has several, in order of how much they apply. The
 * first is the main one (its deck and dial); all of them count for the filters and the hive. Until the player changes
 * something they are the store's.
 */
export default function GameGenresField({ card, store, disabled, onChange }: { card: GameCard; store: readonly string[]; disabled?: boolean; onChange: (card: GameCard) => void }) {
  const { t } = useI18n();
  const own = cardGenres(card);
  const genres = own.length ? own : [...store];
  const set = (next: readonly string[]) => { if (!disabled) onChange(withCardGenres(card, next)); };
  const move = (from: number, to: number) => { const next = [...genres]; next.splice(to, 0, ...next.splice(from, 1)); set(next); };
  return <div className="ga-group" role="group" aria-label={t("cardGenres")}>
    <span className="ga-label">{t("cardGenres")}</span>
    {genres.length ? <GaRankList items={genres.map((id, at) => ({ id, label: genreLabel(id), note: at === 0 ? t("cardGenreMain") : undefined,
      actions: [
        { icon: <ChevronUp aria-hidden="true" />, label: t("cardGenreUp", { genre: genreLabel(id) }), disabled: disabled || at === 0, run: () => move(at, at - 1) },
        { icon: <ChevronDown aria-hidden="true" />, label: t("cardGenreDown", { genre: genreLabel(id) }), disabled: disabled || at === genres.length - 1, run: () => move(at, at + 1) },
        { icon: <X aria-hidden="true" />, label: t("cardGenreRemove", { genre: genreLabel(id) }), disabled: disabled || genres.length === 1, run: () => set(genres.filter(other => other !== id)) },
      ] }))} /> : <p className="ga-hint">{t("cardGenreNone")}</p>}
    <label className="ga-path-control"><span>{t("cardGenreAdd")}</span>
      <select value="" disabled={disabled} onChange={event => { if (event.target.value) set([...genres, event.target.value]); }}>
        <option value="">{t("cardGenrePick")}</option>
        {deckGenres().filter(id => !genres.includes(id)).map(id => <option key={id} value={id}>{genreLabel(id)}</option>)}
      </select></label>
    {own.length ? <div className="ga-actions"><GaButton disabled={disabled} onClick={() => set([])}>{t("cardGenreReset")}</GaButton></div> : null}
    <p className="ga-hint">{t("cardGenresHint")}</p>
  </div>;
}
