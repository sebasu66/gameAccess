/**
 * A game that needs the player (docs/FALLAS_DE_LA_BIBLIOTECA.md), in the same step-by-step overlay as the other
 * processes of the library (GaWizard; Seba, 2026-12-10). It checks from the most serious to the finest: **files**
 * (are they there), **folder** (only one), **install**, **program** (which file opens it) and **test** (the game is
 * opened to see that it runs). **Nothing happens by itself** (Seba, 2026-12-10): it says what is broken and the player
 * decides each step. With two folders, the spare one goes first; then the program is looked for in the one left. If
 * neither Game Access nor the player finds it, the installed files may be broken: unpack them from scratch when the
 * installation files are still on disk, or delete it all or download it again.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Check, Download, FileCheck, FolderOpen, FolderSearch, Loader2, PackageOpen, Play, RefreshCw, RotateCcw, Trash2, Wrench } from "lucide-react";
import type { LibraryGame } from "../catalog/DigitalProcessManager";
import { GaButton } from "../components/ga/Buttons";
import { GaPropButton, GaPropButtons } from "../components/ga/Props";
import GaWizard from "../components/ga/Wizard";
import { useI18n } from "../i18n";
import type { HelpKind } from "./gameState";

/** What came of trying: whether it worked, and what to tell the player. */
export interface HelpOutcome { ok: boolean; text: string }

export interface HelpActions {
  /** The game's folder, or one of them by its path. */
  openFolder: (path?: string) => void;
  /** Deletes one of the game's folders (asks first); false when the player said no or it could not be done. */
  deleteFolder: (folder: string) => Promise<boolean>;
  /** The system's file picker, in the game's folder. Null when the player picked nothing. */
  chooseExecutable: () => Promise<string | null>;
  /** Keeps that file as the one that opens the game. */
  setExecutable: (path: string) => Promise<HelpOutcome>;
  /** Installs what is missing and looks for the program. */
  retry: () => Promise<HelpOutcome>;
  /** The installation files still on disk, by name; empty when there are none. */
  sources: () => Promise<string[]>;
  unpackAgain: () => Promise<HelpOutcome>;
  /** Looks for the program in the game's folder as it is: nothing is unpacked or installed. */
  findProgram: () => Promise<HelpOutcome>;
  /** Deletes every folder of the game and downloads it again (asks first); absent when there is nowhere to download it from. */
  reinstall?: () => Promise<boolean>;
  /** Deletes every folder of the game (asks first); absent for a game whose files Game Access does not own. */
  removeAll?: () => Promise<boolean>;
  /** The library's import: it finds a game that was moved or renamed and puts it in order by itself. */
  importGames: () => void;
  recheck: () => Promise<HelpOutcome>;
  /** Opens the game, sees that it stays open and closes it. */
  test: () => Promise<HelpOutcome>;
}

const STAGE: Record<HelpKind, number> = { gone: 0, unknown: 0, duplicate: 1, failed: 2, noExe: 3 };
const TEST = 4, DONE = 5;

