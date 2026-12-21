import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import PlayModePills from "./components/ga/PlayModePills";
import GaCrumbNote from "./components/ga/CrumbNote";
import { GaSlideDeck, type GaReportSlide } from "./components/ga/SlideDeck";
import { SheetScore, steamGameLogo } from "./DetailSheet";
import { useI18n } from "./i18n";
import type { LibraryFeatureKey } from "./libraryCapabilities";
import { genreIcon, genreLabel } from "./libraryGenres";
import { cornerOf, dialOf } from "./collections/jukebox/jukeboxHeroes";
import type { McpArticle, McpVoice } from "./mcpSuggestions";

/**
 * Un informe de la IA como presentación de seis slides (Seba, 2026-12-15). La plantilla es fija: las mismas seis páginas,
 * siempre en el mismo orden, con la misma letra y el mismo aspecto; la IA solo manda el contenido (suggest_games,
 * mcp/discoverTools.ts, con el largo de cada texto) y una captura por página.
 *  1 Portada: título, bajada y apertura; sobre el borde de la imagen, en collage, la edad y cómo se juega (solo, cooperativo…).
 *  2 Por qué vos: el texto y la tabla de los juegos del jugador con los que se parece (horas o Me gusta, qué comparten).
 *  3 Cómo se juega: una situación de juego; los íconos de sus géneros.
 *  4 Si venís de…: las comparaciones con sus juegos, la más cercana primero.
 *  5 Lo que se dice: la recepción; la valoración de Steam y las notas de la crítica.
 *  6 Veredicto y «antes de empezar», con Me gusta / No me gusta; el radar de afinidad agrupado, el del perfil de gustos.
 * Sin título de página: la línea «Sugerencia personalizada · Creada el… · el juego» va en la fila del camino
 * (CrumbNote.tsx) y cada panel lleva arriba el logo del juego; los géneros, las notas y el radar van al pie del panel. Las
 * citas de reseñas van sobre el reflejo, debajo de la captura y con su misma perspectiva, una por página: el panel
 * teñido de verde (a favor) o rojo (en contra), con el pulgar grande de marca de agua.
 * Los informes de la plantilla anterior se ven con lo que traen (game, world, quotes, good, bad).
 */
/** Uno de tus juegos en la página 2, ya resuelto por quien arma el informe: el ícono de Steam, el nombre, tus horas o tu
 * Me gusta, y lo que comparte con el sugerido (lo único que escribe la IA, junto con cuál es). */
export interface YourGameRow { key: string; name: string; icon?: string; hours?: number; liked?: boolean; shares: string }

export interface ReportDeckData {
  name: string;
  /** Tus juegos (página 2), con su ícono, nombre, horas y Me gusta. */
  yourGames?: YourGameRow[];
  appId?: number | null;
  /** Los datos del informe en la línea de arriba del panel, junto a «Sugerencia personalizada»: cuándo se hizo, si es nuevo. */
  meta?: string;
  /** La sugerencia es nueva (todavía no se vio): su portada se arma en vivo. */
  fresh?: boolean;
  /** El porqué en una o dos frases. */
  why?: string;
  article: McpArticle;
  good?: string | string[];
  bad?: string | string[];
  pictures: string[];
  /** Los géneros del juego (ids de concepto, libraryGenres.ts). */
  genres: string[];
  /** Cómo se juega según Steam: los modos que tiene (libraryCapabilities.ts). */
  modes: LibraryFeatureKey[];
  /** La edad de Steam, si la IA no mandó la clasificación. */
  requiredAge?: number | null;
  score?: number | null;
  scoreCount?: number | null;
  radar?: ReactNode;
  /** Me gusta, No me gusta y Ver ficha: van junto a la navegación, visibles en todas las páginas. */
  answer?: ReactNode;
  /** Los enlaces (la tienda, la web): en el veredicto. */
  links?: ReactNode;
  tools?: ReactNode;
  /** Sin logo de Steam (los ejemplos): una imagen propia, o el nombre. */
  logo?: ReactNode;
}

