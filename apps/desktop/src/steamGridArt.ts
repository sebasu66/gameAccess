import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { hasTauriRuntime } from "./native";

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
export const gridForget = (): Promise<void> => invoke("steamgrid_forget");

/**
 * El arte cuadrado de un juego, o nada. Rust se acuerda de lo que ya preguntó —incluso de los que no tienen—, así
 * que cada juego se consulta una sola vez: el uso automatizado es justo lo que sus términos miran con lupa.
 */
export async function gridArt(appId: number): Promise<string | null> {
  if (!hasTauriRuntime()) return null;
  try { return await invoke<string | null>("steamgrid_art", { appId }); } catch { return null; }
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