/** The detail's line for such a game, and the way into the steps. */
export function HelpNotice({ kind, busy, onOpen }: { kind: HelpKind; busy: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  return <div className="ga-stack">
    <p className="ga-status is-warn"><b>{t("lmHelpTitle")}.</b> {t(`lmHelpWhat_${kind}`)}</p>
    <GaPropButtons><GaPropButton tone="primary" icon={<Wrench aria-hidden="true" />} disabled={busy} onClick={onOpen}>{t("lmHelpFix")}</GaPropButton></GaPropButtons>
  </div>;
}

function Task({ text, children }: { text: string; children?: ReactNode }) {
  return <li><p>{text}</p>{children ? <div className="ga-actions">{children}</div> : null}</li>;
}

/** Where the player is: a problem to fix, a file to confirm, a wait, or the test of the game. */
type Phase = { at: "fix" } | { at: "confirm"; file: string } | { at: "wait"; stage: number; text: string } | { at: "test"; failed?: string } | { at: "done"; text: string };

export default function HelpWizard({ game, kind, reason, actions, onClose }: { game: LibraryGame; kind: HelpKind; /** Why "Fix" could not, when it was tried. */ reason?: string; actions: HelpActions; onClose: () => void }) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>({ at: "fix" });
  /** What the last try said, when the problem is still there (or the next one showed up). */
  const [last, setLast] = useState<string>();
  const stage = STAGE[kind];
  const [files, setFiles] = useState<string[]>([]);
  // Asked again after each step: unpacking or deleting a folder changes what is left.
  useEffect(() => {
    let live = true;
    if (phase.at !== "wait") void actions.sources().then(found => { if (live) setFiles(found); });
    return () => { live = false; };
  }, [phase.at, kind]);

  const wait = (at: number, text = t("lmHelpChecking")) => setPhase({ at: "wait", stage: at, text });
  /** After a fix: on to the test when the game is whole, back to the (next) problem when it is not. */
  const after = (outcome: HelpOutcome) => { setLast(outcome.ok ? undefined : outcome.text); setPhase(outcome.ok ? { at: "test" } : { at: "fix" }); };
  const recheck = async () => { wait(stage); after(await actions.recheck()); };
  const test = async () => {
    wait(TEST, t("lmHelpTesting"));
    const outcome = await actions.test();
    setPhase(outcome.ok ? { at: "done", text: outcome.text } : { at: "test", failed: outcome.text });
  };
  /** A step the player asked for that installs; testing the game is the next one, also theirs to start. */
  const install = async (step: () => Promise<HelpOutcome>) => { wait(2, t("lmHelpInstalling")); after(await step()); };
  const remove = async (folder: string) => {
    if (!await actions.deleteFolder(folder)) return;
    wait(3);
    after(await actions.findProgram());
  };
  const reinstall = async () => { if (await actions.reinstall?.()) onClose(); };
  const removeAll = async () => { if (await actions.removeAll?.()) onClose(); };
  const choose = async () => { const file = await actions.chooseExecutable(); if (file) setPhase({ at: "confirm", file }); };
  const confirm = async (file: string) => { wait(3); after(await actions.setExecutable(file)); };

  const button = (label: string, icon: ReactNode, run: () => void) => <GaButton icon={icon} onClick={run}>{label}</GaButton>;
  const open = button(t("lmHelpOpen"), <FolderOpen size={16} aria-hidden="true" />, () => actions.openFolder(kind === "unknown" ? game.folder : undefined));
  const pick = button(t("lmHelpPickExe"), <FileCheck size={16} aria-hidden="true" />, () => void choose());
  /** For a game the player gives up on fixing: all of it out, or all of it out and downloaded again. */
  const startOver = actions.removeAll || actions.reinstall ? <>
    {actions.removeAll ? <GaButton variant="danger" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => void removeAll()}>{t("lmHelpRemoveAll")}</GaButton> : null}
    {actions.reinstall ? button(t("lmHelpReinstall"), <Download size={16} aria-hidden="true" />, () => void reinstall()) : null}
  </> : undefined;
  const unpack = files.length ? button(t("lmHelpUnpack"), <PackageOpen size={16} aria-hidden="true" />, () => void install(actions.unpackAgain)) : null;
  const unpackTask = unpack ? <Task text={t("lmHelpUnpackText", { file: files[0] })}>{unpack}</Task> : null;
  const folders = game.issues.find(issue => issue.code === "duplicate_folder")?.folders ?? [];
  const said = last ?? reason ?? (kind === "failed" ? game.issues.find(issue => issue.code === "error")?.message : undefined);
  const frame = { className: "ga-manager-scope", process: t("lmHelpTitle"), title: game.name, onClose,
    steps: [t("lmStageFiles"), t("lmStageFolder"), t("lmStageInstall"), t("lmStageExe"), t("lmStageTest"), t("moveWzStepDone")] };

  if (phase.at === "wait") return <GaWizard {...frame} step={phase.stage} locked>
    <p role="status" className="ga-wizard-working"><Loader2 className="animate-spin" aria-hidden="true" />{phase.text}</p>
  </GaWizard>;

  if (phase.at === "done") return <GaWizard {...frame} step={DONE}
    actions={<GaButton variant="primary" data-dialog-initial onClick={onClose}>{t("close")}</GaButton>}>
    <p role="status" className="ga-status is-ok">{phase.text}</p>
  </GaWizard>;

  if (phase.at === "confirm") return <GaWizard {...frame} step={3} lead={t("lmHelpConfirmExe")}
    back={<GaButton onClick={() => setPhase({ at: "fix" })}>{t("lmHelpBack")}</GaButton>}
    actions={<>
      {button(t("lmHelpPickOther"), <FileCheck size={16} aria-hidden="true" />, () => void choose())}
      <GaButton variant="primary" data-dialog-initial icon={<Check size={16} aria-hidden="true" />} onClick={() => void confirm(phase.file)}>{t("lmHelpUseThis")}</GaButton>
    </>}>
    <p className="ga-status">{phase.file}</p>
  </GaWizard>;

  if (phase.at === "test") return <GaWizard {...frame} step={TEST} lead={t(phase.failed ? "lmHelpTestFailed" : "lmHelpTestLead")}
    back={phase.failed ? startOver : undefined}
    actions={<GaButton variant="primary" data-dialog-initial icon={<Play size={16} aria-hidden="true" />} onClick={() => void test()}>{t(phase.failed ? "lmHelpTestAgain" : "lmHelpTest")}</GaButton>}>
    {phase.failed ? <>
      <p role="alert" className="ga-status is-error">{phase.failed}</p>
      <ol className="ga-wizard-tasks">
        <Task text={t("lmHelpWrongExe")}>{pick}</Task>
        <Task text={t("lmHelpCheckFiles")}>{open}</Task>
        {unpackTask}
      </ol>
      {files.length ? null : <p className="ga-hint">{t("lmHelpNoSources")}</p>}
    </> : null}
  </GaWizard>;

  return <GaWizard {...frame} step={stage} lead={t(`lmHelpWhat_${kind}`)} back={startOver}
    actions={<GaButton variant="primary" data-dialog-initial icon={<RefreshCw size={16} aria-hidden="true" />} onClick={() => void recheck()}>{t("lmHelpRecheck")}</GaButton>}>
    {said ? <p role="alert" className="ga-status is-error">{said}</p> : null}
    {kind === "gone" ? <p className="ga-hint">{game.folder}</p> : null}
    {kind === "duplicate" ? <p>{t("lmHelpDupLook")}</p> : null}
    <ol className="ga-wizard-tasks">
      {kind === "gone" ? <>
        <Task text={t("lmHelpMoved")}>{button(t("lmHelpImport"), <FolderSearch size={16} aria-hidden="true" />, () => { onClose(); actions.importGames(); })}</Task>
        <Task text={t("lmHelpDeleted")} />
      </> : null}
      {kind === "unknown" ? <>
        <Task text={t("lmHelpLookInside")}>{open}</Task>
        <Task text={t("lmHelpWhichGame")}>{button(t("lmHelpImport"), <FolderSearch size={16} aria-hidden="true" />, () => { onClose(); actions.importGames(); })}</Task>
        <Task text={t("lmHelpUnwanted")} />
      </> : null}
      {kind === "duplicate" ? <>
        {folders.map(folder => <Task key={folder} text={folder}>
          {button(t("lmFolderOpen"), <FolderOpen size={16} aria-hidden="true" />, () => actions.openFolder(folder))}
          {button(t("lmFolderDelete"), <Trash2 size={16} aria-hidden="true" />, () => void remove(folder))}
        </Task>)}
      </> : null}
      {kind === "failed" ? <>
        <Task text={t("lmHelpRetry")}>{button(t("lmHelpRetryButton"), <RotateCcw size={16} aria-hidden="true" />, () => void install(actions.retry))}</Task>
        <Task text={t("lmHelpByHand")}>{open}{pick}</Task>
        {unpackTask}
      </> : null}
      {kind === "noExe" ? <>
        <Task text={t("lmHelpCheckFiles")}>{open}</Task>
        <Task text={t("lmHelpChooseExe")}>{pick}</Task>
        {unpackTask}
      </> : null}
    </ol>
  </GaWizard>;
}
