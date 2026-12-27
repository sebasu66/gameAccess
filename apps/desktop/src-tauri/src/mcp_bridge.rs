//! The stdio bridge an AI app starts: one JSON-RPC message per line on stdin, forwarded to the open app's door
//! (mcp_server.rs); each answer goes back as one line on stdout. It is compiled into two programs, so it depends on
//! nothing else of the app: `gameaccess-mcp.exe` (bin/gameaccess-mcp.rs), a small one with its own name, because while
//! the bridge was the app itself other programs saw `gameaccess-desktop.exe` running and took Game Access to be open;
//! and `gameaccess-desktop.exe --mcp-stdio`, for settings and manuals written before.
//!
//! The app may open and close any number of times while the bridge lives. Closed, `initialize` is still answered (so the
//! AI app keeps the server and can say why the tools fail) and every other request says how to open it. When the app
//! becomes reachable after having been missed, the AI app is told to ask for the tools again. The bridge ends when the
//! AI app closes its stdin.
use serde_json::{json, Value};
use std::{
    env, fs,
    io::{BufRead, Read, Write},
    net::{SocketAddr, TcpStream},
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::Duration,
};

/// The bridge's program, installed next to the app.
#[allow(dead_code)] // Only the app looks for it; the bridge does not use its own name.
pub const BRIDGE_EXE: &str = "gameaccess-mcp.exe";
pub const DEFAULT_PORT: u16 = 38160;
const PROTOCOL_VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

/// What `initialize` answers, from the app's door and from the bridge while the app is closed.
pub fn initialize_result(params: &Value) -> Value {
    let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or_default();
    let version = PROTOCOL_VERSIONS.iter().find(|v| **v == asked).copied().unwrap_or(PROTOCOL_VERSIONS[0]);
    json!({
        "protocolVersion": version,
        "capabilities": { "tools": { "listChanged": false } },
        "serverInfo": { "name": "game-access", "title": "Game Access", "version": env!("CARGO_PKG_VERSION") },
        "instructions": "Game Access is a Windows desktop app: the player's game library and catalog on this PC. You are connected to the running app and what you do shows on the player's screen at once. START by calling the tool `game_access_guide` (no arguments): it returns the documentation (what the app is, vocabulary, how every tool answers, and the manual to design collection pages with JSON). Use `game_access_guide` with topic `tools` to list every tool. Every tool answers JSON: success has `ok:true` and a `status`; a failure is marked as an error and carries `error.code`, `error.message` and `error.hint`; `warnings` mean it worked but something is off. Read before you write, never guess ids, talk to the player in their language. To suggest a game (the AI suggestions page), first call `game_access_guide` with topic `suggestions` and follow its steps: it is a research process, not a quick answer. Games you suggest or show must be available today: released or in early access, never upcoming ones. Before deleting or uninstalling anything say what and why.",
    })
}

const CLOSED: &str = "Game Access is not open, or its AI control is off. Open Game Access and turn it on in Settings › AI control.";
/// What the door says while the window's tools are not registered yet (mcp_server.rs, ask_window): nothing ran.
const STILL_OPENING: &str = "Game Access is still opening";
const CONSOLE_NAME: &str = "IA por consola (--mcp-stdio)";

/// Set when the door did not answer; the watcher clears it once the door is back.
static MISSED: AtomicBool = AtomicBool::new(false);
/// The AI app finished its handshake: only then may it be sent notifications.
static READY: AtomicBool = AtomicBool::new(false);

fn rpc_error(id: &Value, message: &str) -> Value { json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32000, "message": message } }) }

/// The door's port, read each time: the player may have changed it since the bridge started.
fn port() -> u16 {
    env::var_os("LOCALAPPDATA")
        .and_then(|base| fs::read(PathBuf::from(base).join("GameAccess").join("mcp").join("settings.json")).ok())
        .and_then(|data| serde_json::from_slice::<Value>(&data).ok())
        .and_then(|settings| settings.get("port")?.as_u64())
        .and_then(|port| u16::try_from(port).ok())
        .unwrap_or(DEFAULT_PORT)
}

