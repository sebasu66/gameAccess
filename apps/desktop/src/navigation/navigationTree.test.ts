import { describe, expect, it } from "vitest";
import { en } from "../locales/en";
import { es } from "../locales/es";
import { LEGACY_DESTINATIONS, NAVIGATION, SECONDARY } from "./navigationTree";

describe("árbol de navegación", () => {
  it("ordena los cuatro modos y conserva todas sus secciones", () => {
    expect(NAVIGATION.map(mode => mode.id)).toEqual(["explore", "play", "manage", "parental"]);
    expect(NAVIGATION.map(mode => mode.sections.map(section => section.id))).toEqual([
      ["catalog", "smartSearch", "aiSuggestions", "newGames", "tasteProfile"],
      ["all", "views", "collections"],
      ["inventory", "downloads", "space"],
      ["kidsGames", "kidsTime", "kidsFilter"],
    ]);
    // Lo secundario salió del árbol de modos y vive en la botonera del marco (§3b).
    expect(SECONDARY.map(place => place.id)).toEqual(["gameAccess", "settings"]);
  });

  it("ubica descargas, manager y control parental bajo los modos nuevos", () => {
    expect(LEGACY_DESTINATIONS.manage.downloads).toBe("downloads");
    expect(LEGACY_DESTINATIONS.manage.inventory).toBe("manager");
    expect(LEGACY_DESTINATIONS.parental.kidsGames).toBe("kids");
    for (const mode of NAVIGATION) {
      expect(Object.keys(LEGACY_DESTINATIONS[mode.id])).toEqual(mode.sections.map(section => section.id));
    }
  });

  it("cada nombre visible tiene traducción en español e inglés", () => {
    const keys = NAVIGATION.flatMap(mode => [mode.label, ...mode.sections.flatMap(section => [section.label, ...section.tabs.map(tab => tab.label)])]);
    for (const key of keys) {
      expect(es[key]?.trim()).toBeTruthy();
      expect(en[key]?.trim()).toBeTruthy();
    }
  });
});
