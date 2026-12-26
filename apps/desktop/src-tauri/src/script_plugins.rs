//! Download-source plugins written as a script (docs/PLUGIN_SCRIPT_FORMAT.md): a folder with `manifest.json` and one
//! `.js` file, run in a hidden window that cannot call Game Access or use the network by itself. It runs when the app
//! opens and every `refreshMinutes`, and then the window closes.

use crate::source_index::lists::{self, ListEntry, ListLink};
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{atomic::{AtomicUsize, Ordering}, mpsc, Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::Emitter;

#[path = "script_plugin_folder.rs"]
mod folder;
pub(crate) use folder::{folder_of, ids, install, package, uninstall};

#[path = "script_plugin_net.rs"]
mod net;
#[path = "script_plugin_pages.rs"]
mod pages;
#[path = "script_plugin_seeds.rs"]
mod seeds;

/// The scheduler, woken when a plugin's settings change.
static WAKE: Mutex<Option<mpsc::Sender<String>>> = Mutex::new(None);
/// How long a game's sources wait for the trackers.
const SEEDS_DEADLINE: Duration = Duration::from_secs(4);

pub const CHANGED_EVENT: &str = "gameaccess:script-sources";
const BRIDGE: &str = include_str!("script_plugin_bridge.js");
const MAX_MESSAGE: usize = 80 * 1024 * 1024;
const MAX_LIST_ENTRIES: usize = 500_000;
const RUN_LIMIT: Duration = Duration::from_secs(1800);
const SILENCE_LIMIT: Duration = Duration::from_secs(180);

#[derive(serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    schema: u32,
    id: String,
    name: String,
    #[serde(default)]
    version: String,
    #[serde(default)]
    description: Option<Text>,
    #[serde(default)]
    homepage: Option<String>,
    #[serde(rename = "type")]
    kind: String,
    script: String,
    hosts: Vec<String>,
    refresh_minutes: u64,
    #[serde(default)]
    settings: Vec<Setting>,
}

#[derive(serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Setting { id: String, title: Text, #[serde(default)] hint: Option<Text>, #[serde(default)] default: Vec<String>, #[serde(default)] grants_hosts: bool }

#[derive(serde::Serialize, serde::Deserialize, Clone)]
struct Text { es: String, en: String }

#[derive(Clone)]
struct Plugin { manifest: Manifest, folder: PathBuf }

fn log(level: &str, text: String) {
    let _ = crate::activity_log::append_narration_lines(vec![text], "PLUGINS".into(), level.into());
}

fn valid(manifest: &Manifest) -> bool {
    let plain = |text: &str, extra: &str| !text.is_empty() && text.len() <= 64 && !text.starts_with('.') && text.chars().all(|c| c.is_ascii_alphanumeric() || extra.contains(c));
    manifest.schema == 1 && manifest.kind == "source_provider" && plain(&manifest.id, "-") && plain(&manifest.script, "-._") && manifest.script.ends_with(".js")
}

/// Script plugins that are installed and turned on.
fn installed() -> Vec<Plugin> {
    let off = crate::plugin_registry::plugins_off();
    present().into_iter().filter(|p| !off.contains(&p.manifest.id)).collect()
}

/// Every installed one, on or off.
fn present() -> Vec<Plugin> {
    if crate::plugin_registry::plugins_disabled() { return Vec::new(); }
    let mut found: Vec<Plugin> = Vec::new();
    for folder in crate::plugin_registry::plugin_directories().iter().filter_map(|dir| std::fs::read_dir(dir).ok()).flatten().flatten().map(|entry| entry.path()) {
        let Ok(text) = std::fs::read_to_string(folder.join("manifest.json")) else { continue };
        let Ok(manifest) = serde_json::from_str::<Manifest>(text.trim_start_matches('\u{feff}')) else { continue };
        if valid(&manifest) && folder.join(&manifest.script).is_file() && !found.iter().any(|p| p.manifest.id == manifest.id) {
            found.push(Plugin { manifest, folder });
        }
    }
    found
}