fn connect() -> std::io::Result<TcpStream> { TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port())), Duration::from_secs(1)) }

fn say(answer: &Value) -> bool {
    let mut out = std::io::stdout().lock();
    writeln!(out, "{answer}").and_then(|_| out.flush()).is_ok()
}

/// Tells the AI app to ask for the tools again when Game Access comes back.
fn watch_for_the_app() {
    loop {
        thread::sleep(Duration::from_secs(2));
        if !MISSED.load(Ordering::SeqCst) || !READY.load(Ordering::SeqCst) || connect().is_err() { continue; }
        MISSED.store(false, Ordering::SeqCst);
        if !say(&json!({ "jsonrpc": "2.0", "method": "notifications/tools/list_changed" })) { return; }
    }
}

pub fn run_stdio_bridge() {
    let mut door = Door { session: None, hello: None };
    let _ = thread::Builder::new().name("gameaccess-mcp-watch".into()).spawn(watch_for_the_app);
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        // Windows PowerShell puts a byte order mark before what it pipes: without this the first message is lost.
        let line = line.trim_start_matches('\u{feff}');
        if line.trim().is_empty() { continue; }
        let Ok(message) = serde_json::from_str::<Value>(line) else { continue };
        let id = message.get("id").cloned();
        let method = message.get("method").and_then(Value::as_str).unwrap_or_default();
        if method == "notifications/initialized" { READY.store(true, Ordering::SeqCst); }
        let answer = door.send_when_open(line, &message).unwrap_or_else(|_| {
            let id = id?;
            Some(match method {
                "initialize" => {
                    let mut result = initialize_result(message.get("params").unwrap_or(&Value::Null));
                    result["instructions"] = json!(CLOSED);
                    json!({ "jsonrpc": "2.0", "id": id, "result": result })
                }
                "ping" => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
                _ => rpc_error(&id, CLOSED),
            })
        });
        if let Some(mut answer) = answer {
            // The bridge is what sends list_changed, so it is what announces it.
            if method == "initialize" && answer.get("result").is_some() { answer["result"]["capabilities"]["tools"]["listChanged"] = json!(true); }
            if !say(&answer) { break; }
        }
    }
}

/// The bridge's connection to the door: the session the app gave, and the AI's `initialize` to say hello again with
/// (the app was closed when the AI started, or it restarted since), which is when the player is asked.
struct Door { session: Option<String>, hello: Option<String> }

struct Reply { status: u16, session: Option<String>, body: Option<Value> }

impl Door {
    /// One request per connection: the door answers with `Connection: close`.
    fn post(&self, line: &str) -> Result<Reply, String> {
        let mut stream = connect().map_err(|err| { MISSED.store(true, Ordering::SeqCst); err.to_string() })?;
        stream.set_read_timeout(Some(Duration::from_secs(150))).map_err(|err| err.to_string())?;
        stream.set_write_timeout(Some(Duration::from_secs(30))).map_err(|err| err.to_string())?;
        let session = self.session.as_ref().map(|session| format!("Mcp-Session-Id: {session}\r\n")).unwrap_or_default();
        let request = format!("POST /mcp HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nAccept: application/json, text/event-stream\r\n{session}Content-Length: {}\r\nConnection: close\r\n\r\n{line}", line.len());
        stream.write_all(request.as_bytes()).map_err(|err| err.to_string())?;
        let mut data = Vec::new();
        stream.read_to_end(&mut data).map_err(|err| err.to_string())?;
        parse_reply(&data).ok_or_else(|| "Game Access closed the connection".to_string())
    }

    /// Says hello again with the AI's own `initialize`. Ok(None) when the app let it in, Ok(Some(refusal)) when not.
    fn reopen(&mut self) -> Result<Option<Value>, String> {
        let Some(hello) = self.hello.clone() else { return Ok(None) };
        self.session = None;
        let reply = self.post(&hello)?;
        match reply.session {
            Some(session) => { self.session = Some(session); Ok(None) }
            None => Ok(Some(reply.body.unwrap_or_else(|| rpc_error(&Value::Null, "Game Access did not let this AI in.")))),
        }
    }

