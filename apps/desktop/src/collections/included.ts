/**
 * Las colecciones que **vienen ya creadas** (Seba, 2026-12-09): dos de RPG (miniaturas y librería arcana), la de
 * carreras y el doble dial con toda la biblioteca. Cada una se agrega una sola vez; después son del jugador, que puede
 * cambiar sus juegos o borrarlas sin que vuelvan. Las que traen juegos los muestran aunque no los tenga (`missing`).
 */
import { translate } from "../i18n";
import { addCollections, getCollections, type Collection } from "./collections";
import { galleryRef } from "./gallery";
import type { RaceTone } from "./raceTemplate";
import { DEFAULT_TEMPLATE } from "./templates";

const DONE = "gameaccess:colecciones-incluidas";
/** Hasta qué tanda se agregó: quien ya tenía las primeras recibe solo las nuevas. */
const ROUND = "2";
const DIAL = "incluida-doble-dial";

const RPG = [1245620, 1086940, 292030, 489830, 374320, 435150, 1096530, 1903340, 2054970, 1771300, 1184370];
/** Cada franja de la de carreras, en orden: el juego, su imagen y su color. */
const RACING: ReadonlyArray<readonly [number, string, RaceTone]> = [
  [244210, "assetto-corsa", "rojo"],
  [284160, "beamng", "azul"],
  [690790, "rally-nieve", "ambar"],
  [3059520, "f1-2026", "rojo"],
  [2483190, "forza-horizon-6", "violeta"],
  [1849250, "rally-atardecer", "verde"],
];

export function includedCollections(): Collection[] {
  const racing = RACING.map(([game]) => game);
  return [
    { id: "incluida-rpg-miniaturas", name: translate("colIncludedArch"), layout: "arco", games: RPG, missing: true },
    { id: "incluida-rpg-libreria", name: translate("colIncludedShelf"), layout: "estante", games: RPG, missing: true },
    {
      id: "incluida-carreras", name: translate("colIncludedRacing"), layout: "carreras", games: racing, missing: true,
      race: {
        bars: 6, genre: DEFAULT_TEMPLATE.genre, stripes: racing,
        games: Object.fromEntries(RACING.map(([game, art, tone]) => [game, { art: galleryRef("carreras", "juegos", art), tone }])),
      },
      adorn: { banner: DEFAULT_TEMPLATE.banner },
    },
    // Sin juegos elegidos muestra toda la biblioteca.
    { id: DIAL, name: translate("colLayoutRocola"), layout: "rocola", games: [] },
  ];
}

export function addIncludedCollections(): void {
  try {
    const done = localStorage.getItem(DONE);
    if (done === ROUND) return;
    // Con las primeras ya agregadas solo falta el doble dial, salvo que el jugador ya haya armado uno.
    const own = getCollections().some(item => item.layout === "rocola");
    const list = includedCollections().filter(item => item.id === DIAL ? !own : !done);
    // Si no se pudieron guardar, se vuelve a intentar la próxima vez.
    if (addCollections(list)) localStorage.setItem(DONE, ROUND);
  } catch { /* sin almacenamiento no hay nada que guardar */ }
}
