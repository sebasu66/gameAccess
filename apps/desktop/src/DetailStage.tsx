import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Film,
  Globe,
  Languages,
  LayoutTemplate,
  Maximize2,
  Minimize2,
  Monitor,
  MoreHorizontal,
  Network,
  Play,
  RotateCw,
  ShieldAlert,
  Swords,
  ThumbsDown,
  ThumbsUp,
  User,
  Users,
  X,
} from "lucide-react";
import { loadCooptimusDetails, type CoopDetails } from "./CooptimusDetails";
import { steamGameLogo } from "./DetailSheet";
import JukeboxVideoBar, { VIDEO_OPTIONS, type VideoOptions } from "./collections/jukebox/JukeboxVideoBar";
import GaBreadcrumb from "./components/ga/Breadcrumb";
import { GaPadButton } from "./components/ga/PadButton";
import { normalizeDetailImages } from "./detailMediaSequence";
import {
  extractDetailModes,
  parseAgeRating,
  parseEsEnAvailability,
  sanitizeDetailRichHtml,
  summarizeCooptimus,
  type DetailModeItem,
} from "./detailStageData";
import { demoShots, uiDemo } from "./devDemo/uiDemo";
import { useI18n } from "./i18n";
import { cachedLibraryCover } from "./libraryCoverResolver";
import { genreLabels } from "./libraryGenres";
import { useLibraryEntry } from "./libraryScan";
import { hasTauriRuntime } from "./native";
import { useSharedMediaAudio } from "./sharedMediaAudio";
import { selectSteamTrailer, steamTrailerSource } from "./steamTrailer";
import type { CatalogGame, GameDetails } from "./types";
import { useSelectedGameDetails } from "./useSelectedGameDetails";
import { useSteamTrailer } from "./useSteamTrailer";
import type { FeaturePanelProps } from "./LibraryDetailPanel";
import "./detail-stage.css";

const PAD_INK = { ink: "outlined", halo: true } as const;
const SHOW_COUNT_FROM = 5;
const SHOW_STILL_MS = 8_000;
const MAX_STAGE_THUMBS = 8;

type ExpandedSection = "description" | "coop" | null;

function plainText(value?: string | null): string {
  const stripped = (value ?? "").replace(/<[^>]+>/g, " ");
  const text = typeof DOMParser === "undefined"
    ? stripped
    : new DOMParser().parseFromString(stripped, "text/html").documentElement.textContent ?? stripped;
  return text.replace(/\s+/g, " ").trim();
}

