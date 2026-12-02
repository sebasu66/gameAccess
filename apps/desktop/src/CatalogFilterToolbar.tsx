import { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowUpDown, EyeOff, Hexagon, LayoutGrid, Layers, Rows3, Sparkles, Star, X } from "lucide-react";
import { setLibraryGridPrefs, useLibraryGridPrefs } from "./libraryGridPrefs";
import type { LibraryLayout } from "./librarySections";
import FilledIcon from "./FilledIcon";
import { activeFilterTags, setCriterionState, type FilterTagGroup } from "./LibraryFilterDialog";
import { usePluginReady } from "./usePluginReady";
import { withoutSourceFilters } from "./librarySearch";
import { type LibrarySearchFilters } from "./librarySearch";
import type { CatalogGame } from "./types";
import { useI18n } from "./i18n";
import { GaIconButton } from "./components/ga/Buttons";
import { setPersonalOrder, unlockCelebrated, usePersonalOrder } from "./personalOrder";
import { setAiSearchMode, useAiSearch } from "./aiSuggestions";
import { setHideOwned, useHideOwned } from "./hideOwned";
import { OPEN_PREMIUM_EVENT } from "./PremiumEntry";
import { gsap, motionOk } from "./motion/gsap";
import { playUnlockChime } from "./uiSounds";

/**
 * The "personalized order" switch (personalOrder.ts). Unavailable until the taste profile is ready, with a tooltip
 * saying why; the moment it becomes available it swells, glows and chimes, so the player notices it.
 */
function PersonalOrderSwitch() {
  const { t } = useI18n();
  const { on, ready, percent, unlocked } = usePersonalOrder();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!unlocked || !button.current) return;
    const element = button.current;
    // The thumb that completes the profile is usually given in a game's detail: celebrate once it is closed.
    let timer = 0;
    const celebrate = () => {
      if (document.querySelector(".ga-detail-overlay")) { timer = window.setTimeout(celebrate, 300); return; }
      timer = window.setTimeout(() => {
        unlockCelebrated();
        playUnlockChime();
        element.classList.add("is-unlocked");
        const done = () => element.classList.remove("is-unlocked");
        if (!motionOk()) { window.setTimeout(done, 2400); return; }
        gsap.timeline({ onComplete: done })
          .to(element, { scale: 1.35, duration: .22, ease: "back.out(3)" })
          .to(element, { scale: .92, duration: .16, ease: "power2.in" })
          .to(element, { scale: 1.12, duration: .18, ease: "power2.out" })
          .to(element, { scale: 1, duration: .5, ease: "elastic.out(1, .4)", clearProps: "transform" })
          .to({}, { duration: 1.4 });
      }, 450);
    };
    celebrate();
    return () => window.clearTimeout(timer);
  }, [unlocked]);
  const label = t("personalOrderLabel");
  const tip = !ready ? t("personalOrderLocked", { percent }) : on ? t("personalOrderOn") : t("personalOrderOff");
  return <button ref={button} type="button" className={`ga-cube ga-personal-order${on && ready ? " is-on" : ""}`} aria-pressed={on && ready} aria-disabled={!ready} aria-label={`${label}. ${tip}`}
    onClick={() => { if (ready) setPersonalOrder(!on); }}><Sparkles size={18} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{label}</span></button>;
}

/**
 * AI search on or off (aiSuggestions.useAiSearch). A Plus feature: on Base or the free mode the button stays, disabled,
 * and hovering or focusing it shows a tooltip with a link to the same dialog as the frame's PLUS button.
 */
export function AiSearchSwitch() {
  const { t } = useI18n();
  const ai = useAiSearch();
  const tipId = useId();
  const label = t("aiSearchLabel");
  if (!ai.plus) return <span className="ga-ai-gate">
    <button type="button" className="ga-cube ga-personal-order" aria-disabled="true" aria-label={label} aria-describedby={tipId}><Sparkles size={18} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{label}</span></button>
    <span id={tipId} role="tooltip" className="ga-ai-gate-tip">
      <span>{t("aiSearchPlusOnly")}</span>
      <button type="button" className="ga-ai-gate-link" onClick={() => window.dispatchEvent(new Event(OPEN_PREMIUM_EVENT))}>{t("aiSearchGetPlus")}</button>
    </span>
  </span>;
  const tip = t(ai.on ? "aiSearchOn" : "aiSearchOff");
  return <button type="button" className={`ga-cube ga-personal-order${ai.on ? " is-on" : ""}`} aria-pressed={ai.on} aria-label={`${label}. ${tip}`}
    onClick={() => setAiSearchMode(!ai.on)}><Sparkles size={18} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{label}</span></button>;
}

/** The store's switch to leave out the games the player already has (hideOwned.ts). */
export function HideOwnedSwitch() {
  const { t } = useI18n();
  const on = useHideOwned();
  const label = t("hideOwnedLabel");
  const tip = t(on ? "hideOwnedOn" : "hideOwnedOff");
  return <button type="button" className={`ga-cube ga-personal-order${on ? " is-on" : ""}`} aria-pressed={on} aria-label={`${label}. ${tip}`}
    onClick={() => setHideOwned(!on)}><EyeOff size={18} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{label}</span></button>;
}

/**
 * How Play draws the list (Seba, 2026-11-19): the usual grid or one deck per genre. It was a submode of the
 * navigation tree, and it is what any table calls its list or grid view, so it belongs in this bar.
 */
