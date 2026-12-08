import { useEffect, useState } from "react";
import { GaPropGroup, GaPropRow, GaPropSelect } from "../../components/ga/Props";
import { useI18n } from "../../i18n";
import { applyDesign, designOf, listAllDesigns, readAnyDesign, saveDesignFile, type DesignListing } from "../design";
import { findCollection } from "../collections";

/** «Diseño en archivo»: keep the collection's look as a JSON file and load one (a saved design or an example). The AI does the same through MCP. */
export default function DesignFile({ id }: { id: string }) {
  const { t } = useI18n();
  const [name, setName] = useState(() => id.replace(/^col-/, ""));
  const [listing, setListing] = useState<DesignListing[]>([]);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const refresh = () => { void listAllDesigns().then(list => { setListing(list); setPick(current => current || list[0]?.name || ""); }); };
  useEffect(refresh, []);

  const save = async () => {
    const found = findCollection(id);
    if (!found) return;
    try { const saved = await saveDesignFile(name, designOf(found)); setNote({ text: t("colDesignSaved", { name: saved }), tone: "ok" }); refresh(); }
    catch (failure) { setNote({ text: String(failure instanceof Error ? failure.message : failure), tone: "error" }); }
  };
  const load = async () => {
    if (!pick) return;
    try {
      const done = await applyDesign(await readAnyDesign(pick), { collection: id });
      setNote({ text: done.warnings.length ? done.warnings.join(" ") : t("colDesignLoaded", { name: pick }), tone: done.warnings.length ? "error" : "ok" });
    } catch (failure) { setNote({ text: String(failure instanceof Error ? failure.message : failure), tone: "error" }); }
  };

  return <GaPropGroup title={t("colDesignGroup")} defaultOpen={false}>
    <GaPropRow label={t("colDesignName")}>
      <input type="text" value={name} maxLength={60} onChange={event => setName(event.target.value)} />
    </GaPropRow>
    <GaPropRow label=""><button type="button" className="ga-prop-button" disabled={!name.trim()} onClick={() => void save()}>{t("colDesignSave")}</button></GaPropRow>
    {listing.length ? <>
      <GaPropSelect label={t("colDesignPick")} value={pick} onChange={setPick}
        options={listing.map(item => ({ value: item.name, label: item.source === "example" ? t("colDesignExample", { name: item.title ?? item.name }) : item.name }))} />
      <GaPropRow label=""><button type="button" className="ga-prop-button" onClick={() => void load()}>{t("colDesignLoad")}</button></GaPropRow>
    </> : <p className="ga-hint">{t("colDesignNone")}</p>}
    {note ? <p className={`ga-status is-${note.tone === "ok" ? "ok" : "error"}`} role="status">{note.text}</p> : null}
  </GaPropGroup>;
}
