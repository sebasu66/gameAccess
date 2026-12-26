import { saveExecutionProfile, ensureExecutionProfile } from "./ExecutionProfiles";
import { translate } from "../i18n";
import { getSteamStoreLanguage } from "../i18n";
import { loadDiscoveryCatalog } from "./DiscoveryCatalog";
import { queryCatalogCache, readCatalogCachedDetail, storeCatalogCachedDetail } from "../catalogCache";
import { getSteamStoreMetadata, hasTauriRuntime, openSteamClientInstall } from "../native";
import { FlowDiagnostics } from "../FlowDiagnostics";
import { narrate } from "../narrationLog";
import { checkPluginSources, getPluginSources, preparePluginSource, type PluginSource } from "./PluginSources";
import { sourceFingerprint } from "./sourceFingerprint";
export type { PluginSource, PluginManifest } from "./PluginSources";
import { applyBundledCatalogArtwork, applyBundledDetails } from "../bundledArtwork";
import type { ManagedDownloadStatus } from "../downloadTypes";
import { uiDemo } from "../devDemo/uiDemo";
import { normalizeSteamStoreMetadata, mergeLocalSteamDetails } from "../steamMetadata";
import type { CatalogGame, GameDetails } from "../types";
import defaultCatalog from "./digital_catalog.json";
import { digitalDownloadService } from "./DigitalDownloadService";
import { freeSteamSource, STEAM_DEPOT_PREFIX } from "../freeSteamGames";
import { libraryScanState } from "../libraryScan";
import { hasPreference, matchesPreference, planRace, raceCandidates, type SourcePreference } from "./sourceRace";
import { digitalProcessManager } from "./DigitalProcessManager";

/** The game is already installed: the player has to uninstall it before installing another version. */
export class GameAlreadyInstalledError extends Error {
  constructor(name: string) { super(translate("downloadAlreadyInstalled", { name })); this.name = "GameAlreadyInstalledError"; }
}

export interface DigitalCatalogSyncResult {
  updated: boolean;
  revision: string;
  catalog_count: number;
}

export interface DigitalGameRecord {
  name: string;
  id: number;
  downloadSource: string;
  sourceDelivery?: "browser" | "download";
  /** What the file host asks for with a link a source plugin resolved. */
  sourceHeaders?: Record<string, string>;
  /** The chosen download as its source names it ("Game v1.2 - Repack") and the source's name. */
  sourceTitle?: string;
  sourceProvider?: string;
  /** Fingerprint of the source as the plugin listed it: reported if it turns out bad (gameLessons.ts). */
  sourceFingerprint?: string;
  installProcess: string;
  playProcess: string;
  uninstallProcess: string;
  auto_installed?: boolean;
}

export interface DigitalCatalogOptions {
  catalogLoader?: () => Promise<CatalogGame[]>;
  playHandler?: (game: CatalogGame, record?: DigitalGameRecord) => Promise<void>;
  downloadHandler?: (game: CatalogGame, record?: DigitalGameRecord) => Promise<void>;
  uninstallHandler?: (game: CatalogGame, record?: DigitalGameRecord) => Promise<void>;
  isInstalledHandler?: (game: CatalogGame, record?: DigitalGameRecord) => Promise<boolean>;
  openFolderHandler?: (game: CatalogGame, record?: DigitalGameRecord) => Promise<void>;
}

/**
 * Handles the Digital catalog tab and operations independently from
 * GameAccess provider account pooling, credit ledgers, and license leases.
 */
export class DigitalCatalog {
  private rawRecords = new Map<number, DigitalGameRecord>();

  constructor(private readonly options: DigitalCatalogOptions = {}) {}

  getRecord(gameId: number): DigitalGameRecord | undefined {
    return this.rawRecords.get(gameId);
  }

  ensureRecord(game: CatalogGame): DigitalGameRecord {
    const appId = game.app_id ?? game.id;
    let record = this.rawRecords.get(game.id) ?? this.rawRecords.get(appId);
    if (!record) {
      record = {
        name: game.name || `Juego ${appId}`,
        id: appId,
        downloadSource: (game as any).downloadSource ?? "",
        installProcess: (game as any).installProcess ?? (game as any).install_process ?? "",
        playProcess: (game as any).playProcess ?? (game as any).play_process ?? "",
        uninstallProcess: (game as any).uninstallProcess ?? (game as any).uninstall_process ?? "",
        auto_installed: (game as any).auto_installed === true,
      };
      this.rawRecords.set(game.id, record);
      this.rawRecords.set(appId, record);
    }
    return record;
  }

  clearCache(): void {
    this.rawRecords.clear();
  }

