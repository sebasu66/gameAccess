import { useRef, type ChangeEvent, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { hasTauriRuntime } from "../native";

/** Elegir una imagen del disco: en la app queda su ruta; en la vista previa, la imagen misma. */
export function usePicturePicker(onPick: (source: string) => void) {
  const { t } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const pick = async () => {
    if (!hasTauriRuntime()) { file.current?.click(); return; }
    const { open } = await import("@tauri-apps/plugin-dialog");
    const picked = await open({ multiple: false, directory: false, filters: [{ name: t("artImagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
    if (typeof picked === "string") onPick(picked);
  };
  const read = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    const reader = new FileReader();
    reader.onload = () => onPick(String(reader.result));
    reader.readAsDataURL(chosen);
  };
  const input: ReactNode = <input ref={file} className="ga-visually-hidden" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={read} />;
  return { pick: () => void pick(), input };
}
