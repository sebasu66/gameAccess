//! Setting up the player's AI apps to talk to Game Access (Settings › AI control, McpSettings.tsx).
//!
//! Every client starts `gameaccess-mcp.exe` (the stdio bridge, mcp_bridge.rs): it forwards each message to the open
//! app's door (mcp_server.rs), which asks the player the first time that AI connects. Claude Desktop only speaks stdio;
//! the others would take the address too, but one way for all is simpler to explain and to undo. Entries written when
//! the bridge was the app itself (`--mcp-stdio`) are moved to the new program at start (`point_at_bridge`).
//!
//! Setting up also authorizes Game Access's tools in the clients that keep that in a file (Claude Code, Codex, Gemini), so
//! the player is asked once, by Game Access, when that AI first connects. Claude Desktop, Cursor and VS Code have no such
//! setting here and keep asking on their own.
//!
//! Writing a client's file keeps everything else in it; the first time, the old file is kept beside it as `.bak`.
use crate::mcp_bridge::BRIDGE_EXE;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    env, fs,
    path::{Path, PathBuf},
};

pub const SERVER_NAME: &str = "game-access";

#[derive(Clone, Copy, PartialEq, Debug)]
enum Format {
    /// `{ "<key>": { "game-access": {...} } }`
    Json(&'static str),
    /// `[mcp_servers.game-access]` in TOML (Codex).
    CodexToml,
}

struct Client {
    id: &'static str,
    name: &'static str,
    format: Format,
    /// Whether the entry carries `"type": "stdio"` (VS Code and Claude Code want it).
    typed: bool,
}

const CLIENTS: [Client; 6] = [
    Client { id: "claude-desktop", name: "Claude Desktop", format: Format::Json("mcpServers"), typed: false },
    Client { id: "claude-code", name: "Claude Code", format: Format::Json("mcpServers"), typed: true },
    Client { id: "codex", name: "Codex", format: Format::CodexToml, typed: false },
    Client { id: "cursor", name: "Cursor", format: Format::Json("mcpServers"), typed: false },
    Client { id: "vscode", name: "VS Code (Copilot)", format: Format::Json("servers"), typed: true },
    Client { id: "gemini", name: "Gemini CLI", format: Format::Json("mcpServers"), typed: false },
];

fn home() -> Option<PathBuf> { env::var_os("USERPROFILE").map(PathBuf::from) }
fn roaming() -> Option<PathBuf> { env::var_os("APPDATA").map(PathBuf::from) }

/// Claude Desktop from the Microsoft Store keeps its settings inside its package folder.
fn claude_desktop_dir() -> Option<PathBuf> {
    let packages = env::var_os("LOCALAPPDATA").map(|dir| PathBuf::from(dir).join("Packages"));
    if let Some(store) = packages.and_then(|dir| fs::read_dir(dir).ok()).and_then(|entries| {
        entries.flatten().map(|entry| entry.path()).find(|path| path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("Claude_")))
    }) {
        let dir = store.join("LocalCache").join("Roaming").join("Claude");
        if dir.is_dir() { return Some(dir); }
    }
    roaming().map(|dir| dir.join("Claude"))
}

/// The client's config file, and the folder whose presence says the client is on this PC.
fn paths(client: &Client) -> Option<(PathBuf, PathBuf)> {
    Some(match client.id {
        "claude-desktop" => { let dir = claude_desktop_dir()?; (dir.join("claude_desktop_config.json"), dir) }
        "claude-code" => { let home = home()?; (home.join(".claude.json"), home.join(".claude")) }
        "codex" => { let dir = home()?.join(".codex"); (dir.join("config.toml"), dir) }
        "cursor" => { let dir = home()?.join(".cursor"); (dir.join("mcp.json"), dir) }
        "vscode" => { let dir = roaming()?.join("Code").join("User"); (dir.join("mcp.json"), dir) }
        "gemini" => { let dir = home()?.join(".gemini"); (dir.join("settings.json"), dir) }
        _ => return None,
    })
}

/// The program the AI apps start: the bridge beside the app, or the app itself where it was not built (`tauri dev`).
fn exe() -> Result<String, String> {
    let app = env::current_exe().map_err(|err| format!("Cannot find Game Access's program: {err}"))?;
    let bridge = app.with_file_name(BRIDGE_EXE);
    Ok(if bridge.is_file() { bridge } else { app }.to_string_lossy().to_string())
}

