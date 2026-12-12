import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { hasTauriRuntime } from "./native";
import { uiDemo } from "./devDemo/uiDemo";
import type { ArtSlot } from "./gameCard";

/**
 * El arte de SteamGridDB (steamgriddb.rs, vault/SteamGridDB.md): arte **cuadrado** de los juegos, que es lo que
 * mejor le va a la colmena, con la clave que pone cada jugador.
 *
 * Todo pasa por Rust, por dos razones: su API no manda cabeceras de CORS —desde la ventana el pedido ni sale— y la
 * clave queda guardada donde las otras, protegida por Windows, sin pasar nunca por acá. De este lado solo se sabe
 * si hay clave y sus últimos cuatro caracteres.
 *
 * Sin clave esto no hace nada: la app sigue andando con el arte de Steam.
 */
export interface GridState { connected: boolean; ending: string }

const OFF: GridState = { connected: false, ending: "" };

export const gridState = (): Promise<GridState> => (hasTauriRuntime() ? invoke<GridState>("steamgrid_state") : Promise.resolve(OFF));
export const gridSaveKey = (key: string): Promise<GridState> => invoke<GridState>("steamgrid_save_key", { key });
export const gridForget = (): Promise<void> => invoke<void>("steamgrid_forget").then(() => listed.clear());

/**
 * El arte cuadrado de un juego, o nada. Rust se acuerda de lo que ya preguntó —incluso de los que no tienen—, así
 * que cada juego se consulta una sola vez: el uso automatizado es justo lo que sus términos miran con lupa.
 */
export async function gridArt(appId: number): Promise<string | null> {
  if (!hasTauriRuntime()) return null;
  try { return await invoke<string | null>("steamgrid_art", { appId }); } catch { return null; }
}

/** Una de las imágenes que publica SteamGridDB para un juego: la entera y su miniatura. */
export interface GridArt { url: string; thumb: string; width: number; height: number }

/**
 * La maqueta del navegador no llega a SteamGridDB: con `?uiDemo=1` el selector se muestra con arte de Steam de
 * muestra, para verlo y probarlo (`&demoGrid=0` muestra cómo queda sin clave). Nunca en una versión publicada.
 */
export const gridDemo = () => !hasTauriRuntime() && uiDemo() && new URLSearchParams(window.location.search).get("demoGrid") !== "0";

const SAMPLE: Record<ArtSlot, Array<[string, number, number]>> = {
  cover: [["library_600x900.jpg", 600, 900], ["library_600x900_2x.jpg", 1200, 1800], ["hero_capsule.jpg", 374, 448]],
  hex: [["hero_capsule.jpg", 374, 448], ["capsule_616x353.jpg", 616, 353], ["library_600x900.jpg", 600, 900]],
  header: [["header.jpg", 460, 215], ["capsule_616x353.jpg", 616, 353]],
  banner: [["library_hero.jpg", 1920, 620], ["page_bg_generated_v6b.jpg", 1438, 810]],
};

const listed = new Map<string, Promise<GridArt[]>>();

/**
 * Las imágenes de SteamGridDB para una forma de un juego. Se piden recién cuando el jugador las mira, y una sola vez
 * por sesión: el uso automatizado es justo lo que sus términos miran con lupa.
 */
export function gridList(appId: number, slot: ArtSlot): Promise<GridArt[]> {
  if (gridDemo()) return Promise.resolve(SAMPLE[slot].map(([file, width, height]) => {
    const url = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
    return { url, thumb: url, width, height };
  }));
  if (!hasTauriRuntime()) return Promise.resolve([]);
  const key = `${appId}:${slot}`;
  let found = listed.get(key);
  if (!found) {
    found = invoke<GridArt[]>("steamgrid_list", { appId, shape: slot });
    found.catch(() => listed.delete(key));
    listed.set(key, found);
  }
  return found;
}

/** The logos and the icons SteamGridDB publishes for a game, for the hexagons of the hive. */
export type GridKind = "logo" | "icon";
export function gridKindList(appId: number, kind: GridKind): Promise<GridArt[]> {
  if (gridDemo()) return Promise.resolve([["logo.png", 640, 360], ["logo_2x.png", 1280, 720]].map(([file, width, height]) => {
    const url = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
    return { url, thumb: url, width: Number(width), height: Number(height) };
  }));
  if (!hasTauriRuntime()) return Promise.resolve([]);
  const key = `${appId}:${kind}`;
  let found = listed.get(key);
  if (!found) {
    found = invoke<GridArt[]>("steamgrid_list", { appId, shape: kind });
    found.catch(() => listed.delete(key));
    listed.set(key, found);
  }
  return found;
}

/** Si hay clave puesta; se vuelve a preguntar cuando cambia en Configuración. */
export const GRID_KEY_EVENT = "gameaccess:steamgrid-key";

export function useGridState(): GridState {
  const [state, setState] = useState<GridState>(OFF);
  useEffect(() => {
    let alive = true;
    const read = () => void gridState().then(next => { if (alive) setState(next); }).catch(() => undefined);
    read();
    window.addEventListener(GRID_KEY_EVENT, read);
    return () => { alive = false; window.removeEventListener(GRID_KEY_EVENT, read); };
  }, []);
  return state;
}
