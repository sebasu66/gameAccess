//! Game Access as an MCP server (Seba, 2026-11-09): the player connects their own AI (Claude, Codex, Cursor...) and
//! asks it for things, such as suggesting new games, making room on the disk or uninstalling a game. It is the installed
//! app itself, not a copy for tests, and it is off until the player turns it on in Settings.
//!
//! This file is only the door: Streamable HTTP on 127.0.0.1 (MCP 2025-06-18, one JSON answer per request, no SSE
//! stream), the player's yes to each AI and the on/off switch. The tools live in the interface (src/mcp), so an AI goes through the
//! same code as the buttons and the screen follows what it does: a `tools/list` or `tools/call` is handed to the window
//! as the "gameaccess:mcp-request" event and waits for its answer (`mcp_reply`).
//!
//! Who can come in (Seba, 2026-12-08: no token any more): any AI on this PC (127.0.0.1), and never a web page: a request
//! with an Origin header is refused, so a site open in a browser cannot reach the app even if it guesses the port. The
//! first time an AI comes in under a name (`clientInfo.name` of its `initialize`), Game Access asks the player in its own
//! window; a yes is kept (`allowed`, Settings › AI control lists them and can take one out), a no ends that connection.
//! `initialize` answers with an `Mcp-Session-Id` and every request after it must carry it, so nothing reaches the tools
//! without going through that question. The online door (relay, src/mcp/online.ts) keeps its own consent and is not this.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    env, fs, io,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc, Arc, Mutex, OnceLock,
    },
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter};

pub const DEFAULT_PORT: u16 = 38160;
const PROTOCOL_VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];
const REQUEST_EVENT: &str = "gameaccess:mcp-request";
/// How long a tool may take in the window. Long work (a download) starts and answers at once; this is for a hung page.
const TOOL_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_BODY: usize = 4 * 1024 * 1024;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Settings {
    enabled: bool,
    port: u16,
    /// Actions that delete or take a lot of room ask the player in the app first.
    confirm: bool,
    /// The developer tools (any app command, any frontend function, reading and driving the screen). Off by default.
    #[serde(default)]
    developer: bool,
    /// The AIs the player said yes to, by the name they give in `initialize`.
    #[serde(default)]
    allowed: Vec<String>,
}

impl Default for Settings {
    fn default() -> Self { Settings { enabled: false, port: DEFAULT_PORT, confirm: true, developer: false, allowed: Vec::new() } }
}

#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct McpState {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub url: String,
    pub confirm: bool,
    pub developer: bool,
    /// The AIs on this PC the player allowed.
    pub allowed: Vec<String>,
    /// Why it is on but not running (the port is taken...). Empty when fine.
    pub error: String,
}

struct Running { port: u16, stop: Arc<AtomicBool> }

static APP: OnceLock<AppHandle> = OnceLock::new();
static RUNNING: Mutex<Option<Running>> = Mutex::new(None);
static LAST_ERROR: Mutex<String> = Mutex::new(String::new());
static PENDING: OnceLock<Mutex<HashMap<u64, mpsc::Sender<Result<Value, String>>>>> = OnceLock::new();
static NEXT_ID: AtomicU64 = AtomicU64::new(1);
/// The window listens for requests (it says so once its tools are registered).
static BRIDGE_READY: AtomicBool = AtomicBool::new(false);
/// Open connections: `Mcp-Session-Id` → the AI's name. Kept in memory; a restart makes every AI say hello again.
static SESSIONS: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
/// One question at a time: two connections of the same new AI ask once.
static ASKING: Mutex<()> = Mutex::new(());
const MAX_SESSIONS: usize = 256;

fn pending() -> &'static Mutex<HashMap<u64, mpsc::Sender<Result<Value, String>>>> { PENDING.get_or_init(|| Mutex::new(HashMap::new())) }
fn sessions() -> &'static Mutex<HashMap<String, String>> { SESSIONS.get_or_init(|| Mutex::new(HashMap::new())) }

fn folder() -> Result<PathBuf, String> {
    let base = env::var_os("LOCALAPPDATA").ok_or("Windows application data is unavailable")?;
    Ok(PathBuf::from(base).join("GameAccess").join("mcp"))
}

fn read_settings() -> Settings {
    folder().ok().and_then(|dir| fs::read(dir.join("settings.json")).ok()).and_then(|data| serde_json::from_slice(&data).ok()).unwrap_or_default()
}