    /// An app that has just been opened takes a few seconds to have its tools: waits for them instead of failing.
    fn send_when_open(&mut self, line: &str, message: &Value) -> Result<Option<Value>, String> {
        for _ in 0..30 {
            let answer = self.send(line, message)?;
            let opening = answer.as_ref().is_some_and(|answer| {
                let text = answer.pointer("/error/message").or_else(|| answer.pointer("/result/content/0/text"));
                text.and_then(Value::as_str).is_some_and(|text| text.starts_with(STILL_OPENING))
            });
            if !opening { return Ok(answer); }
            thread::sleep(Duration::from_secs(1));
        }
        self.send(line, message)
    }

    /// One message through the door: Ok(None) for a notification (202), Err when the app cannot be reached.
    fn send(&mut self, line: &str, message: &Value) -> Result<Option<Value>, String> {
        let id = message.get("id").cloned();
        if message.get("method").and_then(Value::as_str) == Some("initialize") {
            self.hello = Some(line.to_string());
            self.session = None;
            let reply = self.post(line)?;
            self.session = reply.session.clone();
            return answer(reply);
        }
        // No `initialize` at all (a one-off command, as docs/MCP_LOCAL_DESKTOP_COMMANDER.md shows): the bridge says
        // hello itself, under one name for every such command, so the player is asked once for all of them.
        if self.hello.is_none() { self.hello = Some(console_hello()); }
        // The app was closed at `initialize`: it is asked now, before the first real request.
        if self.session.is_none() {
            if let Some(refusal) = self.reopen()? { return Ok(id.map(|id| with_id(refusal, id))); }
        }
        let reply = self.post(line)?;
        if reply.status == 404 {
            // The app restarted (or the player took this AI out): hello again, then the same request once more.
            if let Some(refusal) = self.reopen()? { return Ok(id.map(|id| with_id(refusal, id))); }
            return answer(self.post(line)?);
        }
        answer(reply)
    }
}

fn parse_reply(data: &[u8]) -> Option<Reply> {
    let head_end = data.windows(4).position(|window| window == b"\r\n\r\n")?;
    let head = String::from_utf8_lossy(&data[..head_end]);
    let mut lines = head.split("\r\n");
    let status = lines.next()?.split_whitespace().nth(1)?.parse().ok()?;
    let mut session = None;
    let mut length = 0;
    for (name, value) in lines.filter_map(|line| line.split_once(':')) {
        if name.eq_ignore_ascii_case("mcp-session-id") { session = Some(value.trim().to_string()); }
        if name.eq_ignore_ascii_case("content-length") { length = value.trim().parse().ok()?; }
    }
    // A shorter body means the app closed in the middle of its answer.
    let body = data.get(head_end + 4..head_end + 4 + length)?;
    Some(Reply { status, session, body: serde_json::from_slice(body).ok() })
}

fn answer(reply: Reply) -> Result<Option<Value>, String> {
    match reply.status {
        202 => Ok(None),
        200 | 400 | 404 => reply.body.map(Some).ok_or_else(|| "Game Access gave an empty answer".to_string()),
        other => Err(format!("HTTP {other}")),
    }
}

/// The name a console AI goes by: `GAMEACCESS_AI_NAME` when the command sets it, otherwise one for all of them.
fn console_hello() -> String {
    let name = env::var("GAMEACCESS_AI_NAME").ok().filter(|name| !name.trim().is_empty()).unwrap_or_else(|| CONSOLE_NAME.to_string());
    json!({ "jsonrpc": "2.0", "id": 0, "method": "initialize", "params": { "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": name } } }).to_string()
}

/// A refusal of the bridge's own hello, answered to the request the AI is waiting on.
fn with_id(mut refusal: Value, id: Value) -> Value { refusal["id"] = id; refusal }
