import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { GaButton } from "./components/ga/Buttons";
import { useI18n } from "./i18n";
import { requestParentKey } from "./accessRole";
import { forgetThisPc, disconnectWebAis, requestPairCode, RELAY_URL, setOnlineEnabled, useMcpOnline } from "./mcp/online";

type Status = { tone: "ok" | "warn" | "error"; text: string } | null;
const hasTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/**
 * Settings › AI control › the web (src/mcp/online.ts, docs/MCP_ONLINE.md): a switch, the address to add in the web AI and, for
 * an AI on another device, a code. Built from the same pieces as the local door above it (mcp-settings.css).
 */
export default function McpOnline() {
  const { t } = useI18n();
  const online = useMcpOnline();
  const [status, setStatus] = useState<Status>(null);
  const [copied, setCopied] = useState(false);
  const address = `${RELAY_URL}/mcp`;
  const key = online.status === "needs_account" ? "mcpOnlineStateNeedAccount" : online.status === "needs_plus" ? "mcpOnlineStateNeedPlus"
    : online.status === "online" ? "mcpOnlineStateOnline" : online.status === "connecting" ? "mcpOnlineStateConnecting" : "mcpOnlineStateOff";
  const tone = online.status === "online" ? "is-ok" : online.status === "off" ? "is-warn" : online.status === "connecting" ? "" : "is-error";
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopied(true); } catch (error) { setStatus({ tone: "error", text: String(error) }); }
  };
  // With parental control on, turning it on needs the parent's key (its dialog opens): the app's one password.
  const turnOn = async () => {
    if (!(await requestParentKey())) { setStatus({ tone: "warn", text: t("mcpParentKeyNeeded") }); return; }
    setStatus(null);
    setOnlineEnabled(true);
  };
  const code = online.code && online.code.until > Date.now() ? online.code.text : "";
  if (!hasTauri()) return null;

  return <>
    <div className="ga-settings-group ga-mcp-card">
      <div className="ga-mcp-text">
        <span className="ga-label">{t("mcpOnlineTitle")}</span>
        <p className="ga-hint">{t("mcpOnlineHint")}</p>
        <p role="status" className={`ga-status ${tone}`}>{online.status === "error" ? t("mcpOnlineStateError", { error: online.message }) : t(key)}</p>
      </div>
      <div className="ga-mcp-actions">
        {online.enabled
          ? <GaButton onClick={() => setOnlineEnabled(false)}>{t("mcpTurnOff")}</GaButton>
          : <GaButton variant="primary" onClick={() => void turnOn()}>{t("mcpTurnOn")}</GaButton>}
      </div>
    </div>

    {online.enabled && online.status === "online" ? <>
      <div className="ga-settings-group ga-mcp-card">
        <div className="ga-mcp-text">
          <span className="ga-label">{t("mcpOnlineAddress")}</span>
          <p className="ga-hint">{t("mcpOnlineAddressHint")}</p>
          <p className="ga-hint">{address}</p>
        </div>
        <div className="ga-mcp-actions">
          <GaButton icon={copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} onClick={() => void copy()}>{t(copied ? "mcpCopiedShort" : "mcpCopy")}</GaButton>
        </div>
      </div>

      <div className="ga-settings-group ga-mcp-card">
        <div className="ga-mcp-text">
          <span className="ga-label">{t("mcpOnlineCodeTitle")}</span>
          <p className="ga-hint">{t("mcpOnlineCodeHint")}</p>
          {code ? <p role="status" className="ga-status is-ok">{t("mcpOnlineCodeShown", { code })}</p> : null}
        </div>
        <div className="ga-mcp-actions">
          <GaButton onClick={() => requestPairCode()}>{t("mcpOnlineCodeButton")}</GaButton>
        </div>
      </div>

      <div className="ga-settings-group ga-mcp-card">
        <div className="ga-mcp-actions">
          <GaButton onClick={() => { if (disconnectWebAis()) setStatus({ tone: "ok", text: t("mcpOnlineDisconnected") }); }}>{t("mcpOnlineDisconnect")}</GaButton>
          <GaButton onClick={() => void forgetThisPc().then(() => setStatus({ tone: "ok", text: t("mcpOnlineForgotten") }))}>{t("mcpOnlineForget")}</GaButton>
        </div>
      </div>
    </> : null}
    {status ? <p role="status" className={`ga-status is-${status.tone}`}>{status.text}</p> : null}
  </>;
}