fn write_settings(settings: &Settings) -> Result<(), String> {
    let dir = folder()?;
    fs::create_dir_all(&dir).map_err(|err| format!("Cannot create the folder: {err}"))?;
    let data = serde_json::to_vec_pretty(settings).map_err(|err| err.to_string())?;
    let temp = dir.join("settings.tmp");
    fs::write(&temp, data).map_err(|err| format!("Cannot save the MCP settings: {err}"))?;
    fs::rename(&temp, dir.join("settings.json")).map_err(|err| format!("Cannot save the MCP settings: {err}"))
}

fn url_for(port: u16) -> String { format!("http://127.0.0.1:{port}/mcp") }

fn state() -> McpState {
    let settings = read_settings();
    let running = RUNNING.lock().unwrap().as_ref().map(|run| run.port);
    McpState {
        enabled: settings.enabled,
        running: running.is_some(),
        port: running.unwrap_or(settings.port),
        url: url_for(running.unwrap_or(settings.port)),
        confirm: settings.confirm,
        developer: settings.developer,
        allowed: settings.allowed,
        error: if settings.enabled && running.is_none() { LAST_ERROR.lock().unwrap().clone() } else { String::new() },
    }
}

fn start(port: u16) -> Result<(), String> {
    let mut running = RUNNING.lock().unwrap();
    if running.as_ref().is_some_and(|run| run.port == port) { return Ok(()); }
    if let Some(old) = running.take() { old.stop.store(true, Ordering::SeqCst); }
    let listener = TcpListener::bind(("127.0.0.1", port)).map_err(|err| format!("The port {port} is taken: {err}"))?;
    listener.set_nonblocking(true).map_err(|err| err.to_string())?;
    let stop = Arc::new(AtomicBool::new(false));
    let stopped = stop.clone();
    thread::Builder::new().name("gameaccess-mcp".into()).spawn(move || {
        while !stopped.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((stream, _)) => {
                    let _ = thread::Builder::new().name("gameaccess-mcp-request".into()).spawn(move || {
                        if let Err(err) = serve(stream) { eprintln!("Game Access MCP request failed: {err}"); }
                    });
                }
                Err(err) if err.kind() == io::ErrorKind::WouldBlock => thread::sleep(Duration::from_millis(50)),
                Err(err) => { eprintln!("Game Access MCP accept failed: {err}"); thread::sleep(Duration::from_millis(200)); }
            }
        }
    }).map_err(|err| format!("Cannot start the MCP server: {err}"))?;
    *running = Some(Running { port, stop });
    Ok(())
}

fn stop() {
    if let Some(old) = RUNNING.lock().unwrap().take() { old.stop.store(true, Ordering::SeqCst); }
    sessions().lock().unwrap().clear();
}

/// From main.rs at start: keeps the app's handle and opens the door if the player left it on. A child's account never
/// opens it: the adult's Game Access is the one an AI talks to.
pub fn attach(app: AppHandle) {
    let _ = APP.set(app);
    let settings = read_settings();
    if settings.enabled && crate::kid_mode::kid_account().is_none() {
        if let Err(err) = start(settings.port) { *LAST_ERROR.lock().unwrap() = err; }
    }
}

// ---- HTTP ----

struct Request { method: String, path: String, headers: HashMap<String, String>, body: Vec<u8> }

fn read_request(stream: &mut TcpStream) -> Result<Request, String> {
    stream.set_read_timeout(Some(Duration::from_secs(10))).map_err(|err| err.to_string())?;
    let mut data = Vec::new();
    let mut chunk = [0u8; 8192];
    let head_end = loop {
        let read = stream.read(&mut chunk).map_err(|err| err.to_string())?;
        if read == 0 { return Err("connection closed".into()); }
        data.extend_from_slice(&chunk[..read]);
        if let Some(pos) = data.windows(4).position(|w| w == b"\r\n\r\n") { break pos; }
        if data.len() > 64 * 1024 { return Err("headers too large".into()); }
    };
    let head = String::from_utf8_lossy(&data[..head_end]).to_string();
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or_default().split_whitespace();
    let method = first.next().unwrap_or_default().to_string();
    let path = first.next().unwrap_or_default().split('?').next().unwrap_or_default().to_string();
    let headers = lines.filter_map(|line| line.split_once(':')).map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_string())).collect::<HashMap<_, _>>();
    let length = headers.get("content-length").and_then(|v| v.parse::<usize>().ok()).unwrap_or(0);
    if length > MAX_BODY { return Err("body too large".into()); }
    let mut body = data[head_end + 4..].to_vec();
    while body.len() < length {
        let read = stream.read(&mut chunk).map_err(|err| err.to_string())?;
        if read == 0 { break; }
        body.extend_from_slice(&chunk[..read]);
    }
    body.truncate(length);
    Ok(Request { method, path, headers, body })
}

