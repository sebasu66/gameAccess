/**
 * Parental control through the AI (Seba, 2026-12-05): read it and change it, never behind the parent's back.
 *  - Reading is free: what is filtered, and the child's limits and games.
 *  - Changing needs the **parent's key** to be set, and every change opens the key dialog **in the app**: the parent types it
 *    there, on their own screen. The AI never sees or sends a password, and with no key set nothing can be changed.
 *  - All of parental control is PLUS (Seba, 2026-12-05): the filter and kid mode (Windows account, time limits, games). Changes edit the child's draft and, with `apply`, send it to
 *    Windows, which asks the parent for its own permission.
 */
import { loadAdminKey, requestParentKey } from "../accessRole";
import { getActivationTier } from "../activation";
import { getKidState, kidDays, loadKidFamily, setKidDay, setKidDraft, setKidGameMinutes, applyKidDraft, KidApplyError, toggleKidGame, type KidDayLimit } from "../kidMode";
import { getParentalState, loadParentalState, saveParentalPolicy, ParentalError, type ParentalLevel } from "../parentalControl";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { bool, num, str, ToolError, type McpTool } from "./tools";

const LEVELS: ParentalLevel[] = ["off", "adult-only", "strict"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;

async function readAll() {
  await Promise.all([loadParentalState(), loadKidFamily()]);
  const key = await loadAdminKey();
  const parental = getParentalState();
  const { draft, applied, dirty } = getKidState();
  return { key, parental, draft, applied, dirty };
}

export const parentalTools: McpTool[] = [
  {
    name: "parental_get",
    title: "Read parental control",
    description: "What parental control is set to now: `content_filter` (enabled, level off | adult-only | strict, hide_violence, and whether an old filter password exists), `parent_key` (whether the parent's key is set: without it the AI cannot change anything) and `kid` (the child's account: name, daily limits per day with the hours allowed, the games the child may play with their own daily minutes, and whether there are changes not yet applied to Windows). Read-only.",
    inputSchema: { type: "object", additionalProperties: false, properties: {} },
    annotations: { readOnlyHint: true },
    run: async () => {
      const { key, parental, draft, applied, dirty } = await readAll();
      const kid = applied ?? (draft.name ? draft : null);
      return {
        plan: getActivationTier() === "plus" ? "PLUS" : "BASE",
        content_filter: { enabled: parental.policy.enabled, level: parental.policy.level, hide_violence: parental.policy.hideViolence, legacy_password_set: parental.hasPassword },
        parent_key: { set: key.enabled },
        kid: kid ? {
          name: kid.name, applied_to_windows: Boolean(applied), unapplied_changes: dirty, enabled: kid.enabled,
          days: kidDays(kid).map((day, index) => ({ day: DAYS[index], minutes: day.minutes, from_hour: day.from, to_hour: day.to })),
          games: kid.games.map(game => ({ app_id: game.appId, name: game.name, daily_minutes: game.dailyMinutes || null })),
        } : null,
      };
    },
  },
  {
    name: "parental_set",
    title: "Change parental control",
    description: "Change parental control. **Every call opens the parent's key dialog in the app and waits for the parent to type it** (tell the player to look at the Game Access window); if they close it, nothing changes. Never ask the player for the key and never try to guess it: you cannot send it. It works only when the parent's key is set (`parental_get` → `parent_key.set`; setting it is what turns parental control on, in the parental control screen); otherwise tell the player to set it there first. All of it needs PLUS. Give only what must change. Content filter: `filter_level` (off | adult-only | strict), `hide_violence`. Child (an existing child account): `days` (a list of `{ day: sunday…saturday, minutes, from_hour, to_hour }`; 0 minutes = no limit), `game_minutes` (`{ app_id, minutes }`, 0 clears the game's own limit), `allow_games` / `block_games` (lists of app ids from the library). Changes to the child stay in the draft until `apply: true` sends them to Windows, which asks the parent for its own permission (tell the player to accept it).",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        filter_level: { type: "string", enum: LEVELS, description: "Content filter: off, adult-only (hides Valve's adult-only games) or strict (also some nudity)." },
        hide_violence: { type: "boolean", description: "Also hide games with frequent violence or gore." },
        days: { type: "array", items: { type: "object", additionalProperties: false, properties: { day: { type: "string", enum: [...DAYS] }, minutes: { type: "number" }, from_hour: { type: "number" }, to_hour: { type: "number" } }, required: ["day"] }, description: "The child's limits for those days only." },
        game_minutes: { type: "object", additionalProperties: false, properties: { app_id: { type: "number" }, minutes: { type: "number" } }, required: ["app_id", "minutes"], description: "A game's own daily minutes for the child (0 clears it)." },
        allow_games: { type: "array", items: { type: "number" }, description: "App ids of library games the child may play." },
        block_games: { type: "array", items: { type: "number" }, description: "App ids the child may no longer play." },
        apply: { type: "boolean", description: "Send the child's changes to Windows now (it asks the parent for permission)." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const level = str(args, "filter_level") as ParentalLevel | undefined;
      if (level && !LEVELS.includes(level)) throw new ToolError(`filter_level must be one of ${LEVELS.join(", ")}`, "bad_level");
      const violence = bool(args, "hide_violence");
      const days = Array.isArray(args.days) ? args.days as Record<string, unknown>[] : [];
      const gameMinutes = args.game_minutes && typeof args.game_minutes === "object" ? args.game_minutes as Record<string, unknown> : undefined;
      const allow = Array.isArray(args.allow_games) ? args.allow_games.filter((id): id is number => typeof id === "number") : [];
      const block = Array.isArray(args.block_games) ? args.block_games.filter((id): id is number => typeof id === "number") : [];
      const apply = bool(args, "apply") === true;
      const touchesKid = days.length > 0 || Boolean(gameMinutes) || allow.length > 0 || block.length > 0 || apply;
      if (!level && violence === undefined && !touchesKid) throw new ToolError("Nothing to change: give filter_level, hide_violence, days, game_minutes, allow_games, block_games or apply.", "nothing_to_change");

      const { key, parental, draft, applied, dirty } = await readAll();
      if (!key.enabled) throw new ToolError("The parent's key is not set, so the AI may not change parental control.", "parent_key_missing", "Tell the player to set the parent's key in Settings › Parental control; then try again.");
      // All of parental control is PLUS, and the parent's key is its one password (an older filter password is dropped when the key exists).
      if (getActivationTier() !== "plus") throw new ToolError("Parental control is part of PLUS.", "needs_plus");
      if (touchesKid) {
        if (!applied) throw new ToolError("There is no child account applied to Windows yet: creating one asks Windows for permission and is done by the player in Kid mode.", "no_kid");
        if (dirty) throw new ToolError("The player has changes in Kid mode that are not applied; the AI does not mix with them.", "kid_draft_dirty", "Ask the player to apply or discard them first.");
      }
      const day = (entry: Record<string, unknown>) => {
        const index = DAYS.indexOf(entry.day as (typeof DAYS)[number]);
        if (index < 0) throw new ToolError("days[].day must be sunday…saturday", "bad_day");
        const change: Partial<KidDayLimit> = {};
        const minutes = num(entry, "minutes", { min: 0, max: 1440 }); if (minutes !== undefined) change.minutes = Math.round(minutes);
        const from = num(entry, "from_hour", { min: 0, max: 24 }); if (from !== undefined) change.from = Math.round(from);
        const to = num(entry, "to_hour", { min: 0, max: 24 }); if (to !== undefined) change.to = Math.round(to);
        if (change.from !== undefined && change.to !== undefined && change.from >= change.to) throw new ToolError("from_hour must be before to_hour", "bad_hours");
        return { index, change };
      };
      const planned = days.map(day);

      // The parent decides here, on their own screen.
      if (!(await requestParentKey())) throw new ToolError("The parent did not type the key: nothing was changed.", "parent_declined");

      const done: string[] = [];
      try {
        if (level || violence !== undefined) {
          const policy = { ...parental.policy, ...(level ? { level, enabled: level !== "off" } : {}), ...(violence !== undefined ? { hideViolence: violence } : {}) };
          await saveParentalPolicy(policy);
          done.push("content filter");
        }
        if (touchesKid) {
          if (!libraryScanState().games.length) await scanLibrary().catch(() => undefined);
          for (const { index, change } of planned) setKidDay(index, change);
          if (planned.length) done.push("days");
          if (gameMinutes) {
            const appId = num(gameMinutes, "app_id"), minutes = num(gameMinutes, "minutes", { min: 0, max: 1440 });
            if (appId === undefined || minutes === undefined) throw new ToolError("game_minutes needs app_id and minutes", "bad_game_minutes");
            if (!getKidState().draft.games.some(game => game.appId === appId)) throw new ToolError(`The child may not play ${appId}: allow it first.`, "game_not_allowed");
            setKidGameMinutes(appId, Math.round(minutes));
            done.push("game minutes");
          }
          const library = libraryScanState().games;
          const mayPlay = (appId: number) => getKidState().draft.games.some(game => game.appId === appId);
          for (const appId of allow) {
            const game = library.find(item => item.app_id === appId);
            if (!game) throw new ToolError(`Game ${appId} is not in the library.`, "game_not_found");
            if (!mayPlay(appId)) toggleKidGame(game);
          }
          for (const appId of block) {
            const game = library.find(item => item.app_id === appId);
            if (game && mayPlay(appId)) toggleKidGame(game);
          }
          if (allow.length || block.length) done.push("games");
          if (apply) { await applyKidDraft(); done.push("applied to Windows"); }
          else setKidDraft({});
        }
      } catch (error) {
        if (error instanceof ToolError) throw error;
        if (error instanceof ParentalError) throw new ToolError(`Parental control refused the change (${error.code}).`, error.code);
        if (error instanceof KidApplyError) throw new ToolError(`Windows did not apply the child's changes (${error.code}).`, "kid_apply_failed", error.code === "cancelled" ? "The player closed Windows' permission question: ask them to accept it." : undefined);
        throw error;
      }
      return { ok: true, changed: done, pending_apply: touchesKid && !apply ? "The child's changes wait for apply: true." : undefined };
    },
  },
];