  /**
   * Synchronizes the catalog cache and returns revision and count without loading all games into memory.
   */
  async loadCatalog(options: { requireRemote?: boolean } = {}): Promise<DigitalCatalogSyncResult> {
    const diagnostics = new FlowDiagnostics("catalog-load", "CATALOG");
    diagnostics.debug(`Loading catalog; requireRemote=${Boolean(options.requireRemote)}`);
    try {
      const summary = await this.readCatalog(options, diagnostics);
      diagnostics.debug(`Catalog ready; count=${summary.catalog_count}; revision=${summary.revision}`);
      diagnostics.succeed();
      return summary;
    } catch (error) { diagnostics.fail(error); throw error; }
    finally { diagnostics.discard(); }
  }

  async readCatalog(
    { requireRemote = false }: { requireRemote?: boolean } = {},
    diagnostics?: FlowDiagnostics,
  ): Promise<DigitalCatalogSyncResult> {
    if (this.options.catalogLoader) {
      const loaded = await this.options.catalogLoader();
      const list = (Array.isArray(loaded) ? loaded : []) as CatalogGame[];
      for (const item of list) {
        this.ensureRecord(item);
      }
      return { updated: true, revision: "loader", catalog_count: list.length };
    }

    const discovery = await loadDiscoveryCatalog(requireRemote, getSteamStoreLanguage());
    if (!discovery) {
      return { updated: false, revision: "empty", catalog_count: 0 };
    }
    return {
      updated: discovery.updated,
      revision: discovery.revision,
      catalog_count: discovery.catalog_count,
    };
  }

  /** Games by catalog id (likes and recent games are stored that way). */
  async getGamesByCatalogIds(ids: number[]): Promise<CatalogGame[]> {
    if (!ids.length) return [];
    if (this.options.catalogLoader) {
      const loaded = await this.options.catalogLoader();
      const set = new Set(ids);
      return (loaded as CatalogGame[]).filter(g => set.has(g.id));
    }
    const result = await queryCatalogCache({ game_ids: ids, limit: Math.min(1000, ids.length) });
    return applyBundledCatalogArtwork(this.normalizeGames(result.items));
  }

  async getGamesByAppIds(appIds: number[]): Promise<CatalogGame[]> {
    if (!appIds.length) return [];
    if (this.options.catalogLoader) {
      const loaded = await this.options.catalogLoader();
      const set = new Set(appIds);
      return (loaded as CatalogGame[]).filter(g => set.has(g.app_id ?? g.id));
    }
    const result = await queryCatalogCache({ app_ids: appIds, limit: appIds.length });
    return applyBundledCatalogArtwork(this.normalizeGames(result.items));
  }

  /**
   * Retrieves game details in the standard GameDetails format,
   * enriched with Steam Store metadata if available.
   */
  async loadDetails(gameId: number, knownGame?: CatalogGame): Promise<GameDetails> {
    const diagnostics = new FlowDiagnostics(`detail-load app_id=${gameId}`, "DETAILS");
    diagnostics.debug(`language=${getSteamStoreLanguage()} detail lookup entered`);
    try {
      const detail = await this.readDetails(gameId, knownGame, diagnostics);
      diagnostics.debug(`Detail returned; state=${detail.metadata_state}`);
      diagnostics.succeed();
      return detail;
    } catch (error) { diagnostics.fail(error); throw error; }
    finally { diagnostics.discard(); }
  }