function fallbackStageArt(game: CatalogGame, details: GameDetails | null): string | undefined {
  const appId = game.app_id;
  return [
    details?.steam?.hero_image,
    appId ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg` : undefined,
    details?.steam?.background,
    game.hero_image,
    game.header_image,
    cachedLibraryCover(appId),
    game.capsule_image,
  ].find((url): url is string => typeof url === "string" && Boolean(url.trim()));
}

function modeIcon(key: DetailModeItem["key"]) {
  if (key === "single_player") return User;
  if (key === "local_coop" || key === "local_multiplayer") return Monitor;
  if (key === "coop_lan" || key === "multiplayer_lan") return Network;
  if (key === "pvp") return Swords;
  if (key === "mmo") return Globe;
  return Users;
}

/** Preloads screenshots one by one so thumbnails appear progressively without blocking the UI. */
function useProgressiveShots(urls: readonly string[]): readonly string[] {
  const [ready, setReady] = useState<readonly string[]>([]);
  const key = urls.join("|");
  useEffect(() => {
    let active = true;
    setReady([]);
    if (!urls.length) return;
    if (typeof Image === "undefined") {
      setReady(urls);
      return;
    }
    const pending: HTMLImageElement[] = [];
    void (async () => {
      for (const url of urls) {
        if (!active) return;
        const ok = await new Promise<boolean>(resolve => {
          const img = new Image();
          pending.push(img);
          img.decoding = "async";
          img.onload = () => resolve(Boolean(img.naturalWidth));
          img.onerror = () => resolve(false);
          img.src = url;
          if (img.complete && img.naturalWidth) resolve(true);
        });
        if (!active) return;
        if (ok) setReady(prev => (prev.includes(url) ? prev : [...prev, url]));
      }
    })();
    return () => {
      active = false;
      for (const img of pending) { img.onload = null; img.onerror = null; img.src = ""; }
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return ready;
}

/** Two irregular technological mouldings coherent with Bienvenida's visual language (no interactive strips). */
function StageMouldings() {
  const leftHatch = [8, 12, 16, 20, 24, 28, 32, 36];
  const rightHatch = [60, 64, 68, 72, 76, 80, 84, 88];
  return <>
    <div className="ga-stage-moulding is-left" aria-hidden="true">
      <div className="ga-stage-moulding-fill" />
      <svg className="ga-stage-moulding-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M100 0V11L52 69V100" />
        <path d="M97 0V10.5L49 68.5V100" data-soft="" />
        {leftHatch.map(x => <line key={x} x1={x} y1="90" x2={x} y2="96" />)}
      </svg>
    </div>
    <div className="ga-stage-moulding is-right" aria-hidden="true">
      <div className="ga-stage-moulding-fill" />
      <svg className="ga-stage-moulding-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M32 0V11L0 69V100" />
        <path d="M35 0V11.5L3 69.5V100" data-soft="" />
        {rightHatch.map(x => <line key={x} x1={x} y1="3.5" x2={x} y2="8.5" />)}
      </svg>
    </div>
  </>;
}

export interface DetailStageProps extends FeaturePanelProps {
  onSwitchView: () => void;
  actionsNode: ReactNode;
}

export function DetailStage(props: DetailStageProps) {
  const { t, localeTag } = useI18n();
  const entry = useLibraryEntry(props.game.app_id ?? undefined);

  // Independent, non-blocking data loads: Steam details, Co-Optimus, and real logo.
  const detailState = useSelectedGameDetails({
    selectedGameId: props.game.id,
    localSteamAppId: props.game.app_id,
    knownGame: props.game,
  });
  const details = detailState.details;
  const steam = details?.steam ?? null;

  const [coop, setCoop] = useState<CoopDetails | null>(null);
  useEffect(() => {
    if (props.showcaseMode || !props.game.app_id) { setCoop(null); return; }
    let active = true;
    setCoop(null);
    void loadCooptimusDetails(props.game.app_id, props.game.name).then(value => {
      if (active) setCoop(value?.state === "ready" ? value : null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [props.game.app_id, props.game.name, props.showcaseMode]);

  const [logo, setLogo] = useState<{ src: string; aspect: number } | "none" | null>(null);
  useEffect(() => {
    let active = true;
    setLogo(props.game.app_id ? null : "none");
    if (props.game.app_id) {
      void steamGameLogo(props.game.app_id).then(found => {
        if (active) setLogo(found);
      });
    }
    return () => { active = false; };
  }, [props.game.app_id]);

  // Expandable/compactable containers with mutual compaction.
  const [expanded, setExpanded] = useState<ExpandedSection>(null);
  useEffect(() => { setExpanded(null); }, [props.game.id]);
  const toggleSection = (section: Exclude<ExpandedSection, null>) => {
    setExpanded(current => (current === section ? null : section));
  };

  // Multimedia: Doble dial behaviors (Play, loop / once, game show countdown, independent loading).
  const audio = useSharedMediaAudio();
  const [videoOptions, setVideoOptions] = useState<VideoOptions>(() => ({
    ...VIDEO_OPTIONS,
    muted: audio.muted,
    volume: audio.volume,
  }));
  const changeVideoOptions = (patch: Partial<VideoOptions>) => {
    setVideoOptions(prev => ({ ...prev, ...patch }));
    if (patch.muted !== undefined) audio.setMuted(patch.muted);
    if (patch.volume !== undefined) audio.setVolume(patch.volume);
  };

  const movie = useMemo(() => selectSteamTrailer(steam?.movies), [steam?.movies]);
  const rawTrailer = useMemo(() => steamTrailerSource(movie), [movie]);
  const shotUrls = useMemo(() => {
    const normalized = normalizeDetailImages(steam?.screenshots?.map(s => s.full ?? s.thumbnail) ?? []);
    const list = normalized.length || !uiDemo() ? normalized : demoShots;
    return list.slice(0, MAX_STAGE_THUMBS);
  }, [steam?.screenshots]);
  const readyShots = useProgressiveShots(shotUrls);
  const backdropUrl = useMemo(() => readyShots[0] ?? fallbackStageArt(props.game, details), [readyShots, props.game, details]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaCanvasRef = useRef<HTMLDivElement>(null);
  const [chosenShot, setChosenShot] = useState<string | null>(null);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [videoBroken, setVideoBroken] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [showCountdown, setShowCountdown] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const trailer = videoBroken ? undefined : rawTrailer;

  useEffect(() => {
    setChosenShot(null);
    setVideoLoaded(false);
    setPlaying(false);
    setVideoBroken(false);
    setUserPaused(false);
    setShowCountdown(null);
  }, [props.game.id, rawTrailer]);

  useSteamTrailer(videoRef, trailer, Boolean(trailer), props.game.app_id, () => {
    setVideoBroken(true);
    setPlaying(false);
  });

  const playTrailer = () => {
    const el = videoRef.current;
    if (!el) return;
    setChosenShot(null);
    setPlaying(true);
    setUserPaused(false);
    setShowCountdown(null);
    void el.play().catch(() => {
      el.muted = true;
      changeVideoOptions({ muted: true });
      void el.play().catch(() => setPlaying(false));
    });
  };

  const stopTrailer = () => {
    videoRef.current?.pause();
    setPlaying(false);
    setShowCountdown(null);
    setUserPaused(true);
  };

  const toggleTrailer = () => {
    if (!trailer || !videoLoaded) return;
    if (playing) stopTrailer();
    else playTrailer();
  };

  const handleVideoEnded = () => {
    setPlaying(false);
    if (videoOptions.show) {
      setShowCountdown(SHOW_COUNT_FROM);
    }
    // When loop is off ("una vez") and show is off, playback ends cleanly without forced restart.
  };

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = videoOptions.volume;
    el.muted = videoOptions.muted;
  }, [videoOptions.volume, videoOptions.muted, videoLoaded]);

  // Game show mode: auto-start trailer when loaded.
  useEffect(() => {
    if (videoOptions.show && videoLoaded && trailer && !playing && !userPaused && showCountdown === null) {
      playTrailer();
    }
  }, [videoOptions.show, videoLoaded, trailer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Game show mode: when a game has no trailer, wait SHOW_STILL_MS then start countdown.
  const mediaSettled = !detailState.loading;
  useEffect(() => {
    if (!videoOptions.show || !mediaSettled || trailer || userPaused) return;
    const timer = window.setTimeout(() => setShowCountdown(SHOW_COUNT_FROM), SHOW_STILL_MS);
    return () => window.clearTimeout(timer);
  }, [videoOptions.show, mediaSettled, trailer, userPaused]);

  // Game show countdown tick.
  useEffect(() => {
    if (showCountdown === null) return;
    if (!videoOptions.show) { setShowCountdown(null); return; }
    const timer = window.setTimeout(() => {
      if (showCountdown > 1) {
        setShowCountdown(showCountdown - 1);
      } else if (props.step?.next) {
        setShowCountdown(null);
        props.step.onNext();
      } else {
        setShowCountdown(null);
        if (trailer && videoLoaded) playTrailer();
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [showCountdown, videoOptions.show, props.step, trailer, videoLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    const target = mediaCanvasRef.current;
    if (target?.requestFullscreen) void target.requestFullscreen().catch(() => undefined);
  };

  // Derived data (strictly real data, never fabricated).
  const rated = details ?? props.game;
  const reviewScore = typeof rated.steam_review_score === "number" && Number.isFinite(rated.steam_review_score)
    ? Math.max(0, Math.min(100, Math.round(rated.steam_review_score)))
    : null;
  const reviewTone = reviewScore == null ? "" : reviewScore >= 70 ? "is-good" : reviewScore >= 40 ? "is-mixed" : "is-poor";

  const genres = useMemo(() => genreLabels(steam?.genres ?? props.game.genres), [steam?.genres, props.game.genres]);
  const modes = useMemo(() => extractDetailModes(props.game, details), [props.game, details]);
  const esEn = useMemo(() => parseEsEnAvailability(steam?.supported_languages), [steam?.supported_languages]);
  const ageRating = useMemo(() => parseAgeRating(steam?.required_age ?? props.game.required_age), [steam?.required_age, props.game.required_age]);
  const coopSummary = useMemo(() => summarizeCooptimus(coop), [coop]);

  const developer = steam?.developers?.[0] || props.game.developers?.[0] || "";
  const shortDesc = plainText(steam?.short_description) || plainText(props.game.short_description);
  const richSource = steam?.about_the_game || steam?.detailed_description || steam?.short_description || props.game.short_description || "";
  const sanitizedRich = useMemo(() => sanitizeDetailRichHtml(richSource, true), [richSource]);
  const hasDescription = Boolean(shortDesc || sanitizedRich);

  const activeVisual = chosenShot ?? backdropUrl;
  const esEnText = esEn ? [esEn.es ? "ES" : null, esEn.en ? "EN" : null].filter(Boolean).join(" / ") : null;
  const esEnTitle = esEn
    ? [
        esEn.es ? (esEn.esAudio ? t("detailStageLangEsAudio") : t("detailStageLangEs")) : null,
        esEn.en ? (esEn.enAudio ? t("detailStageLangEnAudio") : t("detailStageLangEn")) : null,
      ].filter(Boolean).join(" · ")
    : undefined;

  const descExpanded = expanded === "description";
  const coopExpanded = expanded === "coop";

  return (
    <article className="ga-stage-detail" data-expanded-section={expanded ?? undefined}>
      {/* Multimedia principal a tamaño máximo, detrás de las dos molduras tecnológicas. */}
      <div ref={mediaCanvasRef} className="ga-stage-media-canvas">
        <div className="ga-stage-ambient" aria-hidden="true">
          {activeVisual ? <img className="is-active" src={activeVisual} alt="" draggable={false} /> : null}
        </div>
        <div className="ga-stage-media-frame" onDoubleClick={toggleFullscreen}>
          {activeVisual ? <img className="is-active" src={activeVisual} alt="" draggable={false} /> : null}
          {trailer ? (
            <video
              key={`${props.game.id}-${trailer}`}
              ref={videoRef}
              data-on={playing ? "true" : undefined}
              muted={videoOptions.muted}
              loop={videoOptions.loop && !videoOptions.show}
              playsInline
              preload="auto"
              tabIndex={-1}
              onCanPlay={() => setVideoLoaded(true)}
              onEnded={handleVideoEnded}
              onError={() => { setVideoBroken(true); setPlaying(false); }}
            />
          ) : null}
        </div>
        {trailer && videoLoaded && !playing ? (
          <button
            type="button"
            className="ga-stage-play-hero"
            aria-label={t("colJukeVideoPlay")}
            title={t("colJukeVideoPlay")}
            onClick={playTrailer}
          >
            <Play size={34} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Dos molduras tecnológicas irregulares (coherentes con Bienvenida, sin secciones interactivas). */}
      <StageMouldings />

      {/* Barra superior: breadcrumb, cambio de vista, refrescar, más opciones y cerrar. */}
      <div className="ga-stage-topbar">
        <GaBreadcrumb
          className="ga-sheet-path"
          label={t("detailSheetPath")}
          trail={[entry ? t("navModeLibrary") : t("navModeCatalog"), ...(genres[0] ? [genres[0]] : [])]}
          current={props.game.name}
        />
        {props.step ? (
          <span className="ga-sheet-position" aria-live="polite">
            {t("detailPosition", { position: props.step.position, total: props.step.total })}
          </span>
        ) : null}
        <div className="ga-stage-topbar-tools">
          <button
            type="button"
            className="ga-stage-view-switch"
            title={t("detailSwitchToClassic")}
            aria-label={t("detailSwitchToClassic")}
            onClick={props.onSwitchView}
          >
            <LayoutTemplate aria-hidden="true" />
          </button>
          {hasTauriRuntime() && props.game.app_id ? (
            <button
              type="button"
              className="ga-steam-refresh"
              title={t("uiActualizarDatosDeSteam")}
              aria-label={t("uiActualizarDatosDeSteam")}
              disabled={!details || detailState.refreshingSteam}
              onClick={() => void detailState.refreshSteam()}
            >
              <RotateCw className={detailState.refreshingSteam ? "is-refreshing" : undefined} aria-hidden="true" />
            </button>
          ) : null}
          {props.onMore ? (
            <button
              type="button"
              className="ga-wide-more"
              aria-label={t("moreOptionsForAria", { name: props.game.name })}
              aria-haspopup="menu"
              aria-expanded={Boolean(props.moreOpen)}
              onClick={event => props.onMore?.(event.currentTarget.getBoundingClientRect())}
            >
              <MoreHorizontal aria-hidden="true" />
            </button>
          ) : null}
          {props.onClose ? (
            <button
              ref={props.closeRef}
              type="button"
              className="ga-wide-close"
              aria-label={t("uiCerrarDetalles")}
              onClick={props.onClose}
            >
              <X aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Logo real grande, anclado a la derecha, con tamaño máximo y proporción conservada. */}
      <header className="ga-stage-logo-anchor">
        <h1 className="ga-stage-logo-title">
          {logo && logo !== "none" ? (
            <img src={logo.src} alt={props.game.name} draggable={false} onError={() => setLogo("none")} />
          ) : logo === null ? (
            <span className="ga-visually-hidden">{props.game.name}</span>
          ) : (
            props.game.name
          )}
        </h1>
        {developer ? <p className="ga-stage-maker">{developer}</p> : null}
      </header>

      {/* Columna izquierda: descripción expandible arriba, Co-Optimus, idiomas/edad y reseñas Steam en el borde. */}
      <aside className="ga-stage-left-dock" aria-label={t("detailTabDetails")}>
        {/* Descripción arriba a la izquierda: hasta ~media ventana expandida, con scroll y tablas anchas legibles. */}
        <section
          className="ga-stage-card is-desc"
          data-expanded={descExpanded ? "true" : undefined}
          data-compacted={coopExpanded ? "true" : undefined}
          aria-label={t("detailSheetDescription")}
        >
          <button
            type="button"
            className="ga-stage-card-head"
            aria-expanded={descExpanded}
            onClick={() => toggleSection("description")}
          >
            <span className="ga-stage-card-head-title">{t("detailSheetDescription")}</span>
            <span className="ga-stage-card-head-action">
              {descExpanded ? t("detailStageReadLess") : t("detailStageReadMore")}
              {descExpanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            </span>
          </button>
          <div className="ga-stage-card-collapse">
            <div className="ga-stage-card-body">
              {descExpanded ? (
                sanitizedRich ? (
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized allowlist HTML with wrapped tables
                  <div className="ga-stage-rich" dangerouslySetInnerHTML={{ __html: sanitizedRich }} />
                ) : (
                  <p className="ga-stage-desc-clamp">
                    {detailState.loading ? t("descriptionLoading") : t("descriptionUnavailable")}
                  </p>
                )
              ) : (
                <p className="ga-stage-desc-clamp">
                  {hasDescription
                    ? (shortDesc || plainText(richSource))
                    : (detailState.loading ? t("descriptionLoading") : t("descriptionUnavailable"))}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Información compacta de Co-Optimus (solo si existe). */}
        {coopSummary ? (
          <section
            className="ga-stage-card is-coop"
            data-expanded={coopExpanded ? "true" : undefined}
            data-compacted={descExpanded ? "true" : undefined}
            aria-label={t("detailTabCoop")}
          >
            <button
              type="button"
              className="ga-stage-card-head"
              aria-expanded={coopExpanded}
              onClick={() => toggleSection("coop")}
            >
              <span className="ga-stage-card-head-title">
                <Users aria-hidden="true" />
                {t("detailTabCoop")}
              </span>
              <span className="ga-stage-card-head-action">
                {coopExpanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
              </span>
            </button>
            <div className="ga-stage-card-collapse">
              <div className="ga-stage-card-body">
                <div className="ga-stage-coop-pills">
                  {coopSummary.players.map(item => (
                    <span key={item.key} className="ga-stage-chip">
                      {item.key === "local"
                        ? t("detailStageCoopLocal", { count: item.max })
                        : item.key === "online"
                        ? t("detailStageCoopOnline", { count: item.max })
                        : item.key === "lan"
                        ? t("detailStageCoopLan", { count: item.max })
                        : t("detailStageCoopCombo", { count: item.max })}
                    </span>
                  ))}
                  {coopSummary.features.map(feat => (
                    <span key={feat} className="ga-stage-chip">
                      {feat === "campaign"
                        ? t("detailStageCoopCampaign")
                        : feat === "modes"
                        ? t("detailStageCoopModes")
                        : feat === "split"
                        ? t("detailStageCoopSplit")
                        : t("detailStageCoopDropIn")}
                    </span>
                  ))}
                </div>
                {coopExpanded && coopSummary.sourceUrl ? (
                  <a
                    className="ga-stage-coop-link"
                    href={coopSummary.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t("detailTabCoop")}
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {/* Pie izquierdo: idiomas ES/EN, clasificación por edad (si existen) y % reseñas Steam en el borde. */}
        <div className="ga-stage-left-foot">
          {esEnText || ageRating ? (
            <div className="ga-stage-meta-badges">
              {esEnText ? (
                <span className="ga-stage-chip" title={esEnTitle}>
                  <Languages aria-hidden="true" />
                  {esEnText}
                </span>
              ) : null}
              {ageRating ? (
                <span className="ga-stage-chip" title={t("detailStageAgeRating")}>
                  <ShieldAlert aria-hidden="true" />
                  {ageRating}
                </span>
              ) : null}
            </div>
          ) : null}

          {reviewScore != null ? (
            <div className={`ga-stage-edge-score ${reviewTone}`}>
              <div className="ga-stage-edge-score-copy">
                <span className="ga-stage-edge-score-label">{t("detailSheetSteamScore")}</span>
                <strong className="ga-stage-edge-score-value">{reviewScore}%</strong>
                {rated.steam_review_count ? (
                  <span className="ga-stage-edge-score-count">
                    {new Intl.NumberFormat(localeTag).format(rated.steam_review_count)}
                  </span>
                ) : null}
              </div>
              <div
                className="ga-stage-edge-meter"
                role="progressbar"
                aria-label={t("uiValoracionDeUsuariosEn")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={reviewScore}
              >
                <i style={{ height: `${reviewScore}%` }} />
              </div>
            </div>
          ) : null}
        </div>
      </aside>

      {/* Columna derecha: miniaturas compactas, proporcionadas (16:9), más grandes al hover. */}
      {readyShots.length > 0 || (trailer && videoLoaded) ? (
        <aside className="ga-stage-right-dock" aria-label={t("uiVideosYCapturas")}>
          <div className="ga-stage-thumbs">
            {trailer && videoLoaded && backdropUrl ? (
              <button
                type="button"
                className="ga-stage-thumb"
                aria-pressed={!chosenShot}
                aria-label={t("uiReproducirTrailer")}
                onClick={playTrailer}
              >
                <img src={backdropUrl} alt="" draggable={false} />
                <span className="ga-stage-thumb-badge">
                  <Film size={11} aria-hidden="true" />
                  {t("mediaTrailerCaption")}
                </span>
              </button>
            ) : null}
            {readyShots.map((url, index) => (
              <button
                key={url}
                type="button"
                className="ga-stage-thumb"
                aria-pressed={chosenShot === url}
                aria-label={t("mediaShotView", { n: index + 1 })}
                onClick={() => {
                  stopTrailer();
                  setChosenShot(current => (current === url ? null : url));
                }}
              >
                <img src={url} alt="" draggable={false} />
              </button>
            ))}
          </div>
        </aside>
      ) : null}

      {/* Cuenta regresiva de Show de juegos (comportamiento Doble dial). */}
      {showCountdown !== null && props.step?.next ? (
        <p className="ga-stage-next-countdown" role="status">
          <b key={showCountdown}>{showCountdown}</b>
          {t("colJukeNext", { game: props.step.next.name })}
        </p>
      ) : null}

      {/* Franja inferior: controles Doble dial + géneros y modos separados + JUGAR grande con Me gusta / No me gusta apilados. */}
      <div className="ga-stage-bottom-dock">
        <div className="ga-stage-media-bar">
          <JukeboxVideoBar
            video={Boolean(trailer && videoLoaded)}
            playing={playing}
            options={videoOptions}
            onOptions={changeVideoOptions}
            onToggle={toggleTrailer}
          />
          <button
            type="button"
            className="ga-stage-chip"
            aria-pressed={fullscreen}
            aria-label={fullscreen ? t("mediaRestore") : t("mediaMaximize")}
            title={fullscreen ? t("mediaRestore") : t("mediaMaximize")}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
          </button>
        </div>

        <div className="ga-stage-bottom-row" data-compacted={descExpanded ? "true" : undefined}>
          <div className="ga-stage-taxonomies">
            {genres.length > 0 ? (
              <section className="ga-stage-group is-genres" aria-label={t("detailStageGenres")}>
                <span className="ga-stage-group-label">{t("detailStageGenres")}</span>
                <div className="ga-stage-chips">
                  {genres.map(genre => (
                    <span key={genre} className="ga-stage-chip is-genre">{genre}</span>
                  ))}
                </div>
              </section>
            ) : null}

            {modes.length > 0 ? (
              <section className="ga-stage-group is-modes" aria-label={t("detailStageModes")}>
                <span className="ga-stage-group-label">{t("detailStageModes")}</span>
                <div className="ga-stage-chips">
                  {modes.map(mode => {
                    const Icon = modeIcon(mode.key);
                    return (
                      <span key={mode.key} className="ga-stage-chip is-mode">
                        <Icon aria-hidden="true" />
                        {t(mode.labelKey)}
                      </span>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </div>

          {/* JUGAR grande + Me gusta y No me gusta más pequeños y apilados a su lado. */}
          <div className="ga-stage-actions">
            <div className="ga-stage-play-slot">{props.actionsNode}</div>
            <div className="ga-stage-votes">
              <GaPadButton
                className="ga-answer-like"
                {...PAD_INK}
                toggle
                lit={props.preference === 1}
                label={t("uiMeGusta")}
                icon={<ThumbsUp fill="currentColor" />}
                onClick={() => props.onPreference(1)}
              />
              <GaPadButton
                className="ga-answer-dislike"
                {...PAD_INK}
                toggle
                lit={props.preference === -1}
                label={t("uiNoMeGusta")}
                icon={<ThumbsDown fill="currentColor" />}
                onClick={() => props.onPreference(-1)}
              />
            </div>
          </div>
        </div>
      </div>

      {props.step ? (
        <nav className="ga-sheet-nav" aria-label={t("detailSheetPath")}>
          <button
            type="button"
            className="ga-sheet-nav-btn is-prev"
            aria-label={t("detailPrevious")}
            title={t("detailPrevious")}
            onClick={props.step.onPrevious}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ga-sheet-nav-btn is-next"
            aria-label={t("detailNext")}
            title={t("detailNext")}
            onClick={props.step.onNext}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </nav>
      ) : null}
    </article>
  );
}
