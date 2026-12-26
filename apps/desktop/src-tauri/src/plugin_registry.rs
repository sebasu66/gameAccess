//! Plugin registry. Extracted without changing IPC contracts.

use std::{
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::Duration,
};

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub endpoint: String,
    #[serde(rename = "type")]
    pub plugin_type: String,
    #[serde(default)]
    pub executable: Option<String>,
    #[serde(default)]
    pub args: Option<Vec<String>>,
    #[serde(default)]
    pub cwd: Option<String>,
    #[serde(default)]
    pub autostart: Option<bool>,
    /// What the plugin does and where it comes from, in its own words (Settings › Plugins).
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub homepage: Option<String>,
    /// The player's on/off in Settings › Plugins, filled in here: a plugin that is off is not started or asked anything.
    #[serde(default = "plugin_on")]
    pub enabled: bool,
}

fn plugin_on() -> bool { true }

static MANAGED_PLUGIN_PROCESSES: Mutex<Vec<Child>> = Mutex::new(Vec::new());

pub struct PluginShutdownGuard;
impl Drop for PluginShutdownGuard {
    fn drop(&mut self) {
        stop_all_plugins();
    }
}

pub fn plugin_shutdown_guard() -> PluginShutdownGuard {
    PluginShutdownGuard
}

/// Where a script plugin installed from a link lives: one folder per plugin (docs/PLUGIN_SCRIPT_FORMAT.md).
pub(crate) fn script_plugins_root() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|local| PathBuf::from(local).join("gameAccess").join("plugins"))
}

pub fn plugin_directories() -> Vec<PathBuf> {
    let mut dirs = Vec::new();

    // 1. Next to the GameAccess executable (plugins folder next to binary)
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            let next_to_exe = parent.join("plugins");
            if !dirs.contains(&next_to_exe) {
                dirs.push(next_to_exe);
            }
        }
    }

    // 2. Current working directory
    if let Ok(cwd) = std::env::current_dir() {
        let cwd_plugins = cwd.join("plugins");
        if !dirs.contains(&cwd_plugins) {
            dirs.push(cwd_plugins);
        }
        // The example provider and the checkout's plugins are development aids: an installed app only uses
        // the plugins next to it and the ones installed in its data folder.
        let example_provider = cwd.join("examples/source-provider");
        if cfg!(debug_assertions) && !dirs.contains(&example_provider) {
            dirs.push(example_provider);
        }
    }

    let dev_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../plugins");
    if cfg!(debug_assertions) && !dirs.contains(&dev_root) {
        dirs.push(dev_root);
    }

    // 3. User APPDATA / local share
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        if cfg!(target_os = "macos") {
            format!("{}/Library/Application Support", std::env::var("HOME").unwrap_or_default())
        } else {
            format!("{}/.local/share", std::env::var("HOME").unwrap_or_default())
        }
    });
    let app_data_plugins = PathBuf::from(app_data).join("GameAccess").join("plugins");
    if !dirs.contains(&app_data_plugins) {
        dirs.push(app_data_plugins);
    }

    if let Some(root) = script_plugins_root() {
        if !dirs.contains(&root) {
            dirs.push(root);
        }
    }

    dirs
}

/// `--no-plugins` on the command line (or `GAMEACCESS_NO_PLUGINS=1`): the app runs as if no plugin were installed.
/// No plugin is started, listed to the app or asked anything, so a run shows in the log whether everything still
/// works without one. A plugin process left running by an earlier session is not used either.
pub(crate) fn plugins_disabled() -> bool {
    plugins_disabled_by(std::env::args(), std::env::var("GAMEACCESS_NO_PLUGINS").ok())
}

fn plugins_disabled_by(args: impl IntoIterator<Item = String>, variable: Option<String>) -> bool {
    args.into_iter().any(|arg| arg == "--no-plugins")
        || variable.is_some_and(|value| matches!(value.trim(), "1" | "true" | "yes"))
}