  private async readDetails(gameId: number, knownGame: CatalogGame | undefined, diagnostics: FlowDiagnostics): Promise<GameDetails> {
    let game = knownGame;
    if (!game) {
      if (this.options.catalogLoader) {
        const loaded = await this.options.catalogLoader();
        game = (loaded as CatalogGame[]).find((item) => item.id === gameId || item.app_id === gameId);
      } else {
        const queried = await queryCatalogCache({ app_ids: [gameId], limit: 1 }).catch(() => ({ items: [] as CatalogGame[], total: 0 }));
        game = queried.items[0];
      }
    }
    if (!game) throw new Error("Juego no encontrado en el catálogo Digital");

    // The browser mock-up has no Steam to ask: a few real games carry their store data, so a detail looks as it does in the app.
    if (import.meta.env.DEV && uiDemo() && game.app_id) {
      const sample = ((await import("../devDemo/steamDetails.json")).default as Record<string, Record<string, unknown>>)[String(game.app_id)];
      if (sample) return applyBundledDetails(mergeLocalSteamDetails({ ...game, steam: null, metadata_state: "ready", detail_schema_version: 2 }, sample));
    }

    const lang = getSteamStoreLanguage();
    const cached = await readCatalogCachedDetail(game.catalog_cache_id ?? game.id, lang, "ar").catch(() => null);
    diagnostics.debug(`Local detail cache=${cached?.steam ? "hit" : "miss"}; schema=${cached?.detail_schema_version}`);
    if (cached?.steam && cached.detail_schema_version === 2) return applyBundledDetails({ ...game, ...cached, steam: cached.steam });

    // A cache miss asks public Steam from this PC; the central server is never asked for game details.
    if (game.app_id && hasTauriRuntime()) {
      try {
        diagnostics.debug("Asking public Steam for the detail");
        const raw = await getSteamStoreMetadata(game.app_id, false, lang);
        if (raw) {
          const detail = await applyBundledDetails(mergeLocalSteamDetails({ ...game, steam: null, metadata_state: "ready", detail_schema_version: 2 }, raw));
          void storeCatalogCachedDetail(game.catalog_cache_id ?? game.id, lang, "ar", detail).catch(() => undefined);
          return detail;
        }
      } catch (error) {
        void narrate("AppID " + game.app_id + " · public Steam detail failed: " + String(error), {area:"DETAILS",level:"WARN"});
      }
    }
    if (cached?.steam) return applyBundledDetails({ ...game, ...cached, steam: cached.steam });
    diagnostics.debug("Returning catalog-only detail fallback");
    const fallbackDetails: GameDetails = {
      ...game,
      steam: {
        app_id: game.app_id ?? game.id,
        name: game.name,
        short_description: game.short_description ?? translate("catalogDigitalFallback"),
        background: game.hero_image ?? undefined,
        genres: game.genres,
        categories: game.categories,
        developers: game.developers,
        publishers: game.publishers,
        release_date: game.release_date ?? undefined,
      },
      metadata_state: "digital",
    };

    return applyBundledDetails(fallbackDetails);
  }

  /**
   * Checks whether the game is installed locally.
   */
  async isInstalled(game: CatalogGame): Promise<boolean> {
    if (this.options.isInstalledHandler) {
      return this.options.isInstalledHandler(game);
    }
    return (await this.getStatus(game)).installed;
  }

  /**
   * Launches or executes the game without GameAccess license reservation.
   */
  async play(game: CatalogGame): Promise<void> {
    if (this.options.playHandler) {
      return this.options.playHandler(game);
    }
    const record = this.ensureRecord(game);
    digitalDownloadService.registerRecords([record]);
    await digitalDownloadService.play(game);
  }

  /**
   * Initiates installation or download for the game.
   */
  async bulkCheckSources(games: CatalogGame[]): Promise<Record<number, number>> { return checkPluginSources(games); }
  async getSources(game: CatalogGame): Promise<PluginSource[]> { return getPluginSources(game); }

  /**
   * `preference`: what the player asked of the source at the start of the download wizard (a word or version in the
   * title, a provider); without it the choice is automatic. With no source chosen by hand, several torrents of the
   * game may race and the fastest goes on (catalog/sourceRace.ts).
   */
  async download(game: CatalogGame, source?: PluginSource | string, preference?: SourcePreference): Promise<void> {
    if (this.options.downloadHandler) return this.options.downloadHandler(game);
    // One install per game: another version needs the installed one removed first (Library Manager or Uninstall).
    if (await this.isInstalled(game).catch(() => false)) throw new GameAlreadyInstalledError(game.name);
    // A game Steam gives away, or one a linked account owns, is installed by Steam itself with its own window, into the
    // Steam library; Game Access does not queue or follow it.
    const appId = game.app_id ?? game.id;
    const owned = libraryScanState().games.some(entry => entry.app_id === appId && entry.link_kind === "steam" && entry.state === "steam_owned");
    const fromSteam = !source ? freeSteamSource(game) ?? (owned ? `${STEAM_DEPOT_PREFIX}${appId}` : null) : null;
    if (fromSteam) return this.downloadFromSteam(game, fromSteam);
    const listed = typeof source === "string" || !source ? await this.getSources(game) : [];
    const automatic = !source;
    const candidates = automatic ? raceCandidates(listed, preference) : [];
    if (automatic && hasPreference(preference) && !candidates.length) throw new Error(translate("sourcesNoneMatch"));
    const selected = typeof source === "string" ? listed.find(item => item.url === source)
      : source ?? candidates[0] ?? listed.find(item => !item.lesson && matchesPreference(item, preference));
    // Players learned that every source of this game is bad: only an explicit choice in the source list starts one.
    if (!selected && !source && listed.length) throw new Error(translate("sourcesAllMarked"));
    if (!selected) throw new Error("No se encontró ninguna fuente de descarga activa para este juego.");
    const prepared = await preparePluginSource(selected);
    const race = automatic && prepared.delivery !== "browser" ? await planRace(prepared, candidates.filter(item => item !== selected), preparePluginSource) : undefined;
    if (prepared.executionProfile) await saveExecutionProfile(appId, prepared.executionProfile);
    else await ensureExecutionProfile(appId);
    const record = this.ensureRecord(game);
    const effectiveRecord: DigitalGameRecord = {
      name: game.name, id: appId, downloadSource: prepared.url, sourceDelivery: prepared.delivery, sourceHeaders: prepared.headers,
      sourceTitle: selected.title, sourceProvider: selected.sourceName || selected.pluginName,
      sourceFingerprint: selected.fingerprint ?? await sourceFingerprint(selected.url) ?? undefined,
      installProcess: "", playProcess: record.playProcess ?? "", uninstallProcess: "", auto_installed: false,
    };
    digitalDownloadService.registerRecords([effectiveRecord]);
    return digitalDownloadService.start({ ...game, download_size: selected.size, download_size_bytes: null,
      download_size_source: selected.sourceName }, { record: effectiveRecord, race });
  }

