import { setAppScreen } from "../appScreen";
import { openSection } from "../gameArea";
import { openLibraryManager } from "../libraryManagerNav";
import { openNews } from "../newDownloads";
import { openReleaseNotes } from "../releaseNotes";
import { openTasteProfile } from "../tasteProfileLink";
import { activityCategory, type ActivityEntry } from "./activity";

/** Where an entry's detail is: its news item or the version's notes on Home, Downloads, the taste profile, or the Library
 *  Manager. The history and the cards of the notices go to the same place. */
export function entryDestination(entry: ActivityEntry): (() => void) | null {
  const category = activityCategory(entry);
  if (entry.news) return () => openNews(entry.news!);
  if (category === "app") return openReleaseNotes;
  if (category === "taste") return openTasteProfile;
  if (category === "catalog" || category === "news") return () => setAppScreen("home");
  // A download is followed in the Catalog's Downloads (gameArea.ts); the rest of a game's story in the Library Manager.
  if (category === "downloads") return () => openSection("downloads");
  if (entry.appId || category === "library" || entry.state === "failed") return () => openLibraryManager(entry.appId);
  return null;
}
