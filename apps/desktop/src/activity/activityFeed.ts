import { translate, type TranslationKey } from "../i18n";
import { openNews } from "../newDownloads";
import { openTasteProfile } from "../tasteProfileLink";
import { entryDestination } from "./destination";
import { activityCategory, activitySeverity, type ActivityCategory, type ActivityEntry, type ActivitySeverity } from "./activity";

/**
 * Lo que se muestra como aviso, una sola forma para todas las caras (Seba, 2026-11-27): la pila de arriba a la
 * derecha y el centro que abre la campanita muestran **lo mismo**, así que lo que se dibuja se arma una vez acá.
 *
 * Está pensado para lo que venga: el día que haya chat entre jugadores, un mensaje es otro `Notice` con el avatar
 * en `image`, el nombre en `title` y «Responder» en `actions`. Por eso el tipo es una cadena abierta y el grupo se
 * arma por tipo **y sujeto**: tres mensajes de la misma persona son un aviso, como tres descargas son uno.
 */
export interface NoticeAction {
  label: string;
  run: () => void;
  /** El botón destacado; sin decirlo, el primero. */
  main?: boolean;
  /** Deshace o borra algo: va en el color de peligro. */
  danger?: boolean;
  title?: string;
}

export interface Notice {
  /** Identidad del aviso mientras dure: el mismo grupo se actualiza en lugar de apilar otro. */
  id: string;
  /** El tipo, que es la pestaña del centro y el dibujo del estado. Abierto a propósito. */
  category: string;
  /** Qué está pasando: «Descarga», «Instalación», «Catálogo»… */
  title: string;
  /** Cuántos avisos junta este grupo. */
  count: number;
  text: string;
  tone: ActivitySeverity;
  /** Algo del grupo sigue pasando: el aviso no se va solo. */
  running: boolean;
  /** La imagen ancha del juego, cuando el aviso es de uno. */
  image?: string;
  at: number;
  actions?: NoticeAction[];
  /** A dónde lleva tocar la tarjeta. */
  open?: () => void;
  /** Los demás del grupo, del más nuevo al más viejo: la tarjeta los despliega, y cada uno lleva a lo suyo. */
  earlier?: Array<{ id: string; text: string; at: number; open?: () => void }>;
}

/** Cómo se llama lo que está pasando, por tipo. */
const TITLE: Record<ActivityCategory, TranslationKey> = {
  downloads: "actDownload", library: "actLibrary", catalog: "actCatalog",
  news: "actNews", app: "actApp", taste: "actTaste", other: "actOther",
};

/**
 * La imagen del juego para un aviso: **la más ancha que publica Steam**, `library_hero.jpg` (1920 × 620), que es
 * la que está hecha para ponerse de fondo detrás de algo (Seba, 2026-11-28). La apaisada del catálogo
 * (`header.jpg`, 460 × 215) trae el título quemado y en una tira ancha se recorta justo ahí.
 */
export const heroArt = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`;

const when = (entry: ActivityEntry) => entry.endedAt ?? entry.startedAt;

/** Lo que dice un aviso: si su título repite el del tipo, no se dice dos veces. */
function line(entry: ActivityEntry, title: string): string {
  return entry.text && entry.title === title ? entry.text : entry.text ? `${entry.title}: ${entry.text}` : entry.title;
}

/**
 * Los avisos agrupados. **No se usa `activityGroups`**: aquél deja afuera lo que está en curso, porque en el panel
 * viejo los procesos iban aparte, y acá una descarga andando es justo lo que hay que mostrar.
 */
export function noticesOf(entries: readonly ActivityEntry[]): Notice[] {
  // Lo que falló va en su propia tarjeta (Seba, 2026-12-10): juntos, una desinstalación que salió bien se veía en
  // rojo por un error anterior del mismo grupo. Así el color es siempre el del texto que se lee.
  const groups = new Map<string, { category: ActivityCategory; list: ActivityEntry[] }>();
  for (const entry of entries) {
    const category = activityCategory(entry);
    const id = activitySeverity(entry) === "error" ? `${category}:error` : category;
    const group = groups.get(id) ?? { category, list: [] };
    group.list.push(entry);
    groups.set(id, group);
  }
  return [...groups]
    .map(([id, { category, list }]) => {
      const sorted = [...list].sort((left, right) => when(left) - when(right));
      const last = sorted.at(-1)!;
      const title = translate(TITLE[category]);
      // El texto es lo último que pasó.
      const text = line(last, title);
      return {
        id,
        category,
        title,
        count: sorted.length,
        text,
        tone: activitySeverity(last),
        running: sorted.some(entry => entry.state === "running"),
        image: last.appId ? heroArt(last.appId) : last.image ?? undefined,
        at: when(last),
        // Una noticia lleva a su lugar.
        actions: last.news ? [{ label: translate("newDownloadsMore"), run: () => openNews(last.news!) }]
          : category === "taste" ? [{ label: translate("tasteSeeProfile"), run: openTasteProfile }] : undefined,
        // Tocar la tarjeta lleva a donde está eso: la novedad más reciente del grupo, o el lugar de lo último que pasó.
        open: entryDestination([...sorted].reverse().find(entry => entry.news) ?? last) ?? undefined,
        earlier: sorted.slice(0, -1).reverse().map(entry => ({ id: entry.id, text: line(entry, title), at: when(entry), open: entryDestination(entry) ?? undefined })),
      } satisfies Notice;
    })
    .sort((left, right) => right.at - left.at);
}
