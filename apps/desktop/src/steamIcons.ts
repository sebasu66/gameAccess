import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

/** Steam's own small icon of each game (the one it puts on the desktop), by AppID; empty outside the app or without Steam.
 * The taste profile and the AI report («Tus juegos») show the same icon. */
export function useSteamIcons(appIds: number[]): Record<number, string> {
  const [icons, setIcons] = useState<Record<number, string>>({});
  const key = appIds.join(",");
  useEffect(() => {
    if (!key || !isTauri()) return;
    let alive = true;
    void invoke<Record<number, string>>("steam_game_icons", { appIds: key.split(",").map(Number) })
      .then(found => { if (alive) setIcons(found); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [key]);
  return icons;
}