export function LayoutSwitch({ layout, onChange }: { layout: LibraryLayout; onChange: (layout: LibraryLayout) => void }) {
  const { t } = useI18n();
  const choices = [{ id: "grid" as const, label: t("viewGrid"), icon: <LayoutGrid size={18} aria-hidden="true" /> },
    { id: "decks" as const, label: t("viewDecks"), icon: <Layers size={18} aria-hidden="true" /> },
    // La colmena: los juegos por género en un panal que se extiende (library-hive/, Seba 2026-11-22).
    { id: "colmena" as const, label: t("viewHive"), icon: <Hexagon size={18} aria-hidden="true" /> }];
  return <div className="ga-view-switch" role="group" aria-label={t("viewLayoutAria")}>{choices.map(choice =>
    <button key={choice.id} type="button" className={`ga-cube${layout === choice.id ? " is-on" : ""}`} aria-pressed={layout === choice.id}
      aria-label={choice.label} onClick={() => onChange(choice.id)}>{choice.icon}<span className="ga-rail-tip" aria-hidden="true">{choice.label}</span></button>)}</div>;
}

/**
 * Play's favourites filter (Seba, 2026-11-19): only the games with a thumbs up. It was a submode of the navigation
 * tree, and it is a filter of this grid, so it sits in this bar with the order and the other filters.
 */
export function FavoritesSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useI18n();
  const label = t("navFavorites");
  const tip = t(on ? "favoritesOnlyOn" : "favoritesOnlyOff");
  return <button type="button" className={`ga-cube ga-personal-order${on ? " is-on" : ""}`} aria-pressed={on} aria-label={`${label}. ${tip}`}
    onClick={() => onChange(!on)}><Star size={18} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{label}</span></button>;
}

/**
 * Group the grid by genre (Seba, 2026-12-02): one row per genre, with a line of light over it. It is a way of ordering
 * the content, so it is a button of this bar and not an option of the pencil, which edits how the grid looks.
 */
export function GroupByGenreSwitch() {
  const { t } = useI18n();
  const prefs = useLibraryGridPrefs();
  const on = prefs.group === "genre";
  const label = t("gridGroupGenre");
  return <button type="button" className={`ga-cube ga-personal-order${on ? " is-on" : ""}`} aria-pressed={on} aria-label={`${label}. ${t(on ? "gridGroupGenreOn" : "gridGroupGenreOff")}`}
    onClick={() => setLibraryGridPrefs({ ...prefs, group: on ? "none" : "genre" })}><Rows3 size={18} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{label}</span></button>;
}

/**
 * The filter bar above the catalog grid: which filters are active, how to remove
 * one, the sort control, and how many games the active filters are hiding.
 *
 * Kept out of the catalog panel because that component already carries the grid,
 * the virtual window and the context menu, and this is the one part of it that
 * is only about describing the current filter state.
 */
export default function CatalogFilterToolbar({ games, query, filters, sortOptions, selectedSortLabel, catalogSort, onSortChange, onFiltersChange, onOpenFilters, trailing, discovery = true }: {
  games: CatalogGame[];
  query: string;
  filters: LibrarySearchFilters;
  /** The order criteria of the grid on show: the catalog's, or Play's own (librarySections.LIBRARY_ORDERS). */
  sortOptions: { id: string; label: string }[];
  selectedSortLabel: string;
  catalogSort: string;
  onSortChange: (sort: string) => void;
  onFiltersChange: (filters: LibrarySearchFilters) => void;
  onOpenFilters: () => void;
  trailing?: ReactNode;
  /** The personalised order is for finding games to get: only the catalog has it, Play (what is installed) does not. */
  discovery?: boolean;
}) {
  const { t } = useI18n();
  // Source criteria count only while a source plugin is ready (they do not apply without one).
  const pluginReady = usePluginReady();
  const active = activeFilterTags(pluginReady === false ? withoutSourceFilters(filters) : filters);
  const clearCriterion = (group: FilterTagGroup, value: string) => {
    if (group === "rating") {
      onFiltersChange({ ...filters, minReviewScore: undefined });
    } else if (group === "reviews") {
      onFiltersChange({ ...filters, minReviewCount: undefined });
    } else if (group === "age") {
      onFiltersChange({ ...filters, maxAgeDays: undefined });
    } else {
      onFiltersChange(setCriterionState(filters, group, value, "off"));
    }
  };
  return (
    <div className="library-catalog-filter-actions">
      <GaIconButton tip className="ga-filter-open" aria-haspopup="dialog" icon={<FilledIcon name="genres" />} label={t("uiFiltros")} badge={active.length} onClick={onOpenFilters} />
      <div className="ga-filter-tags" aria-label={t("uiFiltrosActivos")}>
        {active.length ? active.map(tag => <span key={`${tag.group}:${tag.value}`} className="ga-filter-tag">
          <button type="button" onClick={onOpenFilters}>{tag.label}</button>
          <button type="button" aria-label={t("removeFilterAria", { label: tag.label })} onClick={() => clearCriterion(tag.group, tag.value)}><X size={13} /></button>
        </span>) : <span className="ga-filter-any">{t("uiTodos")}</span>}
      </div>
      <span className="ga-footer-divider" aria-hidden="true" />
      <details className="library-sort-dropdown">
        <summary className="ga-cube" aria-label={t("sortByAria", { label: selectedSortLabel })}><ArrowUpDown size={19} aria-hidden="true" /><span className="ga-rail-tip" aria-hidden="true">{selectedSortLabel}</span></summary>
        <div className="library-sort-menu" role="group" aria-label={t("uiCriterioDeOrden")}>
          {sortOptions.map(option => <button key={option.id} type="button" aria-pressed={catalogSort === option.id} onClick={event => { onSortChange(option.id); event.currentTarget.closest("details")?.removeAttribute("open"); }}>{option.label}</button>)}
        </div>
      </details>
      {discovery ? <PersonalOrderSwitch /> : null}
      {trailing}
    </div>
  );
}
