import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Eye, Sparkles, X } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "./components/ui/alert-dialog";
import { GaButton, GaClose } from "./components/ga/Buttons";
import { useI18n } from "./i18n";
import { AI_DEFAULT_MODEL, aiConnectError, aiDisconnect, aiGuideOpen, aiOauthCancel, aiOauthConnect, aiTest, aiTestError, listenAiGuide, type AiTestError } from "./aiConnection";
import "./ai-connect.css";

type Step = "intro" | "guide" | "test";
type Test = { kind: "running" } | { kind: "ok"; model: string } | { kind: "error"; error: AiTestError };
type Note = { tone: "warn" | "error"; text: string };

/**
 * "Connect AI" (Seba, 2026-11-04; OAuth since 2026-11-21; docs/GUI_DESIGN.md §4.29): three steps in one large dialog.
 * 1. What it does and what goes to OpenRouter.
 * 2. The player's browser opens on OpenRouter, they log in and authorize Game Access, and **the key comes back on its
 *    own** (OAuth PKCE). Nothing is copied or pasted. If that cannot be done — no browser, OpenRouter refusing — the
 *    old way is still there behind "paste it by hand": the key page plus our small window of steps (src/aiSteps).
 * 3. The key is tried with the free model; "Done" closes. `onDone` gets whether a key is now kept.
 */
