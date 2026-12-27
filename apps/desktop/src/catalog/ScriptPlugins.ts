import { invoke } from "@tauri-apps/api/core";

/** The plugins written as a script (docs/PLUGIN_SCRIPT_FORMAT.md): the app keeps their settings and runs them. */
export interface LocalizedText { es: string; en: string }
export interface ScriptPluginForm {
  id: string; name: string; version: string; description?: LocalizedText | null; homepage?: string | null; enabled: boolean;
  settings: { id: string; title: LocalizedText; hint?: LocalizedText | null; items: string[] }[];
}

export const scriptPluginForms = () => invoke<ScriptPluginForm[]>("script_plugin_forms").then(found => found ?? []).catch(() => [] as ScriptPluginForm[]);
export const setScriptPluginValue = (pluginId: string, setting: string, value: string, add: boolean) =>
  invoke<ScriptPluginForm>("script_plugin_set", { pluginId, setting, value, add });
/** Runs it now, after turning it on or off. */
export const refreshScriptPlugin = (pluginId: string) => invoke<void>("script_plugin_refresh", { pluginId });