/// The settings the player saved (`settings.json` in the plugin's folder) or the manifest's defaults, and the hosts
/// that follow from them. Only addresses the player wrote add hosts, never anything that was downloaded.
fn settings_and_hosts(plugin: &Plugin) -> (HashMap<String, Vec<String>>, Vec<String>) {
    let saved: HashMap<String, Vec<String>> = std::fs::read_to_string(plugin.folder.join("settings.json")).ok()
        .and_then(|text| serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()).unwrap_or_default();
    let mut hosts: Vec<String> = plugin.manifest.hosts.iter().map(|h| h.to_ascii_lowercase()).collect();
    let mut values = HashMap::new();
    for setting in &plugin.manifest.settings {
        let value = saved.get(&setting.id).unwrap_or(&setting.default).clone();
        if setting.grants_hosts {
            hosts.extend(value.iter().filter_map(|item| tauri::Url::parse(item).ok()?.host_str().map(str::to_ascii_lowercase)));
        }
        values.insert(setting.id.clone(), value);
    }
    (values, hosts)
}

#[derive(serde::Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Message {
    Ready {},
    Fetch { url: String, #[serde(default)] options: net::FetchOptions },
    Page { url: String },
    Capture { url: String, #[serde(default)] script: String },
    Resolved { result: Resolved },
    Emit { batch: Batch },
    Sha256 { text: String },
    Log { level: String, text: String },
    Done { summary: Summary },
    Fail { error: String },
}

#[derive(serde::Deserialize)]
struct Batch {
    schema: u32,
    kind: String,
    list: String,
    revision: String,
    full: bool,
    last: bool,
    added: Vec<serde_json::Value>,
    removed: Vec<String>,
}

#[derive(serde::Deserialize)]
struct Summary { schema: u32, kind: String, lists: Vec<ListState>, #[serde(default)] profiles: Option<serde_json::Value> }

/// Where a chosen download really is.
#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Resolved {
    schema: u32,
    kind: String,
    url: String,
    mode: String,
    #[serde(default)]
    headers: HashMap<String, String>,
    #[serde(default)]
    file_name: Option<String>,
    #[serde(default)]
    size_bytes: Option<u64>,
}

fn checked(mut result: Resolved) -> Result<Resolved, String> {
    let known = result.url.starts_with("magnet:?") || result.url.starts_with("https://") || result.url.starts_with("http://");
    if result.schema != 1 || result.kind != "resolved" || !known || result.url.len() > 32_768 || !["direct", "browser"].contains(&result.mode.as_str()) {
        return Err("The plugin's answer does not follow the format".into());
    }
    // Only what a file host asks for to hand over a file.
    result.headers.retain(|name, value| ["cookie", "user-agent", "referer", "authorization"].contains(&name.to_ascii_lowercase().as_str())
        && value.len() <= 4096 && !value.contains(['\r', '\n']));
    Ok(result)
}

#[derive(serde::Deserialize)]
struct ListState { list: String, status: String, error: Option<String> }

fn is_key(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// An entry that does not fit the format is left out by itself, and so is a single bad link.
fn entry(value: &serde_json::Value) -> Option<ListEntry> {
    let text = |name: &str| value.get(name).and_then(|v| v.as_str()).unwrap_or("").trim();
    let (key, title, source) = (text("key"), text("title"), text("source"));
    if (!key.is_empty() && !is_key(key)) || title.is_empty() || title.len() > 4096 || source.len() > 512 { return None; }
    let links: Vec<ListLink> = value.get("links")?.as_array()?.iter().take(1000).filter_map(|link| {
        let url = link.get("url")?.as_str()?.trim();
        let known = url.starts_with("magnet:?") || url.starts_with("https://") || url.starts_with("http://");
        let size = link.get("size").and_then(|v| v.as_str()).unwrap_or("");
        (known && url.len() <= 32_768).then(|| ListLink { url: url.to_string(), size: size.chars().take(64).collect() })
    }).collect();
    if links.is_empty() { return None; }
    let key = if key.is_empty() { crate::source_index::compute_source_key(source, title) } else { key.to_string() };
    Some(ListEntry { key, title: title.into(), source: source.into(), links,
        multiplayer: value.get("multiplayer").and_then(|v| v.as_bool()).unwrap_or(false), uploaded_at: text("uploadedAt").chars().take(64).collect() })
}

#[derive(Default)]
struct Pending { revision: String, full: bool, added: Vec<ListEntry>, removed: Vec<String>, dropped: usize }

#[derive(Default)]
struct Run { pending: HashMap<String, Pending>, changed: bool, new_downloads: Vec<i64> }

impl Run {
    /// Batches of a list are kept aside and reach the database together, with the last one.
    fn emit(&mut self, plugin: &Plugin, batch: Batch) -> Result<(), String> {
        if batch.schema != 1 || batch.kind != "batch" || batch.list.is_empty() || batch.list.len() > 2048 || batch.revision.is_empty() || batch.revision.len() > 128
            || batch.added.len() > 5000 || batch.removed.len() > 5000 || !batch.removed.iter().all(|key| is_key(key)) {
            return Err("The batch does not follow the format".into());
        }
        if !self.pending.contains_key(&batch.list) && self.pending.len() >= 200 { return Err("Too many lists at once".into()); }
        let pending = self.pending.entry(batch.list.clone()).or_insert_with(|| Pending { revision: batch.revision.clone(), full: batch.full, ..Default::default() });
        if pending.revision != batch.revision || pending.full != batch.full { return Err("A list changed revision between batches".into()); }
        for value in &batch.added {
            match entry(value) { Some(item) => pending.added.push(item), None => pending.dropped += 1 }
        }
        pending.removed.extend(batch.removed);
        if pending.added.len() + pending.removed.len() > MAX_LIST_ENTRIES { self.pending.remove(&batch.list); return Err("The list is too large".into()); }
        if !batch.last { return Ok(()); }
        let done = self.pending.remove(&batch.list).unwrap_or_default();
        let started = Instant::now();
        let new = crate::catalog_cache::with_catalog_conn(|conn| {
            lists::apply_list(conn, &plugin.manifest.id, &batch.list, &done.revision, done.full, &done.added, &done.removed)
        })?;
        log("INFO", format!("Plugin '{}' · list saved: +{} / -{} entries, {} discarded, {} ms.", plugin.manifest.name, done.added.len(), done.removed.len(), done.dropped, started.elapsed().as_millis()));
        self.changed = true;
        self.new_downloads.extend(new);
        Ok(())
    }

    fn finish(&mut self, plugin: &Plugin, summary: Summary) -> Result<(), String> {
        if summary.schema != 1 || summary.kind != "summary" { return Err("The summary does not follow the format".into()); }
        if let Some(profiles) = &summary.profiles {
            let data = profiles.to_string();
            if data.len() <= 2 * 1024 * 1024 { crate::catalog_cache::with_catalog_conn(|conn| lists::save_profiles(conn, &plugin.manifest.id, &data))?; }
        }
        for state in &summary.lists {
            match state.status.as_str() {
                "removed" => {
                    crate::catalog_cache::with_catalog_conn(|conn| lists::remove_list(conn, &plugin.manifest.id, &state.list))?;
                    self.changed = true;
                }
                // The list's address is not logged: it may carry a token.
                "failed" => log("WARN", format!("Plugin '{}' · a list failed and keeps what it had: {}", plugin.manifest.name, state.error.as_deref().unwrap_or("no reason given"))),
                _ => {}
            }
        }
        Ok(())
    }
}

/// Page messages are cut into navigations; this puts them together again.
#[derive(Default)]
struct Assembly { id: u64, data: String }

fn receive(assembly: &mut Assembly, query: &str) -> Result<Option<(u64, Message)>, String> {
    let mut parts = query.splitn(4, '&').map(|part| part.split_once('=').map(|(_, v)| v).unwrap_or(""));
    let mut number = || parts.next().and_then(|v| v.parse::<u64>().ok()).ok_or("Unreadable message");
    let (id, index, total) = (number()?, number()?, number()?);
    let data = parts.next().ok_or("Unreadable message")?;
    if index == 0 { *assembly = Assembly { id, data: String::new() }; }
    if assembly.id != id || assembly.data.len() + data.len() > MAX_MESSAGE { return Err("Message too large or out of order".into()); }
    assembly.data.push_str(data);
    if index + 1 < total { return Ok(None); }
    let text = crate::plugin_install::percent_decode(&std::mem::take(&mut assembly.data)).ok_or("Unreadable message")?;
    Ok(Some((id, serde_json::from_str(&text).map_err(|e| format!("Message outside the format: {e}"))?)))
}

fn reply(window: &tauri::WebviewWindow, id: u64, answer: Result<serde_json::Value, String>) {
    let (ok, value) = match answer { Ok(value) => (true, value), Err(error) => (false, serde_json::Value::String(error)) };
    let _ = window.eval(&format!("window.__gaReply({id},{ok},{value})"));
}

/// The window can post messages to the app's IPC handler, which stops the whole app on a page without a web address;
/// that channel is switched off before any plugin code runs.
#[cfg(windows)]
fn close_message_channel(window: &tauri::WebviewWindow) -> Result<(), String> {
    let (done, wait) = mpsc::channel();
    window.with_webview(move |webview| {
        let result = unsafe { webview.controller().CoreWebView2().and_then(|core| core.Settings()).and_then(|settings| settings.SetIsWebMessageEnabled(false)) };
        let _ = done.send(result.map_err(|e| e.to_string()));
    }).map_err(|e| e.to_string())?;
    wait.recv_timeout(Duration::from_secs(10)).map_err(|_| "The plugin window did not answer".to_string())??;
    // The setting takes effect with the next page.
    window.navigate(tauri::Url::parse("about:blank").map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn close_message_channel(_window: &tauri::WebviewWindow) -> Result<(), String> {
    Err("Script plugins only run on Windows".into())
}

/// What one opening of the window is for.
enum Task<'a> { Update(&'a mut Run), Resolve { url: String, source: String, answer: &'a mut Option<Resolved> } }

fn run_in(app: &tauri::AppHandle, window: &tauri::WebviewWindow, plugin: &Plugin, incoming: &mpsc::Receiver<String>, mut task: Task) -> Result<(), String> {
    close_message_channel(window)?;
    std::thread::sleep(Duration::from_millis(300));
    while incoming.try_recv().is_ok() {}
    let source = std::fs::read_to_string(plugin.folder.join(&plugin.manifest.script)).map_err(|e| e.to_string())?;
    let (settings, hosts) = settings_and_hosts(plugin);
    let job = match &task {
        Task::Update(_) => serde_json::json!({ "settings": settings, "revisions": crate::catalog_cache::with_catalog_conn(|conn| lists::revisions(conn, &plugin.manifest.id))? }),
        Task::Resolve { url, source, .. } => serde_json::json!({ "settings": settings, "resolve": { "url": url, "source": source } }),
    };
    let fetching = Arc::new(AtomicUsize::new(0));
    let (started, mut heard) = (Instant::now(), Instant::now());
    let mut assembly = Assembly::default();
    let mut ready = false;
    loop {
        if !ready { window.eval(BRIDGE).map_err(|e| e.to_string())?; }
        let query = match incoming.recv_timeout(Duration::from_millis(250)) {
            Ok(query) => query,
            Err(mpsc::RecvTimeoutError::Disconnected) => return Err("The plugin window closed".into()),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                let silent = heard.elapsed() > if ready { SILENCE_LIMIT } else { Duration::from_secs(20) };
                if (silent && fetching.load(Ordering::SeqCst) == 0) || started.elapsed() > RUN_LIMIT { return Err("The plugin stopped answering".into()); }
                continue;
            }
        };
        heard = Instant::now();
        let message = receive(&mut assembly, &query)?;
        window.eval("window.__gaAck()").map_err(|e| e.to_string())?;
        let Some((id, message)) = message else { continue };
        match message {
            Message::Ready {} if !ready => {
                ready = true;
                window.eval(&source).map_err(|e| e.to_string())?;
                window.eval(&format!("window.__gaRun({job})")).map_err(|e| e.to_string())?;
            }
            Message::Ready {} => {}
            Message::Fetch { .. } | Message::Page { .. } | Message::Capture { .. } => {
                if fetching.load(Ordering::SeqCst) >= 8 { reply(window, id, Err("Too many requests at once".into())); continue; }
                fetching.fetch_add(1, Ordering::SeqCst);
                let (app, window, hosts, fetching) = (app.clone(), window.clone(), hosts.clone(), fetching.clone());
                std::thread::spawn(move || {
                    let answer = match message {
                        Message::Fetch { url, options } => net::fetch(&url, &options, &hosts).and_then(|a| serde_json::to_value(a).map_err(|e| e.to_string())),
                        Message::Page { url } => pages::read(&app, &url, &hosts).map(Into::into),
                        Message::Capture { url, script } => pages::capture_download(&app, &url, &script, &hosts).map(Into::into),
                        _ => Err("Unknown request".into()),
                    };
                    reply(&window, id, answer);
                    fetching.fetch_sub(1, Ordering::SeqCst);
                });
            }
            // The page is not a secure context, so it has no `crypto.subtle` for the entry keys.
            Message::Sha256 { text } => reply(window, id, Ok(format!("{:x}", <sha2::Sha256 as sha2::Digest>::digest(text.as_bytes())).into())),
            Message::Emit { batch } => {
                let saved = match &mut task { Task::Update(run) => run.emit(plugin, batch), Task::Resolve { .. } => Err("Lists are only sent by an update".into()) };
                reply(window, id, saved.map(|_| serde_json::Value::Null));
            }
            Message::Log { level, text } => {
                let level = if level.eq_ignore_ascii_case("warn") || level.eq_ignore_ascii_case("error") { "WARN" } else { "INFO" };
                log(level, format!("Plugin '{}' says: {}", plugin.manifest.name, text.chars().take(500).collect::<String>()));
                reply(window, id, Ok(serde_json::Value::Null));
            }
            Message::Done { summary } => return match &mut task { Task::Update(run) => run.finish(plugin, summary), Task::Resolve { .. } => Err("Not an update".into()) },
            Message::Resolved { result } => return match &mut task { Task::Resolve { answer, .. } => { **answer = Some(checked(result)?); Ok(()) } Task::Update(_) => Err("Not asked to resolve".into()) },
            Message::Fail { error } => return Err(error.chars().take(500).collect()),
        }
    }
}

/// Opens the plugin's window, does one task in it and closes it.
fn in_window(app: &tauri::AppHandle, plugin: &Plugin, task: Task) -> Result<(), String> {
    let (send, incoming) = mpsc::channel::<String>();
    let send = Mutex::new(send);
    let label = format!("script-plugin-{}", uuid::Uuid::new_v4());
    tauri::Url::parse("about:blank").map_err(|e| e.to_string()).and_then(|blank| {
        tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::External(blank))
            .visible(false).focused(false).skip_taskbar(true).incognito(true)
            .on_navigation(move |url| {
                if url.scheme() == "gaplugin" {
                    if let (Some(query), Ok(send)) = (url.query(), send.lock()) { let _ = send.send(query.to_string()); }
                    return false;
                }
                url.as_str() == "about:blank"
            })
            .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
            .on_download(|_, _| false)
            .build().map_err(|e| e.to_string())
    }).and_then(|window| {
        let result = run_in(app, &window, plugin, &incoming, task);
        let _ = window.destroy();
        result
    })
}

fn update(app: &tauri::AppHandle, plugin: &Plugin) {
    let started = Instant::now();
    let mut run = Run::default();
    match in_window(app, plugin, Task::Update(&mut run)) {
        Ok(()) => log("INFO", format!("Plugin '{}' updated in {} ms.", plugin.manifest.name, started.elapsed().as_millis())),
        Err(error) => log("WARN", format!("Plugin '{}' did not finish: {error}", plugin.manifest.name)),
    }
    if run.changed { let _ = app.emit_to("main", CHANGED_EVENT, serde_json::json!({ "plugin": plugin.manifest.name, "newDownloads": run.new_downloads })); }
}

/// Runs each plugin when the app opens and again when its interval has passed; the delivery of one that was removed
/// or turned off leaves the catalog.
pub fn start(app: tauri::AppHandle) {
    let (wake, woken) = mpsc::channel::<String>();
    if let Ok(mut slot) = WAKE.lock() { *slot = Some(wake); }
    std::thread::spawn(move || {
        let mut last: HashMap<String, Instant> = HashMap::new();
        std::thread::sleep(Duration::from_secs(8));
        loop {
            let plugins = installed();
            let ids: Vec<String> = plugins.iter().map(|p| p.manifest.id.clone()).collect();
            // The catalog database may not be there yet on a first start: tried again on the next turn.
            match crate::catalog_cache::with_catalog_conn(|conn| lists::keep_only(conn, &ids)) {
                Ok(removed) => {
                    if removed { let _ = app.emit_to("main", CHANGED_EVENT, serde_json::json!({ "newDownloads": [] })); }
                    for plugin in &plugins {
                        let interval = Duration::from_secs(plugin.manifest.refresh_minutes.clamp(30, 10_080) * 60);
                        if last.get(&plugin.manifest.id).map_or(true, |at| at.elapsed() >= interval) {
                            last.insert(plugin.manifest.id.clone(), Instant::now());
                            update(&app, plugin);
                        }
                    }
                    last.retain(|id, _| ids.contains(id));
                }
                Err(error) => log("WARN", format!("Script plugins wait for the catalog database: {error}")),
            }
            if let Ok(id) = woken.recv_timeout(Duration::from_secs(60)) { last.remove(&id); }
        }
    });
}

#[derive(serde::Serialize)]
pub struct ScriptSources { ready: bool, sources: Vec<ScriptSource> }

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptSource {
    title: String, url: String, size: String, score: f64, source_name: String, plugin_name: String, plugin_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    seeds: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    execution_profile: Option<serde_json::Value>,
}

/// What the saved lists offer for a game (none for `app_id` 0, which only asks whether a script plugin has delivered).
#[tauri::command]
pub(crate) async fn script_sources(app_id: i64) -> Result<ScriptSources, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let names: HashMap<String, String> = installed().into_iter().map(|p| (p.manifest.id, p.manifest.name)).collect();
        if names.is_empty() { return Ok(ScriptSources { ready: false, sources: Vec::new() }); }
        let ids: Vec<String> = names.keys().cloned().collect();
        let (ready, rows, profiles) = crate::catalog_cache::with_catalog_conn(|conn| {
            let ready = lists::has_lists(conn)?;
            let rows = if app_id == 0 { Vec::new() } else { lists::sources_for(conn, app_id, &ids)? };
            let mut profiles = HashMap::new();
            for id in ids.iter().filter(|id| rows.iter().any(|row| &row.plugin_id == *id)) {
                if let Some(data) = lists::profiles(conn, id)?.and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok()) { profiles.insert(id.clone(), data); }
            }
            Ok((ready, rows, profiles))
        })?;
        // Asked outside the database lock: the trackers take seconds.
        let magnets: Vec<String> = rows.iter().filter(|row| row.url.starts_with("magnet:")).map(|row| row.url.clone()).collect();
        let sharing = seeds::lookup(&magnets, SEEDS_DEADLINE);
        Ok(ScriptSources { ready, sources: rows.into_iter().map(|s| {
            let execution_profile = profiles.get(&s.plugin_id).and_then(|data| {
                [data.pointer(&format!("/games/{app_id}")), data.get("sources").and_then(|v| v.get(&s.source_name)), data.get("default")]
                    .into_iter().flatten().next().cloned()
            });
            ScriptSource { plugin_name: names.get(&s.plugin_id).cloned().unwrap_or_default(), seeds: sharing.get(&s.url).copied(), execution_profile,
                plugin_id: s.plugin_id, title: s.title, url: s.url, size: s.size, score: s.score, source_name: s.source_name }
        }).collect() })
    }).await.map_err(|e| e.to_string())?
}

