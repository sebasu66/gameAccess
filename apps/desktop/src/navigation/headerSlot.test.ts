// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { NAVIGATION, SECONDARY } from "./navigationTree";
import { filterBlocks, GAME_SEARCH_SECTIONS, headerKind, PAGE_SEARCH_SECTIONS } from "./headerSlot";

describe("cabecera del contenido (§4.3)", () => {
  it("buscan Explorar, Juegos nuevos, Jugar, Manager y Ayuda; las demás no tienen encabezado", () => {
    const sections = [...NAVIGATION, ...SECONDARY].flatMap(mode => mode.sections.map(section => section.id as string));
    for (const id of [...GAME_SEARCH_SECTIONS, ...PAGE_SEARCH_SECTIONS]) expect(sections).toContain(id);
    expect(headerKind("all")).toBe("games");
    expect(headerKind("appearance")).toBe("none");
    // El resumen de dos o tres datos se fue (Seba, 2026-11-27): sin buscador, no hay encabezado.
    expect(headerKind("downloads")).toBe("none");
    expect(headerKind("support")).toBe("page");
    const settings = SECONDARY.find(mode => mode.id === "settings")!.sections.map(section => section.id as string);
    for (const id of settings) expect(headerKind(id)).toBe("none");
  });

  it("la búsqueda en pantalla deja solo los bloques con todas las palabras, sin mirar tildes ni mayúsculas", () => {
    document.body.innerHTML = `<section>
      <fieldset><legend>Palabra</legend><div class="ga-rail-field">Animación al entrar</div><div class="ga-rail-field">Fuente</div></fieldset>
      <details class="ga-help-topic"><summary>Descargas</summary>Cómo bajar</details></section>`;
    const root = document.body.firstElementChild!;
    expect(filterBlocks(root, "ANIMACION entrar")).toBe(2);
    const hidden = [...root.querySelectorAll(".ga-nav-filtered")].map(el => el.textContent?.trim().slice(0, 9));
    expect(hidden).toEqual(["Fuente", "Descargas"]);
    expect(filterBlocks(root, "bajar")).toBe(1);
    expect(root.querySelector("details")!.open).toBe(true);
    expect(filterBlocks(root, "")).toBe(4);
    expect(root.querySelectorAll(".ga-nav-filtered")).toHaveLength(0);
  });
});