fn respond(stream: &mut TcpStream, status: u16, reason: &str, body: Option<&Value>) -> Result<(), String> {
    respond_in(stream, status, reason, body, None)
}

fn respond_in(stream: &mut TcpStream, status: u16, reason: &str, body: Option<&Value>, session: Option<&str>) -> Result<(), String> {
    let text = body.map(|value| value.to_string()).unwrap_or_default();
    let mut head = format!("HTTP/1.1 {status} {reason}\r\nConnection: close\r\nContent-Length: {}\r\n", text.len());
    if body.is_some() { head.push_str("Content-Type: application/json\r\n"); }
    if let Some(session) = session { head.push_str(&format!("Mcp-Session-Id: {session}\r\n")); }
    if status == 405 { head.push_str("Allow: POST\r\n"); }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes()).and_then(|_| stream.write_all(text.as_bytes())).map_err(|err| err.to_string())
}

fn serve(mut stream: TcpStream) -> Result<(), String> {
    // On Windows an accepted socket inherits the listener's non-blocking mode; a request is read and answered in turn.
    stream.set_nonblocking(false).map_err(|err| err.to_string())?;
    let request = read_request(&mut stream)?;
    // A web page always sends Origin; an AI client never does. Refusing it closes the door to sites in a browser.
    if request.headers.contains_key("origin") { return respond(&mut stream, 403, "Forbidden", Some(&json!({ "error": "Web pages cannot use Game Access" }))); }
    if request.path != "/mcp" { return respond(&mut stream, 404, "Not Found", None); }
    // The Host must be the loopback address: a name that points here from outside (DNS rebinding) is refused.
    let host_ok = request.headers.get("host").map(|host| host.rsplit_once(':').map(|(name, _)| name).unwrap_or(host)).is_some_and(|name| matches!(name, "127.0.0.1" | "localhost" | "[::1]"));
    if !host_ok { return respond(&mut stream, 403, "Forbidden", Some(&json!({ "error": "Game Access only answers on 127.0.0.1" }))); }
    // No server-sent stream: every answer comes in the POST's own response (allowed by the Streamable HTTP transport).
    if request.method != "POST" { return respond(&mut stream, 405, "Method Not Allowed", None); }
    let message: Value = match serde_json::from_slice(&request.body) {
        Ok(value) => value,
        Err(_) => return respond(&mut stream, 400, "Bad Request", Some(&rpc_error(Value::Null, -32700, "Parse error"))),
    };
    let method = message.get("method").and_then(Value::as_str).unwrap_or_default().to_string();
    let method = method.as_str();
    let id = message.get("id").cloned().unwrap_or(Value::Null);
    if method == "initialize" {
        let name = client_name(&message);
        return match admit(&name) {
            Ok(()) => {
                let session = open_session(&name);
                respond_in(&mut stream, 200, "OK", handle(&message).as_ref(), Some(&session))
            }
            Err(refusal) => respond(&mut stream, 200, "OK", Some(&rpc_error(id, -32001, &refusal))),
        };
    }
    // Everything after `initialize` comes with its session: an unknown one (the app restarted, the AI was taken out)
    // gets 404, which tells an MCP client to say hello again; none at all gets 400 (only `ping` and notifications need none).
    match request.headers.get("mcp-session-id") {
        Some(session) if !session_alive(session) => {
            return respond(&mut stream, 404, "Not Found", Some(&rpc_error(id, -32001, "This Game Access session is over: send initialize again.")));
        }
        None if matches!(method, "tools/list" | "tools/call") => {
            return respond(&mut stream, 400, "Bad Request", Some(&rpc_error(id, -32001, "Send initialize first and then the Mcp-Session-Id header it answers with: Game Access asks the player before an AI can use it.")));
        }
        _ => {}
    }
    // The window says which AI is working (McpWorking.tsx): the name this session gave at `initialize`.
    let mut message = message;
    if method == "tools/call" {
        let name = request.headers.get("mcp-session-id").and_then(|session| sessions().lock().unwrap().get(session).cloned());
        if let (Some(name), Some(params)) = (name, message.get_mut("params").and_then(Value::as_object_mut)) {
            params.insert("_ai".into(), json!(name));
        }
    }
    match handle(&message) {
        Some(answer) => respond(&mut stream, 200, "OK", Some(&answer)),
        None => respond(&mut stream, 202, "Accepted", None),
    }
}