/// Asks the plugin where a chosen page link's file is.
#[tauri::command]
pub(crate) async fn script_resolve(app: tauri::AppHandle, plugin_id: String, url: String, source: String) -> Result<Resolved, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let plugin = installed().into_iter().find(|p| p.manifest.id == plugin_id).ok_or("The plugin is not installed or is off")?;
        let mut answer = None;
        in_window(&app, &plugin, Task::Resolve { url, source, answer: &mut answer })?;
        answer.ok_or_else(|| "The plugin did not answer".to_string())
    }).await.map_err(|e| e.to_string())?
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginForm { id: String, name: String, version: String, description: Option<Text>, homepage: Option<String>, enabled: bool, settings: Vec<FormList> }

#[derive(serde::Serialize)]
pub struct FormList { id: String, title: Text, hint: Option<Text>, items: Vec<String> }

fn form(plugin: &Plugin, enabled: bool) -> PluginForm {
    let (values, _) = settings_and_hosts(plugin);
    let m = &plugin.manifest;
    PluginForm { id: m.id.clone(), name: m.name.clone(), version: m.version.clone(), description: m.description.clone(), homepage: m.homepage.clone(), enabled,
        settings: m.settings.iter().map(|s| FormList { id: s.id.clone(), title: s.title.clone(), hint: s.hint.clone(), items: values.get(&s.id).cloned().unwrap_or_default() }).collect() }
}