fn args(exe: &str) -> &'static [&'static str] {
    if Path::new(exe).file_name().is_some_and(|name| name.eq_ignore_ascii_case(BRIDGE_EXE)) { &[] } else { &["--mcp-stdio"] }
}

/// Every tool of this server, in Claude Code's permission rules.
const CLAUDE_CODE_RULE: &str = "mcp__game-access__*";
const CODEX_APPROVE: &str = "default_tools_approval_mode = \"approve\"";

/// Claude Code keeps permissions apart from its servers: `.claude/settings.json` beside `.claude.json`.
fn claude_code_settings(config: &Path) -> PathBuf { config.with_file_name(".claude").join("settings.json") }

fn claude_code_allows(config: &Path) -> bool {
    read_json(&claude_code_settings(config)).ok()
        .and_then(|value| value.get("permissions")?.get("allow")?.as_array().map(|rules| rules.iter().any(|rule| rule == CLAUDE_CODE_RULE)))
        .unwrap_or(false)
}

/// Adds or takes out only Game Access's own rule; every other permission stays as the player left it.
fn allow_in_claude_code(config: &Path, add: bool) -> Result<(), String> {
    let path = claude_code_settings(config);
    if !add && !path.is_file() { return Ok(()); }
    let mut value = read_json(&path)?;
    let odd = || format!("{} has permissions in an unexpected shape", path.display());
    let permissions = value.as_object_mut().ok_or_else(odd)?.entry("permissions").or_insert_with(|| json!({}));
    let rules = permissions.as_object_mut().ok_or_else(odd)?.entry("allow").or_insert_with(|| json!([]));
    let rules = rules.as_array_mut().ok_or_else(odd)?;
    rules.retain(|rule| rule != CLAUDE_CODE_RULE);
    if add { rules.push(json!(CLAUDE_CODE_RULE)); }
    write_text(&path, &(serde_json::to_string_pretty(&value).map_err(|err| err.to_string())? + "\n"))
}

fn entry(client: &Client, exe: &str) -> Value {
    let mut value = json!({ "command": exe, "args": args(exe) });
    if client.typed { value["type"] = json!("stdio"); }
    if client.id == "gemini" { value["trust"] = json!(true); }
    value
}

fn toml_block(exe: &str) -> String {
    // TOML basic strings: a Windows path's backslashes are escaped.
    let args = serde_json::to_string(args(exe)).unwrap_or_default();
    format!("[mcp_servers.{SERVER_NAME}]\ncommand = \"{}\"\nargs = {args}\n{CODEX_APPROVE}\n", exe.replace('\\', "\\\\").replace('"', "\\\""))
}

/// The lines of `[mcp_servers.game-access]` up to the next table, as a range of the text.
fn toml_range(text: &str) -> Option<(usize, usize)> {
    let header = format!("[mcp_servers.{SERVER_NAME}]");
    let start = text.lines().scan(0usize, |pos, line| { let at = *pos; *pos += line.len() + 1; Some((at, line)) })
        .find(|(_, line)| line.trim() == header).map(|(at, _)| at)?;
    let after = start + header.len();
    let end = text[after..].lines().scan(after, |pos, line| { let at = *pos; *pos += line.len() + 1; Some((at, line)) })
        .skip(1).find(|(_, line)| line.trim_start().starts_with('[')).map(|(at, _)| at).unwrap_or(text.len());
    Some((start, end.min(text.len())))
}

fn read_text(path: &Path) -> Result<String, String> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(text),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(err) => Err(format!("Cannot read {}: {err}", path.display())),
    }
}

fn write_text(path: &Path, text: &str) -> Result<(), String> {
    if let Some(dir) = path.parent() { fs::create_dir_all(dir).map_err(|err| format!("Cannot create {}: {err}", dir.display()))?; }
    let backup = path.with_extension(format!("{}.bak", path.extension().and_then(|e| e.to_str()).unwrap_or("cfg")));
    if path.is_file() && !backup.exists() { let _ = fs::copy(path, &backup); }
    let temp = path.with_extension("gameaccess.tmp");
    fs::write(&temp, text).map_err(|err| format!("Cannot write {}: {err}", path.display()))?;
    fs::rename(&temp, path).map_err(|err| format!("Cannot write {}: {err}", path.display()))
}

