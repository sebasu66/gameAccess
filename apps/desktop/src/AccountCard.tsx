import { useEffect, useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { Crown, LogIn, LogOut, Sparkles, UserPlus } from "lucide-react";
import { ACCOUNT_CHANGED_EVENT, getAccount, refreshAccount, registerAccount, signInAccount, signOutAccount, type Account, type AccountResult } from "./account";
import { GaArticleActions } from "./components/ga/ArticleActions";
import { GaButton } from "./components/ga/Buttons";
import { GaFacts } from "./components/ga/Magazine";
import { useI18n } from "./i18n";
import { showGameAccessCard } from "./navigation/gameAccessCard";
import { usePlanStatus } from "./planStatus";
import { OPEN_PREMIUM_EVENT } from "./PremiumEntry";

const subscribe = (listener: () => void) => {
  window.addEventListener(ACCOUNT_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ACCOUNT_CHANGED_EVENT, listener);
};

const RESULT_TEXT = {
  offline: "accountOffline", too_many: "accountTooMany", invalid_email: "accountInvalidEmail", invalid_password: "accountInvalidPassword",
  invalid_name: "accountInvalidName", email_taken: "accountEmailTaken", bad_credentials: "accountBadCredentials", failed: "accountFailed",
} as const;

/** La cuenta con la que se entró en esta PC, o nada. */
export const useAccount = () => useSyncExternalStore(subscribe, getAccount, () => null);

/** La ventana de activación va en una capa más baja que la nota: primero se cierra la nota. */
export function activatePlus() {
  showGameAccessCard(null);
  window.dispatchEvent(new Event(OPEN_PREMIUM_EVENT));
}

/** Con la sesión iniciada: quién es, qué plan tiene la cuenta y qué hay en esta PC. */
function Profile({ account }: { account: Account }) {
  const { t, locale } = useI18n();
  const pc = usePlanStatus();
  const until = account.plus_until ? new Date(account.plus_until).toLocaleDateString(locale) : "";
  return <div className="ga-account ga-stack">
    <div className="ga-account-id">
      <span className="ga-account-avatar" aria-hidden="true">{account.name.trim().charAt(0).toUpperCase()}</span>
      <div><h3 className="ga-heading">{account.name}</h3><p className="ga-hint">{account.email}</p></div>
    </div>
    <GaFacts rows={[
      { label: t("accountPlanLabel"), value: account.plus_active && until ? t("accountPlusUntil", { date: until }) : pc.trial ? t("pcPlusTrial", { n: pc.trialDays }) : t("accountNoPlus") },
      { label: t("accountPcLabel"), value: pc.text },
      ...(pc.keyEnd ? [{ label: t("accountKeyLabel"), value: `•••• ${pc.keyEnd}` }] : []),
    ]} />
    <GaArticleActions>
      {pc.plus && !pc.trial ? null : <GaButton variant="primary" icon={<Sparkles size={16} aria-hidden="true" />} onClick={activatePlus}>{t("homeActivatePlus")}</GaButton>}
      <GaButton icon={<Crown size={16} aria-hidden="true" />} onClick={() => showGameAccessCard("plan")}>{t("accountSeePlans")}</GaButton>
      <GaButton icon={<LogOut size={16} aria-hidden="true" />} onClick={() => void signOutAccount()}>{t("accountSignOut")}</GaButton>
    </GaArticleActions>
  </div>;
}

/** Sin sesión: qué plan hay en esta PC, para qué sirve una cuenta, y entrar o crearla. */
function SignIn() {
  const { t, locale } = useI18n();
  const pc = usePlanStatus();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<Exclude<AccountResult, "ok"> | null>(null);
  const formId = useId();
  const register = mode === "register";
  const ready = email.trim() !== "" && password !== "" && (!register || name.trim() !== "") && !working;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setWorking(true); setResult(null);
    const outcome = register ? await registerAccount({ name, email, password, language: locale }) : await signInAccount({ email, password });
    setWorking(false);
    if (outcome === "ok") { setPassword(""); setName(""); }
    else setResult(outcome);
  };
  return <div className="ga-account ga-stack">
    <GaFacts rows={[
      { label: t("accountPcLabel"), value: pc.text },
      ...(pc.keyEnd ? [{ label: t("accountKeyLabel"), value: `•••• ${pc.keyEnd}` }] : []),
    ]} />
    <p>{t("accountIntro")}</p>
    <div className="ga-segmented" role="group" aria-label={t("accountTitle")}>
      {(["signin", "register"] as const).map(option => <button key={option} type="button" aria-pressed={mode === option} onClick={() => { setMode(option); setResult(null); }}>
        {t(option === "signin" ? "accountSignIn" : "accountCreate")}
      </button>)}
    </div>
    <form id={formId} className="ga-stack" data-no-autofocus onSubmit={submit}>
      {register ? <label className="ga-field"><span>{t("accountName")}</span>
        <input value={name} maxLength={80} autoComplete="name" onChange={event => setName(event.target.value)} /></label> : null}
      <label className="ga-field"><span>{t("accountEmail")}</span>
        <input type="email" value={email} maxLength={254} autoComplete="email" onChange={event => setEmail(event.target.value)} /></label>
      <label className="ga-field"><span>{t(register ? "accountPasswordNew" : "accountPassword")}</span>
        <input type="password" value={password} maxLength={200} autoComplete={register ? "new-password" : "current-password"} onChange={event => setPassword(event.target.value)} /></label>
      {result ? <p className="ga-status is-error" role="status">{t(RESULT_TEXT[result])}</p> : null}
      {register ? null : <p className="ga-hint">{t("accountForgot")}</p>}
    </form>
    <GaArticleActions>
      <GaButton type="submit" form={formId} variant="primary" icon={register ? <UserPlus size={16} aria-hidden="true" /> : <LogIn size={16} aria-hidden="true" />} disabled={!ready}>
        {t(working ? "accountWorking" : register ? "accountCreate" : "accountSignIn")}</GaButton>
    </GaArticleActions>
  </div>;
}

/** «Mi cuenta» (vault/Tareas.md L3): la cuenta del jugador cuando existe; si no, cómo entrar o crearla. */
export default function AccountCard() {
  const account = useAccount();
  useEffect(() => { void refreshAccount(); }, []);
  return account ? <Profile account={account} /> : <SignIn />;
}
