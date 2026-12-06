import ActivityCard from "../activity/ActivityCard";
import type { Notice } from "../activity/activityFeed";
import { useI18n } from "../i18n";
import { useOpeningSettled } from "../centralDialog/openingSettled";
import { useMcpWork } from "./activity";
import "./mcp-working.css";

/**
 * The floating card that says the player's AI is working and which command it is running (Seba, 2026-12-06). It is the same card
 * as every notice (ActivityCard), near the bottom and in the middle, where the player is looking, not in the far corner. It is not
 * something to press: it goes by itself a moment after the last command ends.
 */
export default function McpWorking() {
  const { t } = useI18n();
  const work = useMcpWork();
  const opened = useOpeningSettled();
  if (!work || !opened) return null;
  const running = work.running > 0;
  const notice: Notice = { id: "mcp-working", category: "app", title: t("mcpWorkingTitle"), count: running ? work.running : 1, text: work.title, tone: running ? "info" : "done", running, at: 0, actions: [] };
  return <div className="ga-ai-working" role="status" aria-live="polite" aria-label={t("mcpWorkingTitle")} data-running={running || undefined}>
    <ActivityCard notice={notice} withImage={false} time={t("mcpWorkingNow")}>
      <code className="ga-ai-working-command">{work.name}</code>
    </ActivityCard>
  </div>;
}