// ---- Which AI is it ----

/// The name the AI gives in `initialize` (its `clientInfo`), cleaned to show in a question: no control characters, short.
fn client_name(message: &Value) -> String {
    let info = message.get("params").and_then(|params| params.get("clientInfo"));
    let raw = info.and_then(|info| info.get("title").or_else(|| info.get("name"))).and_then(Value::as_str).unwrap_or_default();
    let name = raw.chars().filter(|c| !c.is_control()).take(60).collect::<String>().trim().to_string();
    if name.is_empty() { "AI".to_string() } else { name }
}

/// Lets an AI in: at once if the player allowed it before, otherwise after asking in the window (src/mcp/bridge.ts).
fn admit(name: &str) -> Result<(), String> {
    if read_settings().allowed.iter().any(|allowed| allowed == name) { return Ok(()); }
    let _turn = ASKING.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if read_settings().allowed.iter().any(|allowed| allowed == name) { return Ok(()); }
    let answer = ask_window("gameaccess/connect", json!({ "name": name }))
        .map_err(|err| format!("{err} Game Access asks the player before {name} can use it."))?;
    if answer.get("allow").and_then(Value::as_bool) != Some(true) {
        return Err(match answer.get("reason").and_then(Value::as_str) {
            Some("timeout") => format!("The player did not answer in Game Access. Ask them to allow {name} in the app's notice, then connect again."),
            _ => format!("The player did not allow {name} to use Game Access."),
        });
    }
    let mut settings = read_settings();
    if !settings.allowed.iter().any(|allowed| allowed == name) { settings.allowed.push(name.to_string()); }
    write_settings(&settings)
}

fn open_session(name: &str) -> String {
    let session = random_text(24, true);
    let mut open = sessions().lock().unwrap();
    if open.len() >= MAX_SESSIONS { open.clear(); }
    open.insert(session.clone(), name.to_string());
    session
}

/// The session exists and its AI is still allowed.
fn session_alive(session: &str) -> bool {
    let Some(name) = sessions().lock().unwrap().get(session).cloned() else { return false };
    if read_settings().allowed.contains(&name) { return true; }
    sessions().lock().unwrap().remove(session);
    false
}

// ---- JSON-RPC ----

fn rpc_error(id: Value, code: i64, message: &str) -> Value { json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }) }
fn rpc_result(id: Value, result: Value) -> Value { json!({ "jsonrpc": "2.0", "id": id, "result": result }) }

/// The answer to one JSON-RPC message, or None for a notification (it gets 202 Accepted).
fn handle(message: &Value) -> Option<Value> {
    let method = message.get("method").and_then(Value::as_str).unwrap_or_default();
    let id = message.get("id").cloned();
    let Some(id) = id else { return None };
    let params = message.get("params").cloned().unwrap_or(json!({}));
    Some(match method {
        "initialize" => {
            let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or_default();
            let version = PROTOCOL_VERSIONS.iter().find(|v| **v == asked).copied().unwrap_or(PROTOCOL_VERSIONS[0]);
            rpc_result(id, json!({
                "protocolVersion": version,
                "capabilities": { "tools": { "listChanged": false } },
                "serverInfo": { "name": "game-access", "title": "Game Access", "version": env!("CARGO_PKG_VERSION") },
                "instructions": "Game Access is a Windows desktop app: the player's game library and catalog on this PC. You are connected to the running app and what you do shows on the player's screen at once. START by calling the tool `game_access_guide` (no arguments): it returns the documentation (what the app is, vocabulary, how every tool answers, and the manual to design collection pages with JSON). Use `game_access_guide` with topic `tools` to list every tool. Every tool answers JSON: success has `ok:true` and a `status`; a failure is marked as an error and carries `error.code`, `error.message` and `error.hint`; `warnings` mean it worked but something is off. Read before you write, never guess ids, talk to the player in their language. To suggest a game (the AI suggestions page), first call `game_access_guide` with topic `suggestions` and follow its steps: it is a research process, not a quick answer. Games you suggest or show must be available today: released or in early access, never upcoming ones. Before deleting or uninstalling anything say what and why.",
            }))
        }
        "ping" => rpc_result(id, json!({})),
        "tools/list" | "tools/call" => match ask_window(method, params) {
            Ok(result) => rpc_result(id, result),
            Err(err) if method == "tools/call" => rpc_result(id, json!({ "content": [{ "type": "text", "text": err }], "isError": true })),
            Err(err) => rpc_error(id, -32603, &err),
        },
        _ => rpc_error(id, -32601, "Method not found"),
    })
}

