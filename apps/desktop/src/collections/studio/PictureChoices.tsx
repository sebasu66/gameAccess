import { FolderOpen } from "lucide-react";
import { usePicturePicker } from "../../adorn/PictureField";
import { useI18n } from "../../i18n";
import { galleryPictures, type GalleryKind } from "../gallery";

/**
 * Elegir una imagen: las que vienen con la aplicación, en miniaturas, o un archivo propio. `none` es la primera opción
 * cuando se puede no poner ninguna (o dejar la automática).
 */
export default function PictureChoices({ label, set, kind, value, none, onPick }: {
  label: string; set: string; kind: GalleryKind; value?: string;
  none?: { label: string; pressed: boolean }; onPick: (source: string | undefined) => void;
}) {
  const { t } = useI18n();
  const picker = usePicturePicker(onPick);
  const pictures = galleryPictures(set, kind);
  const own = Boolean(value) && !pictures.some(picture => picture.ref === value);
  return <div className="ga-col-edit-group" role="group" aria-label={label}>
    <span className="ga-col-edit-head">{label}</span>
    {picker.input}
    <div className="ga-col-edit-choices">
      {none ? <button type="button" className="ga-col-edit-choice" aria-pressed={none.pressed} onClick={() => onPick(undefined)}>{none.label}</button> : null}
      <button type="button" className="ga-col-edit-choice" aria-pressed={own} onClick={picker.pick}>
        <FolderOpen size={14} aria-hidden="true" />{t("studioFromFile")}
      </button>
    </div>
    <div className="ga-studio-pictures" data-kind={kind}>
      {pictures.map(picture => <button key={picture.ref} type="button" className="ga-studio-picture" title={picture.name} aria-label={picture.name}
        aria-pressed={value === picture.ref} onClick={() => onPick(picture.ref)}>
        <img src={picture.url} alt="" draggable={false} loading="lazy" />
      </button>)}
    </div>
  </div>;
}