const paragraphs = (text?: string) => (text ?? "").split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
const keepBrandTogether = (text: string) => text.replace(/\bGame[ \t]+Access\b/gi, name => name.replace(/[ \t]+/, "\u00a0"));
const Text = ({ text }: { text?: string | string[] }) => Array.isArray(text)
  ? <ul className="ga-stack">{text.map(item => <li key={item}>{keepBrandTogether(item)}</li>)}</ul>
  : <>{paragraphs(text).map((part, index) => <p key={index}>{keepBrandTogether(part)}</p>)}</>;
const has = (text?: string | string[]) => Array.isArray(text) ? text.length > 0 : paragraphs(text).length > 0;

/** La clasificación por edad como una placa del collage: el sistema arriba y la edad grande. */
function AgePlate({ age }: { age: string }) {
  const { t } = useI18n();
  const match = /^\s*([A-Za-zÀ-ÿ.]+)?\s*\+?\s*([0-9]{1,2}\+?|[A-Z]{1,4})\s*$/.exec(age);
  const system = match?.[1] ?? t("aiSlideAge");
  const value = match?.[2] ?? age;
  return <li className="ga-slides-genre" aria-label={t("aiSlideAge") + " · " + age}><span className="ga-slides-genre-icon" aria-hidden="true"><b>{value}</b></span><span className="ga-slides-genre-label">{system}</span></li>;
}

/** Una cita de una reseña: el panel teñido del color de Me gusta o No me gusta y el pulgar grande de marca de agua. */
function Voice({ voice }: { voice: McpVoice }) {
  const { t } = useI18n();
  const quoteRef = useRef<HTMLQuoteElement>(null);
  useLayoutEffect(() => {
    const quote = quoteRef.current;
    const stage = quote?.closest<HTMLElement>('.ga-slides[data-layout="report"]');
    const plate = quote?.parentElement;
    if (!quote || !stage || !plate) return;
    const ruler = document.createElement("span");
    ruler.setAttribute("aria-hidden", "true");
    ruler.className = "ga-slides-quote-ruler";
    ruler.textContent = "“" + voice.text + "”";
    plate.append(ruler);
    const fit = () => {
      const style = getComputedStyle(quote);
      ruler.style.font = style.font;
      ruler.style.lineHeight = style.lineHeight;
      ruler.style.letterSpacing = style.letterSpacing;
      ruler.style.inlineSize = "";
      // Leave room for the plate padding before testing whole-word line breaks.
      const max = ruler.offsetWidth - 24;
      const line = Number.parseFloat(style.lineHeight);
      if (max < 40 || !Number.isFinite(line)) return;
      const fits = (width: number) => {
        ruler.style.inlineSize = width + "px";
        return ruler.offsetHeight <= line * 2 + 1 && ruler.scrollWidth <= width + 1;
      };
      let width = max;
      if (fits(max)) {
        let lo = 24, hi = max;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (fits(mid)) hi = mid; else lo = mid + 1;
        }
        // A short quote should stay on one line rather than be split just to make a narrow card.
        ruler.style.inlineSize = "max-content";
        const natural = ruler.offsetWidth;
        width = natural <= max ? natural : Math.min(max, hi + 2);
      }
      plate.style.setProperty("--ga-quote-fitted-width", width + "px");
    };
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    let canceled = false;
    void document.fonts.ready.then(() => { if (!canceled) fit(); });
    fit();
    return () => {
      canceled = true;
      observer.disconnect();
      ruler.remove();
      plate.style.removeProperty("--ga-quote-fitted-width");
    };
  }, [voice.text]);
  return <figure className="ga-slides-voice" data-tone={voice.tone} aria-label={t(voice.tone === "good" ? "aiSlideVoiceGood" : "aiSlideVoiceBad")}>
    <blockquote ref={quoteRef} title={voice.text}>{voice.text}</blockquote>
    {voice.by ? <figcaption>{voice.by}</figcaption> : null}
  </figure>;
}