fn ask_window(method: &str, params: Value) -> Result<Value, String> {
    let app = APP.get().ok_or("Game Access is still opening")?;
    if !BRIDGE_READY.load(Ordering::SeqCst) { return Err("Game Access is still opening; try again in a few seconds".into()); }
    let id = NEXT_ID.fetch_add(1, Ordering::SeqCst);
    let (sender, receiver) = mpsc::channel();
    pending().lock().unwrap().insert(id, sender);
    // The page rests while a game runs or the window is minimized: wake it so it can answer.
    crate::webview_rest::wake(app);
    if let Err(err) = app.emit(REQUEST_EVENT, json!({ "id": id, "method": method, "params": params })) {
        pending().lock().unwrap().remove(&id);
        return Err(format!("Cannot reach the Game Access window: {err}"));
    }
    let answer = receiver.recv_timeout(TOOL_TIMEOUT);
    pending().lock().unwrap().remove(&id);
    answer.unwrap_or_else(|_| Err("Game Access did not answer in time".into()))
}

/// For the stdio bridge (mcp_clients.rs) while the app is closed: `initialize` and `ping` need no window.
pub fn answer_locally(message: &Value) -> Option<Value> {
    match message.get("method").and_then(Value::as_str) {
        Some("initialize") | Some("ping") => handle(message),
        _ => None,
    }
}

/// The door's address, for the stdio bridge.
pub fn url_for_bridge() -> String { url_for(read_settings().port) }

// ---- Commands ----

#[tauri::command]
pub fn mcp_state() -> McpState { state() }

/// The settings switch. Turning it on opens the door right away; off closes it.
#[tauri::command]
pub fn mcp_set_enabled(enabled: bool) -> Result<McpState, String> {
    if enabled && crate::kid_mode::kid_account().is_some() { return Err("A child's account cannot turn this on".into()); }
    let mut settings = read_settings();
    settings.enabled = enabled;
    write_settings(&settings)?;
    if enabled {
        match start(settings.port) {
            Ok(()) => LAST_ERROR.lock().unwrap().clear(),
            Err(err) => *LAST_ERROR.lock().unwrap() = err,
        }
    } else {
        stop();
    }
    Ok(state())
}

#[tauri::command]
pub fn mcp_set_confirm(confirm: bool) -> Result<McpState, String> {
    let mut settings = read_settings();
    settings.confirm = confirm;
    write_settings(&settings)?;
    Ok(state())
}

#[tauri::command]
pub fn mcp_set_developer(developer: bool) -> Result<McpState, String> {
    let mut settings = read_settings();
    settings.developer = developer;
    write_settings(&settings)?;
    Ok(state())
}

