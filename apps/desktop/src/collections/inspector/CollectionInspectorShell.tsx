import { useState, type ComponentProps, type ReactNode } from "react";
import { Folder, Trash2 } from "lucide-react";
import AppDialog from "../../AppDialog";
import GaInspector from "../../components/ga/Inspector";
import { GaPropButton, GaPropButtons, GaPropRow, GaPropSelect, GaPropToggle } from "../../components/ga/Props";
import type { GaTreeNode } from "../../components/ga/Tree";
import { useI18n } from "../../i18n";
import { selectNavigationSection } from "../../navigation/navigationSelection";
import { withPageTransition } from "../../navigation/pageTransition";
import type { CatalogGame } from "../../types";
import { OPEN_CHOICES, useOpenSound } from "../openSound";
import { deleteCollection, gameKey, openCollectionEditor, openCollectionStudio, renameCollection, setCollectionHome, type Collection } from "../collections";

type Inspector = ComponentProps<typeof GaInspector>;

const OPEN_NAME = { none: "colOpenSoundNone", chime: "colOpenSoundChime", whoosh: "colOpenSoundWhoosh", boot: "colOpenSoundBoot", engine: "colOpenSoundEngine", arcade: "colOpenSoundArcade" } as const;

/**
 * **La base de todos los ajustes de colección** (Seba, 2026-12-10): lo que toda colección tiene —nombre, abrirla al
 * iniciar, el aviso de juegos que ya no se pueden jugar y borrarla— está acá una sola vez. Cada tipo de colección
 * pone solo lo suyo: las ramas del árbol (`parts`), lo propio de la raíz (`rootExtra`) y las propiedades de la rama
 * elegida (`children`). Un tipo nuevo arranca desde acá y no vuelve a escribir lo común.
 */
export default function CollectionInspectorShell({ collection, games, parts, rootExtra, wizard, onClose, children, ...inspector }:
  Omit<Inspector, "id" | "nodes" | "children" | "onClose" | "lead" | "foot" | "treeLabel"> & {
    collection: Collection; games: readonly CatalogGame[]; parts: GaTreeNode[]; rootExtra?: ReactNode; children: ReactNode;
    /** En el asistente de creación lleva sus pasos, y todavía no hay nada que borrar. */
    wizard?: { lead: ReactNode; foot: ReactNode }; onClose: () => void;
  }) {
  const { t } = useI18n();
  const [openSound, chooseOpenSound] = useOpenSound(collection.layout);
  const [asking, setAsking] = useState(false);
  const available = new Set(games.map(gameKey));
  // Lo guardado de un juego que ya no se puede jugar se oculta, no se borra.
  const hidden = collection.games.filter(key => !available.has(key)).length;
  // Back to Play › Grid, chosen in the menu too: the page that was open no longer exists.
  const remove = () => {
    withPageTransition(() => { selectNavigationSection("play", "all"); deleteCollection(collection.id); });
    openCollectionEditor(null); openCollectionStudio(null); onClose();
  };
  const tree: GaTreeNode[] = [{ id: "root", label: collection.name, icon: <Folder size={14} aria-hidden="true" />, children: parts }];

  return <div onKeyDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
    <GaInspector {...inspector} id="col-inspector" nodes={tree} treeLabel={t("colInspectorTree")} lead={wizard?.lead} foot={wizard?.foot} onClose={onClose}>
      {inspector.selected === "root" ? <>
        <div className="ga-insp-section">
          <GaPropRow label={t("colWizNameLabel")}>
            <input key={collection.id} type="text" defaultValue={collection.name} maxLength={60}
              onChange={event => { if (event.target.value.trim()) renameCollection(collection.id, event.target.value); }} />
          </GaPropRow>
          <GaPropToggle label={t("colHome")} checked={collection.home === true} onChange={on => setCollectionHome(collection.id, on)} />
          <p className="ga-hint">{t("colHomeHint")}</p>
          {hidden ? <p className="ga-status is-warn">{t("colGamesHidden", { n: hidden })}</p> : null}
          <GaPropSelect label={t("colOpenSound")} value={openSound} onChange={chooseOpenSound}
            options={OPEN_CHOICES.map(value => ({ value, label: t(OPEN_NAME[value]) }))} />
          <p className="ga-hint">{t("colOpenSoundHint")}</p>
        </div>
        {rootExtra}
        {!wizard ? <div className="ga-insp-section"><GaPropButtons>
          <GaPropButton tone="danger" icon={<Trash2 size={14} aria-hidden="true" />} onClick={() => setAsking(true)}>{t("colWizDelete")}</GaPropButton>
        </GaPropButtons></div> : null}
      </> : null}
      {children}
    </GaInspector>
    {asking ? <AppDialog tone="warning" title={t("colWizDelete")} message={t("colWizDeleteAsk", { name: collection.name })}
      confirmLabel={t("colWizDelete")} cancelLabel={t("noticeCancel")} onConfirm={remove} onClose={() => setAsking(false)} /> : null}
  </div>;
}
