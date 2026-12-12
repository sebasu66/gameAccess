import type { ReactNode } from "react";
import CollectionRace from "./CollectionRace";
import CollectionPortada from "./CollectionPortada";
import CollectionSlider from "./CollectionSlider";
import CollectionDome from "./dome/CollectionDome";
import CollectionArch from "./arch/CollectionArch";
import CollectionShelf from "./shelf/CollectionShelf";
import CollectionJukebox from "./jukebox/CollectionJukebox";
import { useOpenSoundOnMount } from "./openSound";
import { CollectionPageServicesProvider, type CollectionPageProps } from "./collectionPageServices";
import { LAYOUT_RULES, LAYOUT_WIDGETS, isStripeLayout, layoutAllowsPanel, layoutHasGrid, type Collection, type CollectionLayout, type LayoutWidget } from "./collections";

/**
 * The page of a collection, one class per layout (Seba, 2026-12-07): every layout is a subclass of `CollectionLayoutPage`,
 * so they all answer the same questions (`rules`, `widgets`, `draws`, `render`) and a new layout cannot be added without them.
 *
 * What every page does the same way is not written in each page: it comes from `useCollectionPage()`, the services the base class
 * puts around whatever the subclass draws:
 * - `play(game)` and `details(game)`: the one way to start a game or open its sheet (the page never decides how).
 * - `genres(game)`: a game's genres already in the app's language (never print `game.genres`: the catalog stores Steam's English).
 * The text of a game's description is `useGameText` (CollectionRace.tsx), also shared by every page.
 *
 * To add a layout: add its id to `COLLECTION_LAYOUTS` and its rules and widgets in collections.ts, write its view reading
 * `useCollectionPage()`, and add a subclass here (the `PAGES` record asks for it: it does not compile without one).
 */
/** The sound every collection page makes when it opens (openSound.ts); the player chooses it, or none, in the collection's settings. */
function OpenSound({ layout }: { layout: CollectionLayout }) { useOpenSoundOnMount(layout); return null; }

export abstract class CollectionLayoutPage {
  abstract readonly layout: CollectionLayout;
  /** What this layout draws for the games; it reads `useCollectionPage()` for everything every page shares. */
  protected abstract content(props: CollectionPageProps): ReactNode;

  /** How many games the layout takes. */
  get rules() { return LAYOUT_RULES[this.layout]; }
  /** The parts (widgets) the layout is made of. */
  get widgets(): readonly LayoutWidget[] { return LAYOUT_WIDGETS[this.layout]; }
  /** One big piece per game (stripes): there the player chooses which game goes in each one. */
  get stripes(): boolean { return isStripeLayout(this.layout); }
  get allowsPanel(): boolean { return layoutAllowsPanel(this.layout); }
  get hasGrid(): boolean { return layoutHasGrid(this.layout); }
  /** Whether this collection is drawn by the layout itself; false leaves the library's usual grid (a mosaic with a plain grid). */
  draws(_collection: Collection): boolean { return true; }

  /** The page, always inside the shared services: the only way a layout is put on screen. */
  render(props: CollectionPageProps): ReactNode {
    return <CollectionPageServicesProvider onPlay={props.onPlay} onDetails={props.onDetails} isOwned={props.isOwned}><OpenSound key={props.collection.id} layout={this.layout} />{this.content(props)}</CollectionPageServicesProvider>;
  }
}

/** The mosaic is the library's grid unless the collection chose the slider view. */
class MosaicPage extends CollectionLayoutPage {
  readonly layout = "mosaico";
  draws(collection: Collection) { const view = collection.mosaic?.grid.view; return view !== undefined && view !== "grid"; }
  protected content({ collection, games }: CollectionPageProps) { return <CollectionSlider collection={collection} games={games} />; }
}
class RacePage extends CollectionLayoutPage {
  readonly layout = "carreras";
  protected content({ collection, games }: CollectionPageProps) { return <CollectionRace collection={collection} games={games} />; }
}
class CoverPage extends CollectionLayoutPage {
  readonly layout = "portada";
  protected content({ collection, games }: CollectionPageProps) { return <CollectionPortada collection={collection} games={games} />; }
}
class DomePage extends CollectionLayoutPage {
  readonly layout = "domo";
  protected content({ collection, games }: CollectionPageProps) { return <CollectionDome art={collection.grid?.art} games={games} />; }
}
class ArchPage extends CollectionLayoutPage {
  readonly layout = "arco";
  protected content({ collection, games }: CollectionPageProps) { return <CollectionArch collection={collection} games={games} />; }
}
class ShelfPage extends CollectionLayoutPage {
  readonly layout = "estante";
  protected content({ collection, games }: CollectionPageProps) { return <CollectionShelf collection={collection} games={games} />; }
}
class JukeboxPage extends CollectionLayoutPage {
  readonly layout = "rocola";
  protected content({ collection, games }: CollectionPageProps) { return <CollectionJukebox collection={collection} games={games} />; }
}
/** The layouts that are in the model but not drawn yet: the library's grid shows them. */
class PlainPage extends CollectionLayoutPage {
  constructor(readonly layout: CollectionLayout) { super(); }
  draws() { return false; }
  protected content(): ReactNode { return null; }
}

const PAGES: Record<CollectionLayout, CollectionLayoutPage> = {
  mosaico: new MosaicPage(), carreras: new RacePage(), portada: new CoverPage(), domo: new DomePage(), arco: new ArchPage(),
  fila: new PlainPage("fila"), mazos: new PlainPage("mazos"), estante: new ShelfPage(),
  rocola: new JukeboxPage(),
};

/** The page class of a collection's layout. */
export const pageOf = (collection: Collection): CollectionLayoutPage => PAGES[collection.layout];