/// A picture of the window's page as PNG, base64 (needs the MCP on): WebView2's own capture through its DevTools
/// protocol, so it works while the window is covered by another one.
#[tauri::command]
pub async fn mcp_screenshot(app: AppHandle) -> Result<String, String> {
    // Looking at the window is part of designing a collection page (collection_preview), so turning the MCP on is enough;
    // the developer tools gate only the tools that are developer-only (src/mcp/devTools.ts).
    if !read_settings().enabled { return Err("Game Access control by AI is off".into()); }
    devtools_call(&app, "Page.captureScreenshot", r#"{"format":"png"}"#)
        .and_then(|json| serde_json::from_str::<Value>(&json).map_err(|err| err.to_string()))
        .and_then(|value| value.get("data").and_then(Value::as_str).map(str::to_string).ok_or_else(|| "No picture came back".into()))
}

#[cfg(windows)]
fn devtools_call(app: &AppHandle, method: &str, params: &str) -> Result<String, String> {
    use tauri::Manager;
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows_core::HSTRING;
    let window = app.get_webview_window("main").ok_or("No main window")?;
    let (sender, receiver) = mpsc::channel::<Result<String, String>>();
    let (method, params) = (method.to_string(), params.to_string());
    window.with_webview(move |platform| unsafe {
        let started = platform.controller().CoreWebView2().map_err(|err| err.to_string()).and_then(|core| {
            let reply = sender.clone();
            let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, json: String| {
                let _ = reply.send(result.map(|_| json).map_err(|err| err.to_string()));
                Ok(())
            }));
            core.CallDevToolsProtocolMethod(&HSTRING::from(method.as_str()), &HSTRING::from(params.as_str()), &handler).map_err(|err| err.to_string())
        });
        if let Err(err) = started { let _ = sender.send(Err(err)); }
    }).map_err(|err| err.to_string())?;
    receiver.recv_timeout(Duration::from_secs(20)).map_err(|_| "The picture did not come in time".to_string())?
}

#[cfg(not(windows))]
fn devtools_call(_app: &AppHandle, _method: &str, _params: &str) -> Result<String, String> { Err("Only on Windows".into()) }

/// Settings › AI control › «Quitar»: the AI must be allowed again the next time, and its open connections end now.
#[tauri::command]
pub fn mcp_forget_ai(name: String) -> Result<McpState, String> {
    let mut settings = read_settings();
    settings.allowed.retain(|allowed| allowed != &name);
    write_settings(&settings)?;
    sessions().lock().unwrap().retain(|_, ai| ai != &name);
    Ok(state())
}

// ---- MCP online (apps/mcp-relay, docs/MCP_ONLINE.md) ----
// The window opens the WebSocket to the relay (src/mcp/online.ts); here live the two things only this side can do: keep the
// app's own secret (DPAPI) and receive the `gameaccess://connect-ai` link the consent page opens.

#[derive(Serialize)]
pub struct OnlineIdentity { install: String, secret: String }

fn random_text(bytes: usize, hex: bool) -> String {
    use rand::RngCore;
    const ALPHABET: &[u8] = b"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let mut raw = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut raw);
    if hex { raw.iter().map(|b| format!("{b:02x}")).collect() } else { raw.iter().map(|b| ALPHABET[*b as usize % ALPHABET.len()] as char).collect() }
}

/// This PC's name for the relay and its secret (made the first time, kept encrypted); the relay learns the secret on the first connection.
fn online_identity(renew: bool) -> Result<OnlineIdentity, String> {
    let path = folder()?.join("online.dpapi");
    if !renew {
        if let Ok(encrypted) = fs::read(&path) {
            let plain = crate::access_activation::windows_protection::unprotect(&encrypted)?;
            if let Ok(value) = serde_json::from_slice::<Value>(&plain) {
                if let (Some(install), Some(secret)) = (value["install"].as_str(), value["secret"].as_str()) {
                    return Ok(OnlineIdentity { install: install.into(), secret: secret.into() });
                }
            }
        }
    }
    let identity = OnlineIdentity { install: random_text(32, false), secret: random_text(32, true) };
    let dir = folder()?;
    fs::create_dir_all(&dir).map_err(|err| format!("Cannot create the folder: {err}"))?;
    let data = serde_json::to_vec(&json!({ "install": identity.install, "secret": identity.secret })).map_err(|err| err.to_string())?;
    let encrypted = crate::access_activation::windows_protection::protect(&data)?;
    let temp = dir.join("online.tmp");
    fs::write(&temp, encrypted).map_err(|err| format!("Cannot save the online identity: {err}"))?;
    fs::rename(&temp, &path).map_err(|err| format!("Cannot save the online identity: {err}"))?;
    Ok(identity)
}

#[tauri::command]
pub fn mcp_online_identity() -> Result<OnlineIdentity, String> { online_identity(false) }

/// «Forget this PC» for the relay: a new name and secret, so every web AI set up before is cut off for good.
#[tauri::command]
pub fn mcp_online_renew() -> Result<OnlineIdentity, String> { online_identity(true) }

#[derive(Serialize, Clone)]
pub struct ConnectLink { request: String, relay: String }
static LINK: Mutex<Option<ConnectLink>> = Mutex::new(None);

