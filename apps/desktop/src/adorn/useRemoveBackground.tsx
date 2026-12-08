/**
 * «Quitar fondo» de una imagen elegida o soltada (Seba, 2026-12-08). La primera vez pregunta si se baja el modelo
 * (~450 MB, una sola vez) y muestra el avance; después recorta y entrega un PNG transparente ya achicado para que entre
 * en una colección. Todo pasa en el mismo `AppDialog`: preguntar, bajar, recortar, o el error.
 */
import { useRef, useState, type ReactNode } from "react";
import AppDialog from "../AppDialog";
import { readOwnPicture } from "../gameImages";
import { useI18n } from "../i18n";
import { notify } from "../toasts";
import { BACKGROUND_MODEL_BYTES, backgroundModelReady, canRemoveBackground, downloadBackgroundModel, removeBackground } from "./backgroundRemoval";
import { shrinkPicture } from "./PictureField";

type Step =
  | { kind: "idle" }
  | { kind: "ask"; question?: string; needsModel: boolean }
  | { kind: "download"; received: number; total: number }
  | { kind: "work" }
  | { kind: "error"; message: string };

const mb = (bytes: number) => Math.round(bytes / 1_000_000);

/**
 * `run(source, done)` quita el fondo de `source` (ruta, `asset:`, `gallery:`, dirección web o data URL) y llama a `done`
 * con el resultado. `ask` (opcional) es la pregunta que se hace antes, p. ej. cuando una imagen fue rechazada por tener
 * fondo. `dialog` se dibuja donde se use el hook.
 */
export function useRemoveBackground(options: { shrink?: boolean } = {}) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const pending = useRef<{ source: string; done: (picture: string) => void } | null>(null);
  const abort = useRef<AbortController | null>(null);

  const cut = async () => {
    const job = pending.current;
    if (!job) return;
    setStep({ kind: "work" });
    try {
      const picture = await removeBackground(await readOwnPicture(job.source));
      job.done(options.shrink === false ? picture : await shrinkPicture(picture));
      pending.current = null;
      setStep({ kind: "idle" });
      notify(t("bgRemoveDone"), { tone: "success" });
    } catch {
      setStep({ kind: "error", message: t("bgRemoveFailed") });
    }
  };

  const download = async () => {
    abort.current = new AbortController();
    setStep({ kind: "download", received: 0, total: BACKGROUND_MODEL_BYTES });
    try {
      await downloadBackgroundModel((received, total) => setStep({ kind: "download", received, total }), abort.current.signal);
      await cut();
    } catch {
      if (!abort.current?.signal.aborted) setStep({ kind: "error", message: t("bgRemoveDownloadFailed") });
    }
  };

  const run = async (source: string, done: (picture: string) => void, question?: string) => {
    if (!(await canRemoveBackground())) { notify(t("bgRemoveNoGpu"), { tone: "warning" }); return; }
    pending.current = { source, done };
    const needsModel = !(await backgroundModelReady());
    if (needsModel || question) { setStep({ kind: "ask", question, needsModel }); return; }
    await cut();
  };

  const close = () => {
    abort.current?.abort();
    pending.current = null;
    setStep({ kind: "idle" });
  };

  const title = t("bgRemoveTitle");
  let dialog: ReactNode = null;
  if (step.kind === "ask") {
    dialog = <AppDialog title={title} initialAction="confirm" onClose={close}
      message={[step.question, step.needsModel ? t("bgRemoveDownloadAsk", { size: String(mb(BACKGROUND_MODEL_BYTES)) }) : ""].filter(Boolean).join(" ")}
      confirmLabel={t(step.needsModel ? "bgRemoveDownload" : "bgRemoveAction")} onConfirm={() => void (step.needsModel ? download() : cut())}
      cancelLabel={t("noticeCancel")} />;
  } else if (step.kind === "download") {
    dialog = <AppDialog title={title} message="" onClose={close}
      progress={{ phase: "working", label: t("bgRemoveDownloading"), detail: t("bgRemoveDownloadDetail", { received: String(mb(step.received)), total: String(mb(step.total)) }) }} />;
  } else if (step.kind === "work") {
    dialog = <AppDialog title={title} message="" onClose={() => undefined} progress={{ phase: "working", label: t("bgRemoveWorking") }} />;
  } else if (step.kind === "error") {
    dialog = <AppDialog title={title} tone="error" message={step.message} onClose={close} closeLabel={t("close")} />;
  }
  return { run: (source: string, done: (picture: string) => void, question?: string) => void run(source, done, question), dialog };
}