export default function AiConnectWizard({ onDone }: { onDone: (connected: boolean) => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>("intro");
  const [note, setNote] = useState<Note | null>(null);
  const [windowOpen, setWindowOpen] = useState(false);
  /** Whether the player fell back to pasting the key themselves; the step reads differently then. */
  const [byHand, setByHand] = useState(false);
  const [test, setTest] = useState<Test>({ kind: "running" });

  const runTest = useCallback(async () => {
    setStep("test"); setTest({ kind: "running" });
    try { setTest({ kind: "ok", model: await aiTest() }); } catch (error) { setTest({ kind: "error", error: aiTestError(error) }); }
  }, []);

  useEffect(() => listenAiGuide({
    key: () => { setWindowOpen(false); void runTest(); },
    closed: saved => { setWindowOpen(false); if (!saved) setNote(current => current ?? { tone: "warn", text: t("aiGuideClosed") }); },
  }), [runTest, t]);

  const openGuide = async () => {
    setNote(null); setStep("guide"); setByHand(true);
    try { await aiGuideOpen(); setWindowOpen(true); } catch { setNote({ tone: "error", text: t("aiGuideFailed") }); }
  };

  /** The way in: the browser opens and the key comes back on its own. Nothing to copy. */
  const connect = async () => {
    setNote(null); setStep("guide"); setByHand(false); setWindowOpen(true);
    try {
      await aiOauthConnect();
      setWindowOpen(false);
      await runTest();
    } catch (error) {
      setWindowOpen(false);
      const kind = aiConnectError(error);
      setNote({ tone: kind === "cancelled" ? "warn" : "error", text: t(`aiConnectError_${kind}`) });
    }
  };

  const tryAnother = async () => { await aiDisconnect().catch(() => undefined); await connect(); };
  const connected = test.kind === "ok" || (test.kind === "error" && test.error === "limit");
  const close = () => { void aiOauthCancel().catch(() => undefined); onDone(step === "test" && connected); };

  const number = step === "intro" ? 1 : step === "guide" ? 2 : 3;
  const title = step === "intro" ? t("aiIntroTitle") : step === "guide" ? (byHand ? t("aiGuideTitle") : t("aiAuthTitle"))
    : test.kind === "running" ? t("aiTesting") : connected ? t("aiConnected") : t("aiTestFailedTitle");

  return <AlertDialog open onOpenChange={next => { if (!next) close(); }}>
    <AlertDialogContent className="ga-overlay-dialog ga-ai">
      <header className="ga-ai-head">
        <div className="ga-ai-titles">
          <span className="eyebrow">{t("aiEyebrow", { step: number, total: 3 })}</span>
          <AlertDialogTitle className="ga-ai-title">{title}</AlertDialogTitle>
          <div className="ga-ai-steps" aria-hidden="true">{[1, 2, 3].map(index => <i key={index} className={index <= number ? "is-done" : undefined} />)}</div>
        </div>
        {/* The first step already offers «Ahora no»: a cross would say the same. */}
        {step === "intro" ? null : <GaClose label={t("close")} onClick={close} />}
      </header>
      <div className="ga-ai-scroll">
        {step === "intro" ? <>
          <AlertDialogDescription className="ga-ai-lead">{t("aiIntroLead")}</AlertDialogDescription>
          <section className="ga-ai-notes">
            <Card tone="ok" icon={<Sparkles size={20} aria-hidden="true" />} title={t("aiWhatTitle")} items={[t("aiWhat1"), t("aiWhat2"), t("aiWhat3")]} />
            <Card tone="warn" icon={<Eye size={20} aria-hidden="true" />} title={t("aiSentTitle")} items={[t("aiSent1"), t("aiSent2"), t("aiSent3")]} />
          </section>
          <p className="ga-hint ga-ai-gap">{t("aiFreeHint")}</p>
        </> : null}

        {step === "guide" ? <>
          <AlertDialogDescription className="ga-ai-lead">{byHand ? t("aiGuideLead") : t("aiAuthLead")}</AlertDialogDescription>
          {windowOpen && !note ? <p role="status" className="ga-ai-wait ga-ai-gap"><span className="ga-ai-spin" aria-hidden="true" />{byHand ? t("aiWaiting") : t("aiAuthWaiting")}</p> : null}
          {note ? <p role="status" className={`ga-status is-${note.tone} ga-ai-gap`}>{note.text}</p> : null}
          {byHand ? null : <p className="ga-hint ga-ai-gap">{t("aiAuthHint")}</p>}
        </> : null}

        {step === "test" ? <div className="ga-ai-result">
          <span className={`ga-ai-big is-${test.kind === "running" ? "running" : connected ? "ok" : "error"}`} aria-hidden="true">
            {test.kind === "running" ? <span className="ga-ai-spin is-big" /> : connected ? <Check size={34} /> : <X size={34} />}
          </span>
          <div className="ga-ai-checks">
            {test.kind === "error" && !connected ? <p role="status" className="ga-ai-lead">{t(`aiError_${test.error}`)}</p> : <ul>
              <li className={test.kind === "running" ? "is-pending" : undefined}><Check size={16} aria-hidden="true" />{t("aiCheckKey")}</li>
              <li className={test.kind === "running" ? "is-pending" : undefined}><Check size={16} aria-hidden="true" />{t("aiCheckModel", { model: test.kind === "ok" ? test.model : AI_DEFAULT_MODEL })}</li>
              <li className={test.kind === "running" ? "is-pending" : undefined}><Check size={16} aria-hidden="true" />{t("aiCheckSaved")}</li>
            </ul>}
            {test.kind === "error" && test.error === "limit" ? <p role="status" className="ga-status is-warn">{t("aiError_limit")}</p> : null}
            {connected ? <p className="ga-hint">{t("aiDoneHint")}</p> : null}
          </div>
        </div> : null}
      </div>
      <footer className="ga-ai-foot ga-actions">
        {step === "intro" ? <>
          <GaButton onClick={close}>{t("aiNotNow")}</GaButton>
          <GaButton variant="primary" onClick={() => void connect()}>{t("aiConnect")}</GaButton>
        </> : null}
        {step === "guide" ? <>
          <GaButton className="ga-ai-back" onClick={() => { void aiOauthCancel().catch(() => undefined); setNote(null); setWindowOpen(false); setStep("intro"); }}>{t("aiBack")}</GaButton>
          {byHand ? null : <GaButton onClick={() => void openGuide()}>{t("aiByHand")}</GaButton>}
          <GaButton variant="primary" onClick={() => void (byHand ? openGuide() : connect())}>
            {byHand ? (windowOpen ? t("aiShowWindow") : t("aiOpenWindow")) : (windowOpen ? t("aiAuthAgain") : t("aiConnect"))}
          </GaButton>
        </> : null}
        {step === "test" ? test.kind === "running" ? null : connected
          ? <GaButton variant="primary" onClick={close}>{t("aiDone")}</GaButton>
          : test.error === "rejected" || test.error === "no_key"
            ? <GaButton variant="primary" onClick={() => void tryAnother()}>{t("aiTryAnother")}</GaButton>
            : <><GaButton onClick={close}>{t("aiLater")}</GaButton><GaButton variant="primary" onClick={() => void runTest()}>{t("aiRetry")}</GaButton></> : null}
      </footer>
    </AlertDialogContent>
  </AlertDialog>;
}

function Card({ tone, icon, title, text, items }: { tone: "ok" | "warn" | "violet"; icon: ReactNode; title: string; text?: string; items?: string[] }) {
  return <article className={`ga-ai-note is-${tone}`}>
    <span className="ga-ai-note-icon">{icon}</span>
    <div className="ga-ai-note-body">
      <h4 className="ga-ai-note-title">{title}</h4>
      {text ? <p>{text}</p> : null}
      {items ? <ul>{items.map(item => <li key={item}>{item}</li>)}</ul> : null}
    </div>
  </article>;
}