/// `gameaccess://connect-ai?request=<id>&relay=<url>`, opened by the relay's consent page. The window decides (it checks the
/// relay is the one it uses and asks the player); this only hands the link over.
pub fn receive_link(args: &[String]) {
    let Some(raw) = args.iter().find(|arg| arg.to_ascii_lowercase().starts_with("gameaccess://connect-ai")) else { return };
    let query = raw.split_once('?').map(|(_, rest)| rest).unwrap_or("");
    let mut request = String::new();
    let mut relay = String::new();
    for pair in query.split('&') {
        let Some((key, value)) = pair.split_once('=') else { continue };
        let value = crate::plugin_install::percent_decode(value.trim_end_matches('/')).unwrap_or_default();
        if key == "request" { request = value } else if key == "relay" { relay = value }
    }
    if request.is_empty() || request.len() > 64 || !request.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') || !relay.starts_with("https://") { return }
    let link = ConnectLink { request, relay };
    *LINK.lock().unwrap() = Some(link.clone());
    if let Some(app) = APP.get() {
        use tauri::{Emitter, Manager};
        crate::webview_rest::wake(app);
        if let Some(window) = app.get_webview_window("main") { let _ = window.unminimize(); let _ = window.show(); let _ = window.set_focus(); }
        let _ = app.emit("gameaccess:connect-ai", link);
    }
}

/// The link that opened the app (or arrived before the window listened), once.
#[tauri::command]
pub fn mcp_online_take_link() -> Option<ConnectLink> { LINK.lock().unwrap().take() }

/// Brings the window to the front, so the player sees what their AI asks to confirm (a delete, a big download).
#[tauri::command]
pub fn mcp_show_window(app: AppHandle) {
    use tauri::Manager;
    crate::webview_rest::wake(&app);
    if let Some(window) = app.get_webview_window("main") { let _ = window.unminimize(); let _ = window.show(); let _ = window.set_focus(); }
}

/// The window's tools are registered (src/mcp/bridge.ts): requests can be handed over.
#[tauri::command]
pub fn mcp_bridge_ready() { BRIDGE_READY.store(true, Ordering::SeqCst); }

/// The window's answer to one request.
#[tauri::command]
pub fn mcp_reply(id: u64, result: Option<Value>, error: Option<String>) {
    if let Some(sender) = pending().lock().unwrap().remove(&id) {
        let _ = sender.send(match error { Some(err) => Err(err), None => Ok(result.unwrap_or(Value::Null)) });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initialize_answers_with_a_version_it_speaks() {
        let answer = handle(&json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-03-26" } })).unwrap();
        assert_eq!(answer["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(answer["result"]["serverInfo"]["name"], "game-access");
        let newer = handle(&json!({ "jsonrpc": "2.0", "id": 2, "method": "initialize", "params": { "protocolVersion": "2099-01-01" } })).unwrap();
        assert_eq!(newer["result"]["protocolVersion"], PROTOCOL_VERSIONS[0]);
    }

    #[test]
    fn notifications_get_no_answer_and_unknown_methods_an_error() {
        assert!(handle(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).is_none());
        let unknown = handle(&json!({ "jsonrpc": "2.0", "id": "x", "method": "resources/list" })).unwrap();
        assert_eq!(unknown["error"]["code"], -32601);
        assert_eq!(unknown["id"], "x");
    }

    #[test]
    fn the_name_shown_to_the_player_is_short_and_clean() {
        let hello = |info: Value| json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "clientInfo": info } });
        assert_eq!(client_name(&hello(json!({ "name": "claude-code", "title": "Claude Code" }))), "Claude Code");
        assert_eq!(client_name(&hello(json!({ "name": "  cursor\u{0007}\n " }))), "cursor");
        assert_eq!(client_name(&json!({ "method": "initialize" })), "AI");
        assert_eq!(client_name(&hello(json!({ "name": "x".repeat(200) }))).len(), 60);
    }

    #[test]
    fn an_unknown_session_is_not_alive() {
        assert!(!session_alive("nobody-opened-this"));
    }

    #[test]
    fn a_tool_call_before_the_window_is_ready_is_a_tool_error_not_a_crash() {
        let answer = handle(&json!({ "jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": { "name": "library_list" } })).unwrap();
        assert_eq!(answer["result"]["isError"], true);
    }
}