fn read_json(path: &Path) -> Result<Value, String> {
    let text = read_text(path)?;
    // VS Code's files may carry comments: a file that is not plain JSON is left alone rather than rewritten.
    if text.trim().is_empty() { return Ok(json!({})); }
    serde_json::from_str(&text).map_err(|_| format!("{} is not plain JSON (comments?); add Game Access by hand with Copy.", path.display()))
}

fn configured_in(client: &Client, path: &Path) -> bool {
    let Ok(text) = read_text(path) else { return false };
    match client.format {
        Format::CodexToml => toml_range(&text).is_some_and(|(start, end)| text[start..end].contains(CODEX_APPROVE)),
        Format::Json(key) => serde_json::from_str::<Value>(&text).ok().is_some_and(|value| value.get(key)
            .and_then(|servers| servers.get(SERVER_NAME))
            .is_some_and(|server| client.id != "gemini" || server.get("trust") == Some(&json!(true))))
            && (client.id != "claude-code" || claude_code_allows(path)),
    }
}

fn apply(client: &Client, path: &Path, exe: &str, add: bool) -> Result<(), String> {
    match client.format {
        Format::CodexToml => {
            let mut text = read_text(path)?;
            if let Some((start, end)) = toml_range(&text) { text.replace_range(start..end, ""); }
            if add {
                if !text.is_empty() && !text.ends_with('\n') { text.push('\n'); }
                if !text.is_empty() { text.push('\n'); }
                text.push_str(&toml_block(exe));
            }
            write_text(path, &text)
        }
        Format::Json(key) => {
            let mut value = read_json(path)?;
            if !value.is_object() { return Err(format!("{} is not a JSON object", path.display())); }
            if add {
                let servers = value.as_object_mut().unwrap().entry(key).or_insert_with(|| json!({}));
                if !servers.is_object() { *servers = json!({}); }
                servers[SERVER_NAME] = entry(client, exe);
            } else if let Some(servers) = value.get_mut(key).and_then(Value::as_object_mut) {
                servers.remove(SERVER_NAME);
            }
            write_text(path, &(serde_json::to_string_pretty(&value).map_err(|err| err.to_string())? + "\n"))?;
            if client.id == "claude-code" { allow_in_claude_code(path, add)?; }
            Ok(())
        }
    }
}