  /** Steam's own install window, and nothing else: Steam downloads it and shows its progress, and the library finds it
   * installed. Game Access does not queue it (Seba, 2026-11-17: a cancel in Steam left a stuck download that failed). */
  private async downloadFromSteam(game: CatalogGame, source: string): Promise<void> {
    const appId = Number(source.slice(STEAM_DEPOT_PREFIX.length)) || (game.app_id ?? game.id);
    void narrate(`AppID ${appId} · handed to Steam's install window`, { area: "DOWNLOAD" });
    // A linked account's game goes through the launcher, which signs Steam in to its owner first.
    const owned = libraryScanState().games.some(entry => entry.app_id === appId && entry.link_kind === "steam" && entry.state === "steam_owned");
    if (owned) await digitalProcessManager.steamInstall(appId, game.name);
    else await openSteamClientInstall(appId);
  }

  /**
   * Uninstalls the game files.
   */
  async uninstall(game: CatalogGame): Promise<{ folder?: string }> {
    if (this.options.uninstallHandler) {
      await this.options.uninstallHandler(game);
      return {};
    }
    return digitalDownloadService.uninstall(game);
  }

  /**
   * Opens the game installation folder.
   */
  async openInstallFolder(game: CatalogGame): Promise<void> {
    if (this.options.openFolderHandler) {
      return this.options.openFolderHandler(game);
    }
    await digitalProcessManager.openFolder(game);
  }

  /**
   * Resolves the current download and installation status for the game.
   */
  async getStatus(game: CatalogGame): Promise<ManagedDownloadStatus> {
    const id = game.app_id ?? game.id;
    const active = digitalDownloadService.getManagedStatus(game.id) || digitalDownloadService.getManagedStatus(id);
    if (active && !["installed", "not-installed"].includes(active.state)) return active;
    const status = await digitalProcessManager.status(game);
    return { app_id: id, state: status.installed ? "installed" : "not-installed", progress: status.installed ? 100 : null,
      bytes_downloaded: null, bytes_total: null, installed: Boolean(status.installed),
      needs_repair: Boolean(status.needs_repair), repair_warning: status.needs_repair ? (status.error ?? null) : null };
  }

  private normalizeGames(list: Partial<CatalogGame & DigitalGameRecord>[]): CatalogGame[] {
    return list.map((item, index) => {
      const id = item.id ?? item.app_id ?? (index + 1);
      const appId = item.app_id ?? (typeof id === "number" && id > 0 ? id : null);
      return {
        ...item,
        downloadSource: "", download_size: null, download_size_bytes: null, download_size_source: null,
        id,
        slug: item.slug || `digital-${id}`,
        name: item.name || `Juego ${id}`,
        app_id: appId,
        credit_cost_per_hour: 0,
        copies_total: item.copies_total ?? 1,
        copies_available: item.copies_available ?? 1,
        availability_state: item.availability_state ?? "ready",
        // Artwork URLs come from the catalog, which resolves the real hashed
        // Steam paths once for every client. Deriving a path here produced URLs
        // that answer 404 for most of the catalog, so it is deliberately absent:
        // an unresolved game renders a placeholder instead of failing requests.
        header_image: item.header_image || null,
        capsule_image: item.capsule_image || null,
        hero_image: item.hero_image || null,
        steam_url: item.steam_url || (appId ? `https://store.steampowered.com/app/${appId}/` : null),
        genres: item.genres ?? [],
        categories: item.categories ?? [],
        tags: item.tags ?? [],
        developers: item.developers ?? [],
        publishers: item.publishers ?? [],
        short_description: item.short_description ?? "",
        release_date: item.release_date ?? null,
      };
    });
  }
}

export const digitalCatalogService = new DigitalCatalog();