/** En qué páginas flota cada cita, una por página, en orden: lo que se dice, si venís de…, cómo se juega, la portada. */
const VOICE_PAGES = ["reception", "versus", "play", "cover"];

function ReportGameHeading({ appId, name }: { appId?: number | null; name: string }) {
  const budget = useRef<HTMLSpanElement>(null);
  const [art, setArt] = useState<{ id: number; src: string; aspect: number } | null>(null);
  const [fits, setFits] = useState(false);
  const logo = art?.id === appId ? art : null;

  useEffect(() => {
    if (!appId) return;
    let live = true;
    void steamGameLogo(appId).then(found => {
      if (live) setArt(found !== "none" && found.aspect >= 1.85 ? { id: appId, ...found } : null);
    }).catch(() => { if (live) setArt(null); });
    return () => { live = false; };
  }, [appId]);

  useEffect(() => {
    const box = budget.current;
    if (!box || !logo) return;
    const update = () => {
      const height = box.clientHeight;
      const width = box.clientWidth;
      setFits(height > 0 && width > 0 && Math.min(height, width / logo.aspect) >= Math.max(24, height * 0.55));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [logo]);

  return <span className="ga-slides-game-heading">
    <span ref={budget} className="ga-slides-game-logo-budget" aria-hidden="true" />
    {logo && fits
      ? <img src={logo.src} alt={name} draggable={false} onError={() => setArt(null)} />
      : <span className="ga-slides-game-name">{name}</span>}
  </span>;
}

export default function ReportSlides({ data, className }: { data: ReportDeckData; className?: string }) {
  const { t, localeTag } = useI18n();
  const { article } = data;
  const number = (value: number) => new Intl.NumberFormat(localeTag, { maximumFractionDigits: 1 }).format(value);
  const genres = data.genres.flatMap(id => { const icon = genreIcon(id); return icon ? [{ id, icon, label: genreLabel(id) }] : []; }).slice(0, 3).sort((a, b) => b.label.length - a.label.length);
  const primaryGenre = data.genres[0];
  const coverArt = primaryGenre ? dialOf(primaryGenre) : undefined;
  const coverLandscape = primaryGenre ? cornerOf(primaryGenre) : undefined;
  const modeKeys = new Set(data.modes);
  if (modeKeys.has("shared_split_screen")) modeKeys.add("local_coop");
  const age = article.age || (data.requiredAge ? `+${data.requiredAge}` : undefined);
  // Las citas: las nuevas con su tono; las del informe anterior, a favor.
  const voices: McpVoice[] = article.voices?.length ? article.voices : (article.quotes ?? []).map(text => ({ text, tone: "good" as const }));
  const note = (page: string) => { const voice = voices[VOICE_PAGES.indexOf(page)]; return voice ? <Voice voice={voice} /> : undefined; };
  const yours = data.yourGames ?? [];
  const comparisons = (article.comparisons ?? []).slice(0, 3);

  const cardArt = coverArt || coverLandscape ? <>
    {coverLandscape ? <img className="ga-slides-watermark-landscape" src={coverLandscape} alt="" draggable={false} /> : null}
    {coverArt ? <span className="ga-slides-watermark-emblem" data-genre={primaryGenre}><img src={coverArt} alt={genreLabel(primaryGenre)} draggable={false} /></span> : null}
  </> : undefined;

  const pages: Array<GaReportSlide & { show: boolean }> = [
    { key: "cover", title: article.headline || data.name, show: true, note: note("cover"),
      lead: article.tagline || undefined,
      body: <Text text={article.hook || data.why} />,
      mastheadMeta: <PlayModePills compact has={key => modeKeys.has(key)} />,
      pictureOverlay: age ? <ul className="ga-slides-genres ga-slides-cover-modes" aria-label={t("aiSlideAge")}><AgePlate age={age} /></ul> : undefined },
    { key: "fit", title: t("aiSlideFit"), show: has(article.fit) || has(article.game) || yours.length > 0,
      body: <Text text={article.fit || article.game} />,
      extra: yours.length ? <section className="ga-slides-table" aria-label={t("aiSlideYourGames")}>
        <h3 className="ga-slides-sub">{t("aiSlideYourGames")}</h3>
        <ul>{yours.map(row => <li key={row.key}>
          {row.icon ? <img className="ga-slides-game-icon" src={row.icon} alt="" loading="lazy" draggable={false} /> : <span className="ga-slides-game-icon" aria-hidden="true" />}
          <b>{row.name}</b>
          <span className="ga-slides-hours">{row.hours ? t("aiSlideHours", { hours: number(row.hours) }) : row.liked ? <ThumbsUp aria-label={t("aiSlideLiked")} /> : null}</span>
          <span className="ga-slides-shares">{row.shares}</span>
        </li>)}</ul>
      </section> : undefined },
    { key: "play", title: t("aiMagPlay"), show: has(article.gameplay), body: <Text text={article.gameplay} />, note: note("play"),
      pictureOverlay: genres.length ? <ul className="ga-slides-genres" aria-label={t("aiMagGame")}>{genres.map(genre => <li key={genre.id} className="ga-slides-genre" data-genre={genre.id}>
        <span className="ga-slides-genre-icon" aria-hidden="true"><span className="ga-slides-genre-glyph" style={{ maskImage: `url(${genre.icon})` }} /></span><span className="ga-slides-genre-label">{genre.label}</span></li>)}</ul> : undefined },
    { key: "versus", title: comparisons.length ? t("aiMagVersus", { name: comparisons[0].game }) : t("aiMagYours"), show: comparisons.length > 0,
      body: <>{comparisons.map((item, index) => <div key={item.game} className="ga-slides-block">
        {index ? <h3 className="ga-slides-sub">{item.game}</h3> : null}<Text text={item.text} /></div>)}</>, note: note("versus") },
    { key: "reception", title: t("aiMagReception"), show: has(article.reception) || has(data.good),
      body: <>{has(article.reception) ? <Text text={article.reception} /> : <Text text={data.good} />}</>, note: note("reception"),
      extra: data.score != null || article.scores?.length ? <div className="ga-slides-ratings">
        {data.score != null ? <SheetScore value={Math.round(data.score)} percent source="steam" label={data.scoreCount ? t("detailSheetSteamScoreCount", { count: new Intl.NumberFormat(localeTag).format(data.scoreCount) }) : t("detailSheetSteamScore")} /> : null}
        {article.scores?.length ? <ul className="ga-slides-scores" aria-label={t("aiStudyCritics")}>{article.scores.map(item => <li key={item.source}><b>{item.score}</b><span>{item.source}</span></li>)}</ul> : null}
      </div> : undefined },
    { key: "verdict", title: t("aiMagVerdict"), show: true,
      // Solo el veredicto y el radar: «Antes de empezar» se sacó (Seba, 2026-12-15).
      body: <Text text={article.verdict || data.why} />,
      actions: data.links,
      // El radar flota sobre la imagen, fuera de la columna de texto.
      aside: data.radar ? <div className="ga-slides-radar"><h3 className="ga-slides-sub">{t("aiSlideRadarTitle")}</h3>{data.radar}</div> : undefined },
  ];
  const slides: GaReportSlide[] = pages.filter(page => page.show).map(({ show: _show, ...page }, n) => ({
    ...page,
    cardArt,
    picture: data.pictures.length ? data.pictures[n % data.pictures.length] : undefined,
  }));
  // Qué es y de cuándo, en la fila del camino (Seba, 2026-12-15): «Sugerencia personalizada · Creada el… · el juego».
  return <>
    <GaCrumbNote>{[t("aiReportPersonal"), data.meta, data.name].filter(Boolean).join(" · ")}</GaCrumbNote>
    <GaSlideDeck key={`${data.appId ?? ""}:${data.name}`} className={className} layout="report" slides={slides} label={data.name} tools={data.tools} controls={data.answer} build={data.fresh}
      masthead={{ logo: <ReportGameHeading appId={data.appId} name={data.name} /> }} />
  </>;
}