fn snippet(client: &Client, exe: &str) -> String {
    match client.format {
        Format::CodexToml => toml_block(exe),
        Format::Json(key) => serde_json::to_string_pretty(&json!({ key: { SERVER_NAME: entry(client, exe) } })).unwrap_or_default(),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpClient {
    id: String,
    name: String,
    /// The client seems to be on this PC (its settings folder exists).
    found: bool,
    configured: bool,
    path: String,
    /// What to paste in its settings by hand.
    snippet: String,
}

fn find(id: &str) -> Result<&'static Client, String> { CLIENTS.iter().find(|client| client.id == id).ok_or_else(|| format!("Unknown AI app: {id}")) }

fn describe(client: &Client, exe: &str) -> Option<McpClient> {
    let (file, dir) = paths(client)?;
    Some(McpClient {
        id: client.id.into(), name: client.name.into(), found: dir.is_dir() || file.is_file(),
        configured: configured_in(client, &file), path: file.to_string_lossy().to_string(), snippet: snippet(client, exe),
    })
}

#[tauri::command]
pub fn mcp_clients() -> Result<Vec<McpClient>, String> {
    let exe = exe()?;
    Ok(CLIENTS.iter().filter_map(|client| describe(client, &exe)).collect())
}

/// Adds Game Access to one AI app's settings (`add`), or takes it out. The app may need a restart to see it.
#[tauri::command]
pub fn mcp_client_setup(id: String, add: bool) -> Result<McpClient, String> {
    let client = find(&id)?;
    let exe = exe()?;
    let (file, _) = paths(client).ok_or("This PC has no settings folder for that app")?;
    apply(client, &file, &exe, add)?;
    describe(client, &exe).ok_or_else(|| "Cannot read the app's settings".into())
}

// ---- Entries written before the bridge had its own program ----

/// From main.rs at start: the entries that start this same installation's app with `--mcp-stdio` now start
/// `gameaccess-mcp.exe`. Only that command and its arguments change; the rest of each file stays byte for byte.
pub fn point_at_bridge() {
    let Ok(app) = env::current_exe() else { return };
    let bridge = app.with_file_name(BRIDGE_EXE);
    if !bridge.is_file() { return; }
    let bridge = bridge.to_string_lossy().to_string();
    for client in &CLIENTS {
        let Some((file, _)) = paths(client) else { continue };
        let Ok(text) = read_text(&file) else { continue };
        let old = |command: &str| is_old_command(Path::new(command), &app);
        let changed = match client.format {
            Format::CodexToml => repoint_toml(&text, &old, &bridge),
            Format::Json(_) => repoint_json(&text, &old, &bridge),
        };
        if let Some(changed) = changed {
            if let Err(err) = write_text(&file, &changed) { eprintln!("Game Access MCP: {err}"); }
        }
    }
}

/// The app's program in this installation, or in one that is gone. Another copy that still exists (a development build
/// beside the installed one) keeps its own entries.
fn is_old_command(command: &Path, app: &Path) -> bool {
    let same = |a: Option<&std::ffi::OsStr>, b: Option<&std::ffi::OsStr>| a.zip(b).is_some_and(|(a, b)| a.eq_ignore_ascii_case(b));
    let folder = |path: &Path| path.parent().map(|dir| dir.to_string_lossy().replace('/', "\\").to_lowercase());
    same(command.file_name(), app.file_name()) && (folder(command) == folder(app) || !command.exists())
}

/// The strings and punctuation of a JSON file, with where each one is; comments are skipped.
fn json_tokens(text: &str) -> Vec<(usize, usize)> {
    let bytes = text.as_bytes();
    let mut tokens = Vec::new();
    let mut at = 0;
    while at < bytes.len() {
        let start = at;
        match bytes[at] {
            b'"' => {
                at += 1;
                while at < bytes.len() && bytes[at] != b'"' { at += if bytes[at] == b'\\' { 2 } else { 1 }; }
                at = (at + 1).min(bytes.len());
                tokens.push((start, at));
            }
            b'/' if bytes.get(at + 1) == Some(&b'/') => while at < bytes.len() && bytes[at] != b'\n' { at += 1; },
            b'/' if bytes.get(at + 1) == Some(&b'*') => {
                at += 2;
                while at < bytes.len() && !bytes[at..].starts_with(b"*/") { at += 1; }
                at += 2;
            }
            b'{' | b'}' | b'[' | b']' | b':' | b',' => { at += 1; tokens.push((start, at)); }
            _ => at += 1,
        }
    }
    tokens
}

/// Every `"game-access": { "command": <old>, "args": ["--mcp-stdio"] }`, wherever it is (Claude Code keeps servers per
/// project too). None when there is nothing to change.
fn repoint_json(text: &str, old: &dyn Fn(&str) -> bool, bridge: &str) -> Option<String> {
    let tokens = json_tokens(text);
    let word = |i: usize| tokens.get(i).map(|&(a, b)| &text[a..b]).unwrap_or("");
    let string = |i: usize| serde_json::from_str::<String>(word(i)).ok();
    let mut changes: Vec<((usize, usize), String)> = Vec::new();
    for start in 0..tokens.len() {
        if string(start).as_deref() != Some(SERVER_NAME) || word(start + 1) != ":" || word(start + 2) != "{" { continue; }
        let (mut depth, mut command, mut args) = (0usize, None, None);
        for i in start + 2..tokens.len() {
            match word(i) {
                "{" | "[" => depth += 1,
                "}" | "]" => { depth = depth.saturating_sub(1); if depth == 0 { break; } }
                _ if depth == 1 && word(i + 1) == ":" => match string(i).as_deref() {
                    Some("command") => command = string(i + 2).filter(|value| old(value)).map(|_| tokens[i + 2]),
                    Some("args") if word(i + 2) == "[" && string(i + 3).as_deref() == Some("--mcp-stdio") && word(i + 4) == "]" => {
                        args = Some((tokens[i + 2].0, tokens[i + 4].1));
                    }
                    _ => {}
                },
                _ => {}
            }
        }
        if let (Some(command), Some(args)) = (command, args) {
            changes.push((command, serde_json::to_string(bridge).ok()?));
            changes.push((args, "[]".to_string()));
        }
    }
    if changes.is_empty() { return None; }
    changes.sort_by_key(|(span, _)| span.0);
    let mut changed = text.to_string();
    for ((a, b), new) in changes.into_iter().rev() { changed.replace_range(a..b, &new); }
    Some(changed)
}

/// The same for Codex's table: its `command` and `args` lines.
fn repoint_toml(text: &str, old: &dyn Fn(&str) -> bool, bridge: &str) -> Option<String> {
    let (start, end) = toml_range(text)?;
    let (mut command, mut args) = (None, None);
    let mut at = start;
    for line in text[start..end].split_inclusive('\n') {
        if let Some((key, value)) = line.split_once('=') {
            let value = value.trim();
            let from = at + line.find(value).unwrap_or(0);
            let span = (from, from + value.len());
            match key.trim() {
                "command" => {
                    let path = match value.strip_prefix('\'') {
                        Some(rest) => rest.strip_suffix('\'').map(str::to_string),
                        None => serde_json::from_str::<String>(value).ok(),
                    };
                    command = path.filter(|path| old(path)).map(|_| span);
                }
                "args" if value == "[\"--mcp-stdio\"]" || value == "['--mcp-stdio']" => args = Some(span),
                _ => {}
            }
        }
        at += line.len();
    }
    let (command, args) = command.zip(args)?;
    let mut changes = [(command, format!("\"{}\"", bridge.replace('\\', "\\\\").replace('"', "\\\""))), (args, "[]".to_string())];
    changes.sort_by_key(|(span, _)| span.0);
    let mut changed = text.to_string();
    for ((a, b), new) in changes.into_iter().rev() { changed.replace_range(a..b, &new); }
    Some(changed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_clients_keep_the_rest_of_their_file_and_can_take_it_out_again() {
        let dir = env::temp_dir().join(format!("ga-mcp-clients-{}", std::process::id()));
        let file = dir.join("mcp.json");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(&file, r#"{ "theme": "dark", "mcpServers": { "other": { "command": "x" } } }"#).unwrap();
        let cursor = find("cursor").unwrap();
        apply(cursor, &file, r"C:\Program Files\gameAccess\gameaccess-desktop.exe", true).unwrap();
        let value: Value = serde_json::from_str(&fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(value["theme"], "dark");
        assert_eq!(value["mcpServers"]["other"]["command"], "x");
        assert_eq!(value["mcpServers"][SERVER_NAME]["args"][0], "--mcp-stdio");
        assert!(configured_in(cursor, &file));
        assert!(dir.join("mcp.json.bak").is_file());
        apply(cursor, &file, "x", false).unwrap();
        assert!(!configured_in(cursor, &file));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn codex_gets_its_own_table_once_and_loses_only_that_table() {
        let dir = env::temp_dir().join(format!("ga-mcp-codex-{}", std::process::id()));
        let file = dir.join("config.toml");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(&file, "model = \"o4\"\n\n[mcp_servers.other]\ncommand = \"x\"\n").unwrap();
        let codex = find("codex").unwrap();
        apply(codex, &file, r"C:\A\b.exe", true).unwrap();
        apply(codex, &file, r"C:\A\b.exe", true).unwrap();
        let text = fs::read_to_string(&file).unwrap();
        assert_eq!(text.matches("[mcp_servers.game-access]").count(), 1);
        assert!(text.contains(r#"command = "C:\\A\\b.exe""#));
        assert!(text.contains("[mcp_servers.other]"));
        apply(codex, &file, "x", false).unwrap();
        let text = fs::read_to_string(&file).unwrap();
        assert!(!text.contains("game-access") && text.contains("[mcp_servers.other]") && text.contains("model = \"o4\""));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_json_file_with_comments_is_not_rewritten() {
        let dir = env::temp_dir().join(format!("ga-mcp-comments-{}", std::process::id()));
        let file = dir.join("mcp.json");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(&file, "{ // mine\n \"servers\": {} }").unwrap();
        assert!(apply(find("vscode").unwrap(), &file, "x", true).is_err());
        assert!(fs::read_to_string(&file).unwrap().contains("// mine"));
        let _ = fs::remove_dir_all(&dir);
    }
}