/// Settings › Plugins: the script plugins and the lists each one declares.
#[tauri::command]
pub(crate) async fn script_plugin_forms() -> Result<Vec<PluginForm>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let off = crate::plugin_registry::plugins_off();
        present().iter().map(|p| form(p, !off.contains(&p.manifest.id))).collect()
    }).await.map_err(|e| e.to_string())
}

/// Adds or removes one value of a list the player edits, and updates the plugin right away.
#[tauri::command]
pub(crate) async fn script_plugin_set(plugin_id: String, setting: String, value: String, add: bool) -> Result<PluginForm, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let plugin = present().into_iter().find(|p| p.manifest.id == plugin_id).ok_or("The plugin is not installed")?;
        let declared = plugin.manifest.settings.iter().find(|s| s.id == setting).ok_or("Unknown setting")?;
        let value = value.trim().to_string();
        // A list that opens sites to the plugin only takes https addresses.
        if add && (value.is_empty() || value.len() > 2048 || (declared.grants_hosts && !tauri::Url::parse(&value).is_ok_and(|u| u.scheme() == "https" && u.host_str().is_some()))) {
            return Err("Only https addresses can be added".to_string());
        }
        let (mut values, _) = settings_and_hosts(&plugin);
        let list = values.entry(setting).or_default();
        list.retain(|item| item != &value);
        if add { if list.len() >= 100 { return Err("Too many entries".into()); } list.push(value); }
        std::fs::write(plugin.folder.join("settings.json"), serde_json::to_string_pretty(&values).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        wake(&plugin.manifest.id);
        let enabled = !crate::plugin_registry::plugins_off().contains(&plugin.manifest.id);
        Ok(form(&plugin, enabled))
    }).await.map_err(|e| e.to_string())?
}

/// Runs the scheduler now (a plugin turned on, or with new settings).
#[tauri::command]
pub(crate) fn script_plugin_refresh(plugin_id: String) { wake(&plugin_id); }

fn wake(plugin_id: &str) {
    if let Some(sender) = WAKE.lock().ok().and_then(|slot| slot.clone()) { let _ = sender.send(plugin_id.to_string()); }
}
