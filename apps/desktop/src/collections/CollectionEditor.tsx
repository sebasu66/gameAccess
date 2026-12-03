import { useRef, useState, useSyncExternalStore } from "react";
import { genreLabel, offeredGenres } from "../libraryGenres";
import { libraryMembership } from "../libraryMembership";
import { Check, Image as ImageIcon, LayoutTemplate, Trash2 } from "lucide-react";
import CollectionGamePicker from "./CollectionGamePicker";
import type { CatalogGame } from "../types";
import { editAdorn } from "../adorn/adorn";
import { adornKey } from "../adorn/CollectionAdorn";
import AppDialog from "../AppDialog";
import { GaButton } from "../components/ga/Buttons";
import { useI18n } from "../i18n";
import GaFloat from "../components/ga/FloatPanel";
import { CHARACTERS, DEFAULT_CHARACTER } from "./characters";
import {
  COLLECTION_ART_MAX, COLLECTION_LAYOUTS, deleteCollection, openCollectionEditor, restoreCollection, openCollectionStudio, renameCollection,
  setCollectionArt, setCollectionCharacter, setCollectionGenre, setCollectionLayout, setCollectionPanel, type Collection,
  type CollectionLayout,
} from "./collections";
import "./collection-editor.css";

/**
 * Cambiar una colección, en **un panel chico que flota y se puede mover** (components/ga/FloatPanel.tsx, Seba
 * 2026-11-27).
 *
 * No va en un diálogo con humo ni en una columna al costado: las dos cosas se ponen en el medio, y acá el trabajo
 * se hace **mirando la grilla**, porque los juegos se eligen tocándolos ahí. El panel se corre a donde no moleste y
 * deja ver lo de atrás. Todo lo que se toca se guarda al toque; no hay «guardar», que acá sería un paso de más.
 */
const LAYOUT_LABEL: Record<CollectionLayout, "colLayoutMosaico" | "colLayoutCarreras" | "colLayoutPortada" | "colLayoutDomo" | "colLayoutFila" | "colLayoutMazos" | "colLayoutEstante"> = {
  mosaico: "colLayoutMosaico", carreras: "colLayoutCarreras", portada: "colLayoutPortada", domo: "colLayoutDomo", fila: "colLayoutFila",
  mazos: "colLayoutMazos", estante: "colLayoutEstante",
};

