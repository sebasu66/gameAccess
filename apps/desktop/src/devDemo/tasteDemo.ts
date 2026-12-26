/**
 * Datos de prueba para la página «Perfil de gustos» en la vista previa del navegador (`?tasteDemo=1`, solo en
 * desarrollo). Sin Tauri no hay pulgares, ni horas de Steam, ni texto del perfil guardados: esta pantalla queda
 * vacía y no se puede mostrar ni grabar. Acá se escriben esas cosas en el almacenamiento local, con juegos reales
 * de la muestra del catálogo (`uiDemo.ts`, mismos app id), para ver el radar, las órbitas y las cuatro fuentes con
 * algo dentro. Se vuelve a escribir en cada carga con el parámetro; nunca se activa en una versión instalada.
 *
 * Los rasgos se guardan con los géneros en inglés que trae el catálogo real (genre:rpg, genre:indie...), que es lo
 * que reconocen los ejes del radar (tasteRadar.ts).
 */
import { PLAYTIME_KEY } from "../steamPlaytime";

export const tasteDemo = () => import.meta.env.DEV && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("tasteDemo");

const LIKED: Array<[number, string, string[], number]> = [
  // app id, nombre, rasgos de género, horas jugadas
  [1145360, "Hades", ["action", "indie", "roguelike"], 62],
  [367520, "Hollow Knight", ["adventure", "indie", "platformer"], 48],
  [632470, "Disco Elysium", ["rpg", "indie", "visual_novel"], 35],
  [1086940, "Baldur's Gate 3", ["rpg", "adventure", "strategy"], 120],
  [413150, "Stardew Valley", ["indie", "simulation"], 90],
  [646570, "Slay the Spire", ["indie", "strategy", "card_and_board"], 55],
  [504230, "Celeste", ["indie", "platformer"], 14],
  [427520, "Factorio", ["simulation", "strategy"], 200],
  [292030, "The Witcher 3", ["rpg", "adventure", "open_world"], 150],
  [1245620, "ELDEN RING", ["action", "rpg", "open_world"], 80],
  [620, "Portal 2", ["puzzle", "casual"], 16],
  [814380, "Sekiro: Shadows Die Twice", ["action", "stealth"], 45],
  [252950, "Rocket League", ["sports", "racing"], 40],
];

const DISLIKED: Array<[number, string, string[], number]> = [
  [1222670, "The Sims 4", ["simulation", "casual"], 3],
  [1716740, "Starfield", ["rpg", "adventure"], 2],
  [1774580, "STAR WARS Jedi: Survivor", ["action", "adventure"], 0],
  [578080, "PUBG: BATTLEGROUNDS", ["shooter", "action"], 0],
  [730, "Counter-Strike 2", ["shooter"], 0],
  [1888930, "The Last of Us Part I", ["action", "adventure"], 1],
];

const PROFILE = {
  genres: { action: 1, rpg: 1, indie: 1, shooter: -1, sports: -1 },
  play: "single",
  modes: ["coop"],
  positive: "Me gustan los juegos con historia larga, mundos abiertos para explorar y combate táctico. Disfruto los roguelikes y los juegos de rol con decisiones que pesan.",
  negative: "No me interesan los shooters competitivos ni los deportes. Me cansan los juegos con mucha repetición y poca narrativa.",
};

export function seedTasteDemo(): void {
  if (!tasteDemo()) return;
  const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento no hay demo */ } };
  const ratings: Record<number, 1 | -1> = {};
  const traits: Record<number, string[]> = {};
  const names: Record<number, string> = {};
  const playtime: Record<number, { minutes: number; last_played: number }> = {};
  const now = Math.floor(Date.now() / 1000);
  const add = (list: typeof LIKED, rating: 1 | -1) => list.forEach(([id, name, genres, hours], index) => {
    ratings[id] = rating;
    traits[id] = genres.map(genre => `genre:${genre}`);
    names[id] = name;
    if (hours > 0) playtime[id] = { minutes: Math.round(hours * 60), last_played: now - index * 86400 * 3 };
  });
  add(LIKED, 1);
  add(DISLIKED, -1);
  write("gameaccess:preferences", ratings);
  write("gameaccess:taste-traits", traits);
  write("gameaccess:taste-names", names);
  write(PLAYTIME_KEY, playtime);
  write("gameaccess:ai-profile", { ...PROFILE, genres: { ...PROFILE.genres } });
}