pub fn get_registered_plugins_with_paths() -> Vec<(PluginManifest, PathBuf)> {
    if plugins_disabled() {
        return Vec::new();
    }
    let mut results = Vec::new();
    let mut seen_ids = std::collections::HashSet::new();

    for dir in plugin_directories() {
        if !dir.exists() {
            continue;
        }

        // Direct json files in plugins/
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() && path.extension().map_or(false, |ext| ext == "json") {
                    if let Ok(content) = std::fs::read_to_string(&path) {
                        if let Ok(mut manifest) = serde_json::from_str::<PluginManifest>(&content) {
                            if !seen_ids.contains(&manifest.id) {
                                auto_detect_executable(&mut manifest, &dir);
                                seen_ids.insert(manifest.id.clone());
                                results.push((manifest, dir.clone()));
                            }
                        }
                    }
                } else if path.is_dir() {
                    // Subdirectory (e.g. plugins/torrent-provider/)
                    if let Ok(sub_entries) = std::fs::read_dir(&path) {
                        for sub_entry in sub_entries.flatten() {
                            let sub_path = sub_entry.path();
                            if sub_path.is_file() && sub_path.extension().map_or(false, |ext| ext == "json") {
                                if let Ok(content) = std::fs::read_to_string(&sub_path) {
                                    if let Ok(mut manifest) = serde_json::from_str::<PluginManifest>(&content) {
                                        if !seen_ids.contains(&manifest.id) {
                                            auto_detect_executable(&mut manifest, &path);
                                            seen_ids.insert(manifest.id.clone());
                                            results.push((manifest, path.clone()));
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // A script plugin takes the place of the older program with its id: that one is neither started nor listed.
    let scripts = crate::script_plugins::ids();
    results.retain(|(manifest, _)| !scripts.contains(&manifest.id));
    results
}

/// Where the plugins turned off are kept: outside their folders, so an update or reinstall keeps the choice.
fn off_list_path() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|appdata| PathBuf::from(appdata).join("GameAccess").join("plugins-off.json"))
}

pub(crate) fn plugins_off() -> Vec<String> {
    off_list_path().and_then(|path| std::fs::read_to_string(path).ok()).and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default()
}

/// The list after turning `id` on or off (kept sorted, no repeats).
fn with_plugin(mut off: Vec<String>, id: &str, on: bool) -> Vec<String> {
    off.retain(|item| item != id);
    if !on { off.push(id.to_string()); off.sort(); }
    off
}

/// An installed plugin starts turned on, whatever was chosen before it was removed.
pub(crate) fn turn_on(id: &str) {
    let off = plugins_off();
    if !off.iter().any(|item| item == id) { return; }
    if let Some(path) = off_list_path() {
        if let Ok(text) = serde_json::to_string(&with_plugin(off, id, true)) { let _ = std::fs::write(path, text); }
    }
}

fn auto_detect_executable(manifest: &mut PluginManifest, folder: &Path) {
    if manifest.executable.is_some() {
        return;
    }

    let candidates = [
        "Game Access Torrent Provider.exe",
        "main.exe", "provider.exe", "start.bat", "run.bat", "main.js", "index.js",
    ];
    for candidate in candidates {
        let p = folder.join(candidate);
        if p.is_file() {
            manifest.executable = Some(candidate.to_string());
            break;
        }
    }
}

#[tauri::command]
pub(crate) fn get_registered_plugins() -> Vec<PluginManifest> {
    let off = plugins_off();
    get_registered_plugins_with_paths()
        .into_iter()
        .map(|(manifest, _)| PluginManifest { enabled: !off.contains(&manifest.id), ..manifest })
        .collect()
}

/// Settings › Plugins, the on/off switch. Off: the plugin's programs are closed and it stays closed on the next start.
/// On: it starts again. A process started by hand from outside its folder is not closed (it is simply not asked anything).
#[tauri::command]
pub(crate) async fn set_plugin_enabled(id: String, on: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = off_list_path().ok_or("No se encontró la carpeta de datos.")?;
        let list = with_plugin(plugins_off(), &id, on);
        if let Some(parent) = path.parent() { std::fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
        std::fs::write(&path, serde_json::to_string(&list).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        if on {
            start_registered_plugins();
        } else if let Some((_, folder)) = get_registered_plugins_with_paths().into_iter().find(|(manifest, _)| manifest.id == id) {
            if let Ok(target) = folder.canonicalize() { stop_processes_in(&target); }
        }
        let _ = crate::activity_log::append_narration_lines(vec![format!("Plugin '{id}' turned {}.", if on { "on" } else { "off" })], "PLUGINS".into(), "INFO".into());
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

/// Settings, the plugin's tab, "Uninstall": stops it and deletes its folder. Only a plugin installed in the data folder
/// (APPDATA\GameAccess\plugins\<its folder>), never one next to the app or a development checkout.
#[tauri::command]
pub(crate) fn uninstall_plugin(id: String) -> Result<(), String> {
    if let Some(folder) = crate::script_plugins::folder_of(&id) {
        return crate::script_plugins::uninstall(&id, &folder);
    }
    let root = std::env::var_os("APPDATA")
        .map(|appdata| PathBuf::from(appdata).join("GameAccess").join("plugins"))
        .and_then(|root| root.canonicalize().ok())
        .ok_or("No hay plugins instalados en esta PC.")?;
    let (_, folder) = get_registered_plugins_with_paths()
        .into_iter()
        .find(|(manifest, _)| manifest.id == id)
        .ok_or("El plugin no está instalado.")?;
    let target = folder.canonicalize().map_err(|error| error.to_string())?;
    if target.parent() != Some(root.as_path()) {
        return Err("Este plugin no se instaló desde Game Access: hay que borrarlo a mano.".into());
    }
    stop_all_plugins();
    stop_processes_in(&target);
    let mut failure = None;
    for _ in 0..10 {
        match std::fs::remove_dir_all(&target) {
            Ok(()) => { failure = None; break; }
            Err(error) => { failure = Some(error); std::thread::sleep(Duration::from_millis(500)); }
        }
    }
    start_registered_plugins();
    match failure {
        Some(error) => Err(format!("No se pudo borrar la carpeta del plugin: {error}")),
        None => Ok(()),
    }
}

/// Ends every process whose program is inside `folder` (a plugin may have started its own helpers).
pub(crate) fn stop_processes_in(folder: &Path) {
    let plain = folder.to_string_lossy().trim_start_matches(r"\\?\").replace('\'', "''");
    let script = format!("Get-Process | Where-Object {{ $_.Path -and $_.Path.StartsWith('{plain}\\', [StringComparison]::OrdinalIgnoreCase) }} | Stop-Process -Force");
    let mut command = Command::new("powershell");
    command.args(["-NoProfile", "-NonInteractive", "-Command", &script]).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    let _ = command.status();
    std::thread::sleep(Duration::from_millis(800));
}

pub fn is_endpoint_alive(endpoint: &str) -> bool {
    let health_url = format!("{}/api/health", endpoint.trim_end_matches('/'));
    reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(400))
        .build()
        .and_then(|client| client.get(&health_url).send())
        .map_or(false, |res| res.status().is_success() || res.status().as_u16() == 404)
}

pub fn start_registered_plugins() {
    if plugins_disabled() {
        let _ = crate::activity_log::append_narration_lines(
            vec!["Plugins disabled (--no-plugins): none is started, listed or asked this session.".to_string()],
            "PLUGINS".into(),
            "INFO".into(),
        );
        return;
    }
    let plugins = get_registered_plugins_with_paths();
    let off = plugins_off();
    for (manifest, folder) in plugins {
        if manifest.autostart == Some(false) || off.contains(&manifest.id) {
            continue;
        }

        if is_endpoint_alive(&manifest.endpoint) {
            let _ = crate::activity_log::append_narration_lines(
                vec![format!("Plugin '{}' is already online at {}", manifest.name, manifest.endpoint)],
                "PLUGINS".into(),
                "INFO".into(),
            );
            continue;
        }

        if let Some(ref exec) = manifest.executable {
            let exec_path = folder.join(exec);
            let cwd = manifest.cwd.as_ref()
                .map(|c| folder.join(c))
                .unwrap_or_else(|| folder.clone());

            let args = manifest.args.as_deref().unwrap_or(&[]);
            spawn_plugin_process(&exec_path, args, &cwd, &manifest.name);
        }
    }
}

fn spawn_plugin_process(exec_path: &Path, args: &[String], cwd: &Path, plugin_name: &str) {
    if !exec_path.exists() {
        return;
    }

    let is_bat = exec_path.extension().map_or(false, |ext| ext == "bat" || ext == "cmd");
    let is_js = exec_path.extension().map_or(false, |ext| ext == "js");

    let mut cmd = if is_bat {
        let mut c = Command::new("cmd.exe");
        c.args(["/C", exec_path.to_str().unwrap_or_default()]);
        c.args(args);
        c
    } else if is_js {
        let mut c = Command::new("node");
        c.arg(exec_path);
        c.args(args);
        c
    } else {
        let mut c = Command::new(exec_path);
        c.args(args);
        c
    };

    cmd.current_dir(cwd);
    // Plugins started by Game Access are background services: a plugin that has its own window keeps it closed.
    cmd.env("GAMEACCESS_PLUGIN_HOST", "1");
    cmd.stdin(Stdio::null());
    cmd.stdout(Stdio::null());
    cmd.stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    match cmd.spawn() {
        Ok(child) => {
            let pid = child.id();
            let _ = crate::activity_log::append_narration_lines(
                vec![format!("Started plugin '{}' (PID: {})", plugin_name, pid)],
                "PLUGINS".into(),
                "INFO".into(),
            );
            if let Ok(mut list) = MANAGED_PLUGIN_PROCESSES.lock() {
                list.push(child);
            }
        }
        Err(err) => {
            let _ = crate::activity_log::append_narration_lines(
                vec![format!("Failed to start plugin '{}' ({:?}): {}", plugin_name, exec_path, err)],
                "PLUGINS".into(),
                "WARN".into(),
            );
        }
    }
}

pub fn stop_all_plugins() {
    if let Ok(mut processes) = MANAGED_PLUGIN_PROCESSES.lock() {
        for child in processes.iter_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
        processes.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_off_list_keeps_each_plugin_once() {
        let off = with_plugin(vec!["b".into()], "a", false);
        assert_eq!(off, vec!["a", "b"]);
        assert_eq!(with_plugin(off.clone(), "a", false), vec!["a", "b"]);
        assert_eq!(with_plugin(off, "a", true), vec!["b"]);
    }

    #[test]
    fn the_no_plugins_flag_or_variable_disables_plugins() {
        let args = |list: &[&str]| list.iter().map(|a| a.to_string()).collect::<Vec<_>>();
        assert!(plugins_disabled_by(args(&["GameAccess.exe", "--no-plugins"]), None));
        assert!(plugins_disabled_by(args(&["GameAccess.exe"]), Some("1".into())));
        assert!(!plugins_disabled_by(args(&["GameAccess.exe", "--launch-game", "400"]), None));
        assert!(!plugins_disabled_by(args(&["GameAccess.exe"]), Some("0".into())));
    }
}
