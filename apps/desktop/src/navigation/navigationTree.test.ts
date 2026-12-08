import { describe, expect, it } from "vitest";
import { en } from "../locales/en";
import { es } from "../locales/es";
import { LEGACY_DESTINATIONS, NAVIGATION, SECONDARY } from "./navigationTree";

describe("árbol de navegación", () => {
  // Jugar va primero: es la pantalla a la que el jugador vuelve siempre (Seba, 2026-11-26).
  it("ordena los modos y conserva todas sus secciones", () => {
    expect(NAVIGATION.map(mode => mode.id)).toEqual(["play", "explore", "manage"]);
    expect(NAVIGATION.map(mode => mode.sections.map(section => section.id))).toEqual([
      ["all", "decks", "hive", "collections"],
      // Sin OpenRouter (aiFlags.ts) no están la búsqueda inteligente ni las sugerencias: esa IA va por el MCP.
      ["catalog", "smartSearch", "aiSuggestions", "tasteProfile", "newGames"],
      ["inventory", "downloads", "space"],
    ]);
    expect(SECONDARY.map(place => place.id)).toEqual(["gameAccess", "settings"]);
    // Control parental es una configuración, no un modo de uso.
    expect(SECONDARY[1].sections.map(section => section.id)).toEqual(["general", "appearance", "parental", "plugins"]);
  });

  it("ubica descargas, manager y control parental bajo los modos nuevos", () => {
    expect(LEGACY_DESTINATIONS.manage.downloads).toBe("downloads");
    expect(LEGACY_DESTINATIONS.manage.inventory).toBe("manager");
    expect(LEGACY_DESTINATIONS.settings.parental).toBe("kids");
    for (const mode of NAVIGATION) {
      expect(Object.keys(LEGACY_DESTINATIONS[mode.id])).toEqual(mode.sections.map(section => section.id));
    }
  });

  it("cada nombre visible tiene traducción en español e inglés", () => {
    const keys = [...NAVIGATION, ...SECONDARY].flatMap(mode => [mode.label, ...mode.sections.flatMap(section => [section.label, ...section.tabs.map(tab => tab.label)])]);
    for (const key of keys) {
      expect(es[key]?.trim()).toBeTruthy();
      expect(en[key]?.trim()).toBeTruthy();
    }
  });
});
