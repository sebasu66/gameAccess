import { beforeEach, describe, expect, it } from "vitest";
import { SECONDARY } from "./navigationTree";
import { getNavigationSelection, newsDestination, resetNavigationSelection, sectionTab, selectNavigationSection, selectNavigationTab, settingsTabIds, shellMode } from "./navigationSelection";

beforeEach(resetNavigationSelection);

describe("selección del nuevo panel", () => {
  it("acepta secciones reales y rechaza destinos ajenos al modo", () => {
    expect(selectNavigationSection("gameAccess", "support")).toBe(true);
    expect(getNavigationSelection().gameAccess).toBe("support");
    expect(selectNavigationSection("gameAccess", "downloads")).toBe(false);
    expect(getNavigationSelection().gameAccess).toBe("support");
  });

  it("Sugerencias IA y Juegos nuevos se ven en Inicio como Explorar; Game Access lo recupera", () => {
    expect(shellMode("home", undefined, getNavigationSelection().homeMode)).toBe("gameAccess");
    selectNavigationSection("explore", "newGames");
    expect(shellMode("home", undefined, getNavigationSelection().homeMode)).toBe("explore");
    // Explore is the games' grid: it does not change what Home hosts.
    selectNavigationSection("explore", "catalog");
    expect(getNavigationSelection().homeMode).toBe("explore");
    selectNavigationSection("gameAccess", "news");
    expect(shellMode("home", undefined, getNavigationSelection().homeMode)).toBe("gameAccess");
  });

  it("el lugar sale de la pantalla: los chicos son Configuración › Control parental, y en los juegos manda el área y su sección", () => {
    // Control parental dejó de ser un modo: es una sección de Configuración, y su pantalla es la del chico
    // (navigationTree.ts, Seba 2026-11-26).
    expect(shellMode("kids", undefined, "gameAccess")).toBe("settings");
    expect(shellMode("settings", undefined, "explore")).toBe("settings");
    expect(shellMode("downloads", "library", "gameAccess")).toBe("manage");
    expect(shellMode("games", "library", "gameAccess", "manager")).toBe("manage");
    expect(shellMode("games", "library", "gameAccess", "play")).toBe("play");
    expect(shellMode("games", "catalog", "gameAccess")).toBe("explore");
  });

  it("una tanda de descargas nuevas abre Explorar › Juegos nuevos; un anuncio, Game Access › Novedades", () => {
    expect(newsDestination("downloads-1794410469335")).toEqual({ mode: "explore", section: "newGames" });
    expect(newsDestination("steam-free-1794500193395")).toEqual({ mode: "explore", section: "newGames" });
    expect(newsDestination("release-2026-11")).toEqual({ mode: "gameAccess", section: "news" });
  });

  it("Configuración: idioma e inicio (Opciones) en General, Estilo y Detalles en Apariencia, nada repetido ni perdido", () => {
    expect(settingsTabIds("general")).toEqual(["games", "steam", "ai", "mcp", "options"]);
    expect(settingsTabIds("appearance")).toEqual(["style", "navColors", "gameArt", "showcase"]);
    const settings = SECONDARY.find(mode => mode.id === "settings")!;
    const all = settings.sections.flatMap(section => settingsTabIds(section.id));
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual(["ai", "gameArt", "games", "mcp", "navColors", "options", "plugins", "showcase", "steam", "style"]);
  });
});

describe("submodos de cada sección", () => {
  it("cada sección muestra su primer submodo listo y solo cambia a uno que exista y esté listo", () => {
    expect(sectionTab("downloads")).toBe("active");
    expect(selectNavigationTab("manage", "downloads", "queued")).toBe(true);
    expect(sectionTab("downloads", getNavigationSelection().tabs)).toBe("queued");
    expect(selectNavigationTab("manage", "downloads", "nada")).toBe(false);
    // Play has no submodes: its order, its favourites and its decks view are controls of the grid (Seba, 2026-11-19),
    // and the subitems it will have are the player's collections.
    expect(selectNavigationTab("play", "all", "recent")).toBe(false);
    expect(sectionTab("all", getNavigationSelection().tabs)).toBeUndefined();
  });
});