export default function CollectionEditor({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const [name, setName] = useState(collection.name);
  // What it was when the editor opened: «Cancelar» (or the X, or Escape) puts it back; «Guardar» keeps what is shown.
  const [before] = useState(collection);
  const cancel = () => { restoreCollection(before); openCollectionEditor(null); };
  const [asking, setAsking] = useState(false);
  const [tooBig, setTooBig] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const library = useSyncExternalStore(libraryMembership.subscribe, libraryMembership.getGames, libraryMembership.getGames);
  const genres = offeredGenres(library.flatMap(game => game.genres ?? []));

  const rename = (value: string) => { setName(value); if (value.trim()) renameCollection(collection.id, value); };
  const pickArt = (chosen: File | undefined) => {
    if (!chosen) return;
    const reader = new FileReader();
    reader.onload = () => { if (!setCollectionArt(collection.id, String(reader.result))) setTooBig(true); };
    reader.readAsDataURL(chosen);
  };
  const remove = () => { deleteCollection(collection.id); openCollectionEditor(null); };

  return <>
    <GaFloat id="collection-editor" title={t("colEditTitle")} lead={t("colEditLead", { n: collection.games.length })}
      className="ga-col-edit-float" onClose={cancel}
      foot={<>
        <GaButton variant="danger" icon={<Trash2 size={15} aria-hidden="true" />} aria-label={t("colWizDelete")} title={t("colWizDelete")} onClick={() => setAsking(true)} />
        <GaButton onClick={cancel}>{t("editCancel")}</GaButton>
        <GaButton variant="primary" icon={<Check size={16} aria-hidden="true" />} onClick={() => openCollectionEditor(null)}>{t("editSave")}</GaButton>
      </>}>
      <label className="ga-col-edit-field">
        <span>{t("colWizNameLabel")}</span>
        <input type="text" value={name} maxLength={60} onChange={event => rename(event.target.value)} />
      </label>

      <CollectionGamePicker collection={collection} games={games} />

      <div className="ga-col-edit-group" role="group" aria-label={t("colEditLayout")}>
        <span className="ga-col-edit-head">{t("colEditLayout")}</span>
        <div className="ga-col-edit-choices">
          {COLLECTION_LAYOUTS.map(layout => <button key={layout} type="button" className="ga-col-edit-choice"
            aria-pressed={collection.layout === layout} onClick={() => {
              setCollectionLayout(collection.id, layout);
              // Las barras diagonales traen su diseño (6 barras y el banner): se ve y se elige ahí mismo, en el editor de la plantilla.
              if ((layout === "carreras" || layout === "portada") && collection.layout !== layout) { openCollectionStudio(collection.id); openCollectionEditor(null); }
            }}>
            {t(LAYOUT_LABEL[layout])}
          </button>)}
        </div>
      </div>

      {collection.layout === "carreras" || collection.layout === "portada" ? <div className="ga-actions">
        <GaButton variant="primary" icon={<LayoutTemplate size={16} aria-hidden="true" />}
          onClick={() => { openCollectionStudio(collection.id); openCollectionEditor(null); }}>{t("studioOpen")}</GaButton>
      </div> : null}

      <label className="ga-path-control">
        <span>{t("colEditGenre")}</span>
        <select value={collection.genre ?? ""} onChange={event => setCollectionGenre(collection.id, event.target.value || undefined)}>
          <option value="">{t("colEditGenreNone")}</option>
          {genres.map(genre => <option key={genre} value={genre}>{genreLabel(genre)}</option>)}
        </select>
      </label>

      <div className="ga-col-edit-group">
        <span className="ga-col-edit-head">{t("colEditPanel")}</span>
        <div className="ga-col-edit-choices">
          <button type="button" className="ga-col-edit-choice" aria-pressed={collection.panel === true}
            onClick={() => setCollectionPanel(collection.id, !collection.panel)}>{t("colEditPanelOn")}</button>
        </div>
      </div>

      {collection.panel ? <div className="ga-col-edit-choices">
        <button type="button" className="ga-col-edit-choice" onClick={() => editAdorn({ key: adornKey(collection, "side"), layer: null })}>{t("adornSideTitle")}</button>
      </div> : null}

      {/* El personaje y la imagen son del panel del costado: sin panel no hay dónde ponerlos. */}
      {collection.panel ? <div className="ga-col-edit-group">
        <span className="ga-col-edit-head">{t("colEditCharacter")}</span>
        <ul className="ga-col-edit-faces">
          {CHARACTERS.map(face => <li key={face.id}>
            <button type="button" className="ga-col-edit-face" title={face.name} aria-label={face.name}
              aria-pressed={!collection.art && (collection.character ?? DEFAULT_CHARACTER) === face.id}
              onClick={() => setCollectionCharacter(collection.id, face.id)}>
              <img src={face.src} alt="" draggable={false} />
            </button>
          </li>)}
        </ul>
      </div> : null}

      {collection.panel ? <div className="ga-col-edit-group">
        <span className="ga-col-edit-head">{t("colEditArt")}</span>
        {collection.art ? <img className="ga-col-edit-art" src={collection.art} alt="" draggable={false} /> : null}
        <input ref={file} className="ga-visually-hidden" type="file" accept="image/*"
          onChange={event => { pickArt(event.target.files?.[0]); event.target.value = ""; }} />
        <div className="ga-col-edit-choices">
          <button type="button" className="ga-col-edit-choice" onClick={() => file.current?.click()}>
            <ImageIcon size={14} aria-hidden="true" />{t(collection.art ? "colEditArtChange" : "colEditArtPick")}
          </button>
          {collection.art ? <button type="button" className="ga-col-edit-choice" onClick={() => setCollectionArt(collection.id, undefined)}>{t("colEditArtClear")}</button> : null}
        </div>
      </div> : null}
    </GaFloat>

    {asking ? <AppDialog tone="warning" title={t("colWizDelete")} message={t("colWizDeleteAsk", { name: collection.name })}
      confirmLabel={t("colWizDelete")} cancelLabel={t("noticeCancel")} onConfirm={remove} onClose={() => setAsking(false)} /> : null}
    {tooBig ? <AppDialog tone="warning" title={t("colEditArt")}
      message={t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) })}
      onClose={() => setTooBig(false)} /> : null}
  </>;
}
