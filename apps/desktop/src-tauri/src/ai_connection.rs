//! The player's AI connection: a free OpenRouter key (Seba, 2026-11-21). The key opens openrouter.ai/api/v1 from this
//! PC and picks a model whose name ends in `:free`, so the player pays nothing. Optional: Game Access works the same
//! without it. OpenRouter speaks the OpenAI chat API, so one POST with `messages` answers every request.
//!
//! Before this it went through Ollama Cloud, where the model Seba had chosen turned out not to be free (2026-11-21).
//! There never was a local Ollama path in the app, so nothing local was lost in the change.
//!
//! "Connect AI" (AiConnectWizard.tsx) opens OpenRouter's key page in the player's own browser, where their Google and
//! GitHub sessions already are (Google refuses to sign in inside an app's window), and a small window of ours that
//! stays on top with the steps and the field for the key (src/aiSteps). The key goes from that window to Rust and
//! nowhere else.
//!
//! The key is kept in one file that Windows protects (DPAPI) for this account, like the parent's key. It never goes
//! to the interface: the interface only learns whether there is one and its last four characters.
use std::{env, fs, io, path::{Path, PathBuf}, sync::atomic::{AtomicBool, Ordering}};
use tauri::{Emitter, Manager};

const STEPS_LABEL: &str = "ai-steps";
/// Whether the steps window got its key, for the event when it closes.
static KEY_KEPT: AtomicBool = AtomicBool::new(false);
const KEYS_PAGE: &str = "https://openrouter.ai/keys";
/// Where the player authorizes Game Access (OAuth PKCE). It gives us a key of theirs without them copying anything.
const AUTH_PAGE: &str = "https://openrouter.ai/auth";
/// Where the single-use code that comes back turns into the key.
const EXCHANGE_URL: &str = "https://openrouter.ai/api/v1/auth/keys";
/// The credit limit asked for the key, in dollars. The app only ever uses `:free` models, so it never spends a cent;
/// the limit is there so a key that leaks cannot empty the player's balance. OpenRouter wants it positive, so it
/// cannot be zero. No expiry is asked for: a key that dies on its own would stop the AI with no explanation.
const KEY_LIMIT: &str = "1";
/// How long the browser dance may take before we give up and free the port.
const OAUTH_WAIT: std::time::Duration = std::time::Duration::from_secs(300);
const CHAT_URL: &str = "https://openrouter.ai/api/v1/chat/completions";
/// The public catalog of models: no key needed. `ai_models` keeps the free ones.
const MODELS_URL: &str = "https://openrouter.ai/api/v1/models";
const STEPS_WIDTH: f64 = 340.0;
const STEPS_HEIGHT: f64 = 980.0;
/// The model of every request while the player has not chosen another (Seba, 2026-11-21): ERNIE 5.5 Flash, free on
/// OpenRouter and the best of the free ones measured with the app's own prompts — 20 games in ~3 s, with Steam app
/// ids that are almost always right, and it takes the schema. Free models come and go (and this one is a preview), so
/// Settings › AI lists the ones there are today and the player can change it.
pub const DEFAULT_MODEL: &str = "baidu/ernie-5.5-flash-preview:free";
/// Whether DEFAULT_MODEL takes the schema itself (`structured_outputs`). Kept beside it because a model chosen by the
/// player carries its own flag, and the default has nowhere else to keep one.
pub const DEFAULT_SCHEMA: bool = true;

#[derive(serde::Serialize, serde::Deserialize, Default)]
struct Stored {
    openrouter_key: Option<String>,
    /// The chosen model, when it is not the one above.
    #[serde(default)]
    model: Option<String>,
    /// Whether that model takes a JSON schema (`structured_outputs` in OpenRouter's catalog). Without it the shape is
    /// asked for in words and the answer is only JSON (`json_object`).
    #[serde(default)]
    schema: bool,
}

#[derive(serde::Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AiState {
    pub connected: bool,
    /// The key's last four characters, to tell it apart in OpenRouter's list. Empty without a key.
    pub ending: String,
    /// The model every request uses.
    pub model: String,
}

/// One free model of OpenRouter's catalog, for the list in Settings › AI.
#[derive(serde::Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AiModel {
    pub id: String,
    pub name: String,
    /// Whether it takes a JSON schema.
    pub schema: bool,
}

fn store_path() -> Result<PathBuf, String> {
    let base = env::var_os("LOCALAPPDATA").ok_or("Windows application data is unavailable")?;
    Ok(PathBuf::from(base).join("GameAccess").join("ai").join("openrouter-key.dpapi"))
}

fn read_at(path: &Path) -> Result<Stored, String> {
    let encrypted = match fs::read(path) {
        Ok(data) => data,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(Stored::default()),
        Err(err) => return Err(format!("Cannot read the AI key: {err}")),
    };
    let plain = crate::access_activation::windows_protection::unprotect(&encrypted)?;
    serde_json::from_slice(&plain).map_err(|_| "The AI key is damaged".to_string())
}

fn write_at(path: &Path, stored: &Stored) -> Result<(), String> {
    if let Some(dir) = path.parent() { fs::create_dir_all(dir).map_err(|err| format!("Cannot create the folder: {err}"))?; }
    let plain = serde_json::to_vec(stored).map_err(|_| "Cannot encode the AI key".to_string())?;
    let encrypted = crate::access_activation::windows_protection::protect(&plain)?;
    let temp = path.with_extension("tmp");
    fs::write(&temp, encrypted).map_err(|err| format!("Cannot save the AI key: {err}"))?;
    fs::rename(&temp, path).map_err(|err| format!("Cannot save the AI key: {err}"))
}

/// A key as OpenRouter shows it (`sk-or-v1-` and 64 characters): one token, no spaces or control characters. Anything
/// else was copied wrong. The length is left wide so a change in their format does not lock the player out.
fn clean_key(key: &str) -> Result<String, String> {
    let key = key.trim();
    let fits = (16..=256).contains(&key.len()) && key.chars().all(|c| c.is_ascii_graphic());
    if fits { Ok(key.to_string()) } else { Err("bad_key".into()) }
}

/// A model name as OpenRouter writes it: `maker/model` and, for the free ones, `:free`. Only free models are kept, so
/// a wrong name cannot start charging the player.
fn clean_model(model: &str) -> Result<String, String> {
    let model = model.trim();
    let shaped = model.len() <= 128 && model.ends_with(":free") && model.contains('/')
        && model.chars().all(|c| c.is_ascii_alphanumeric() || "/.:_-".contains(c));
    if shaped { Ok(model.to_string()) } else { Err("bad_model".into()) }
}

/// The model in use and whether it takes the schema: the player's choice, else the default and its own flag. Without
/// this the default would be asked for `json_object` even though it takes the schema, because `schema` is false until
/// a model is chosen.
fn model_of(stored: &Stored) -> (String, bool) {
    match &stored.model {
        Some(model) => (model.clone(), stored.schema),
        None => (DEFAULT_MODEL.to_string(), DEFAULT_SCHEMA),
    }
}

fn state_of(stored: &Stored) -> AiState {
    let model = model_of(stored).0;
    match &stored.openrouter_key {
        Some(key) => AiState { connected: true, ending: key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect(), model },
        None => AiState { connected: false, ending: String::new(), model },
    }
}

fn state_at(path: &Path) -> Result<AiState, String> { Ok(state_of(&read_at(path)?)) }

fn save_at(path: &Path, key: &str) -> Result<AiState, String> {
    let mut stored = read_at(path)?;
    stored.openrouter_key = Some(clean_key(key)?);
    write_at(path, &stored)?;
    state_at(path)
}

fn set_model_at(path: &Path, model: &str, schema: bool) -> Result<AiState, String> {
    let mut stored = read_at(path)?;
    stored.model = Some(clean_model(model)?);
    stored.schema = schema;
    write_at(path, &stored)?;
    state_at(path)
}

fn clear_at(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) { Ok(()) => Ok(()), Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(()), Err(err) => Err(err.to_string()) }
}

/// The key and the model, for the Rust side that calls OpenRouter. The key is never sent to the interface.
fn credentials() -> Option<(String, String, bool)> {
    let stored = store_path().ok().and_then(|path| read_at(&path).ok())?;
    let key = stored.openrouter_key.clone()?;
    let (model, schema) = model_of(&stored);
    Some((key, model, schema))
}

// DPAPI and the network run off the window's thread.
#[tauri::command]
pub async fn ai_state() -> Result<AiState, String> {
    tauri::async_runtime::spawn_blocking(|| state_at(&store_path()?)).await.map_err(|e| e.to_string())?
}

/// Keeps the key pasted in the steps window, tells the main window ({ ending }) and closes the steps window.
/// "bad_key" when it is not a key: the window stays open.
#[tauri::command]
pub async fn ai_save_key(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let state = tauri::async_runtime::spawn_blocking(move || save_at(&store_path()?, &key)).await.map_err(|e| e.to_string())??;
    KEY_KEPT.store(true, Ordering::SeqCst);
    let _ = app.emit_to("main", "gameaccess:ai-key", serde_json::json!({ "ending": state.ending }));
    if let Some(window) = app.get_webview_window(STEPS_LABEL) { let _ = window.close(); }
    Ok(())
}

/// Keeps the model chosen in Settings › AI. "bad_model" when it is not a free model of OpenRouter.
#[tauri::command]
pub async fn ai_set_model(model: String, schema: bool) -> Result<AiState, String> {
    tauri::async_runtime::spawn_blocking(move || set_model_at(&store_path()?, &model, schema)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ai_disconnect() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| clear_at(&store_path()?)).await.map_err(|e| e.to_string())?
}

/// The free models OpenRouter publishes today, best context first. No key needed: the catalog is public. "offline"
/// when there is no answer. Free models come and go, so the list is asked for every time it is shown.
#[tauri::command]
pub async fn ai_models() -> Result<Vec<AiModel>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let client = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(20)).build().map_err(|e| e.to_string())?;
        let response = client.get(MODELS_URL).send().map_err(|_| "offline".to_string())?;
        if response.status().as_u16() != 200 { return Err(format!("failed:{}", response.status().as_u16())); }
        let body: serde_json::Value = response.json().map_err(|_| "failed:body".to_string())?;
        Ok(free_models(&body))
    }).await.map_err(|e| e.to_string())?
}

/// The free models of OpenRouter's catalog: those whose name ends in `:free` and that answer in JSON at all
/// (`response_format`). `schema` marks the ones that also take the schema itself.
fn free_models(body: &serde_json::Value) -> Vec<AiModel> {
    let Some(list) = body["data"].as_array() else { return Vec::new() };
    let mut models: Vec<AiModel> = list.iter().filter_map(|model| {
        let id = model["id"].as_str()?;
        if !id.ends_with(":free") { return None; }
        let parameters: Vec<&str> = model["supported_parameters"].as_array()?.iter().filter_map(|p| p.as_str()).collect();
        if !parameters.contains(&"response_format") { return None; }
        Some(AiModel { id: id.to_string(), name: model["name"].as_str().unwrap_or(id).to_string(), schema: parameters.contains(&"structured_outputs") })
    }).collect();
    // The ones that take the schema first: they are the ones that cannot answer something else.
    models.sort_by(|a, b| b.schema.cmp(&a.schema).then_with(|| a.name.cmp(&b.name)));
    models
}

/// Headers every request carries. Only the key and the app's name: never anything of the player's.
fn request(client: &reqwest::blocking::Client, key: &str) -> reqwest::blocking::RequestBuilder {
    client.post(CHAT_URL).bearer_auth(key).header("X-Title", "Game Access")
}

/// What OpenRouter's status means. "rejected" (it refused the key), "limit" (the free use ran out or there are no
/// credits left) or "failed:<status>".
fn error_for(status: u16) -> String {
    match status {
        401 | 403 => "rejected".into(),
        402 | 429 => "limit".into(),
        status => format!("failed:{status}"),
    }
}

/// Asks the chosen free model one word with the kept key. Errors: "no_key", "rejected", "limit", "offline" or
/// "failed:<status>". Resolves to the model that answered.
#[tauri::command]
pub async fn ai_test() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let (key, model, _) = credentials().ok_or("no_key")?;
        let client = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(30)).build().map_err(|e| e.to_string())?;
        let body = serde_json::json!({ "model": model, "stream": false, "max_tokens": 4,
            "messages": [{ "role": "user", "content": "Reply with: ok" }] });
        let response = request(&client, &key).json(&body).send().map_err(|_| "offline".to_string())?;
        match response.status().as_u16() {
            200 => Ok(model),
            status => Err(error_for(status)),
        }
    }).await.map_err(|e| e.to_string())?
}

fn log(level: &str, message: String) { let _ = crate::activity_log::append_narration_lines(vec![message], "AI".to_string(), level.to_string()); }

/// The start of an answer, for the log. OpenRouter's answers carry no key.
fn brief(text: &str) -> String { text.chars().take(400).collect() }

/// The JSON in a model's answer: all of it, or the object inside when the model wrapped it in text or a code fence.
fn json_in(content: &str) -> Option<serde_json::Value> {
    if let Ok(value) = serde_json::from_str(content) { return Some(value); }
    let (start, end) = (content.find('{')?, content.rfind('}')?);
    serde_json::from_str(content.get(start..=end)?).ok()
}

/// Longest prompt the app sends: a short list of games and the player's tastes, never the whole catalog.
const MAX_PROMPT: usize = 24_000;

/// How the answer is asked for. A model with `structured_outputs` gets the schema itself and can only answer that
/// JSON; one without it is told to answer JSON (`json_object`) and gets the schema in words, and `json_in` plus the
/// checks in aiSuggestions.ts take care of the rest.
fn answer_shape(schema: &serde_json::Value, takes_schema: bool) -> (serde_json::Value, String) {
    if takes_schema {
        let format = serde_json::json!({ "type": "json_schema",
            "json_schema": { "name": "gameaccess", "strict": true, "schema": schema } });
        (format, String::new())
    } else {
        (serde_json::json!({ "type": "json_object" }),
            format!("\n\nAnswer with JSON only, exactly in this shape (JSON Schema):\n{schema}"))
    }
}

/// Whether it is worth asking again. Only the answer that did not come out as JSON: the model wrote something almost
/// right and another go usually fixes it. A refused key, the limit or no connection do not get better by insisting.
fn worth_retrying(error: &str) -> bool { error == "failed:json" || error == "failed:empty" }

/// Asks the model for an answer in a fixed shape (aiSuggestions.ts builds the prompts and checks every answer against
/// what really exists). Same errors as `ai_test`, plus "failed:json" when the answer is not the JSON asked for.
///
/// Any model can answer almost-JSON that does not parse: measured against OpenRouter on 2026-11-21, Gemma (no strict
/// schema) got it right seven times out of nine, and Particle-1 and LFM3 failed it **with** a strict schema. So that
/// answer is asked for **once more** before giving up, which is what [[IA en la app]] said from the start. Only a
/// malformed answer is retried, so a working model never spends two of the free daily requests.
#[tauri::command]
pub async fn ai_chat_json(system: String, prompt: String, schema: serde_json::Value) -> Result<serde_json::Value, String> {
    if system.len() + prompt.len() > MAX_PROMPT { return Err("failed:too_long".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let (key, model, takes_schema) = credentials().ok_or("no_key")?;
        let client = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(180)).build().map_err(|e| e.to_string())?;
        let (response_format, told) = answer_shape(&schema, takes_schema);
        let body = serde_json::json!({ "model": model, "stream": false, "temperature": 0.4, "response_format": response_format,
            "messages": [{ "role": "system", "content": format!("{system}{told}") }, { "role": "user", "content": prompt }] });
        let tries = 2;
        let mut last = "failed:json".to_string();
        for attempt in 1..=tries {
            match ask_once(&client, &key, &model, &body) {
                Ok(value) => return Ok(value),
                Err(error) => {
                    if attempt < tries && worth_retrying(&error) {
                        log("WARN", format!("{model} did not answer the JSON asked for; asking once more"));
                        last = error;
                        continue;
                    }
                    return Err(error);
                }
            }
        }
        Err(last)
    }).await.map_err(|e| e.to_string())?
}

/// One call to OpenRouter: the JSON of the answer, or the error that `ai_chat_json` passes on.
fn ask_once(client: &reqwest::blocking::Client, key: &str, model: &str, body: &serde_json::Value) -> Result<serde_json::Value, String> {
    let response = request(client, key).json(body).send().map_err(|err| {
        log("WARN", format!("OpenRouter did not answer: {err}"));
        "offline".to_string()
    })?;
    let status = response.status().as_u16();
    let text = response.text().map_err(|err| { log("WARN", format!("OpenRouter's answer ({status}) could not be read: {err}")); "failed:body".to_string() })?;
    if status != 200 {
        let kind = error_for(status);
        log(if kind == "rejected" || kind == "limit" { "WARN" } else { "ERROR" }, format!("OpenRouter answered {status}: {}", brief(&text)));
        return Err(kind);
    }
    let reply: serde_json::Value = serde_json::from_str(&text).map_err(|_| { log("ERROR", format!("OpenRouter's answer is not JSON: {}", brief(&text))); "failed:body".to_string() })?;
    let Some(content) = reply["choices"][0]["message"]["content"].as_str() else { log("ERROR", format!("OpenRouter's answer has no content: {}", brief(&text))); return Err("failed:empty".into()); };
    json_in(content).ok_or_else(|| { log("ERROR", format!("{model} did not answer the JSON asked for: {}", brief(content))); "failed:json".to_string() })
}

/// Opens OpenRouter's key page in the player's browser and the steps window beside it, or brings the steps window
/// back. Events to the main window: `gameaccess:ai-key` when the key was kept ({ ending }) and
/// `gameaccess:ai-guide-closed` when the window closes ({ saved }).
// Async on purpose: a window built inside a synchronous command deadlocks WebView2 on Windows and stays blank.
#[tauri::command]
pub async fn ai_guide_open(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(STEPS_LABEL) { let _ = window.unminimize(); let _ = window.set_focus(); return Ok(()); }
    KEY_KEPT.store(false, Ordering::SeqCst);
    crate::execution_profiles::open_external(KEYS_PAGE)?;
    let window = tauri::WebviewWindowBuilder::new(&app, STEPS_LABEL, tauri::WebviewUrl::App("ai-steps.html".into()))
        .title("Game Access · Conectar IA")
        .inner_size(STEPS_WIDTH, STEPS_HEIGHT)
        .resizable(false)
        .maximizable(false)
        .always_on_top(true)
        .focused(false)
        .build().map_err(|e| e.to_string())?;
    // Against the right edge, where it covers the least of the browser; shorter on a small screen, and it scrolls.
    if let Ok(Some(monitor)) = window.current_monitor() {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        let height = STEPS_HEIGHT.min(f64::from(area.size.height) / scale - 48.0);
        let _ = window.set_size(tauri::LogicalSize::new(STEPS_WIDTH, height));
        let width = window.outer_size().map_or(STEPS_WIDTH * scale, |size| f64::from(size.width));
        let _ = window.set_position(tauri::PhysicalPosition::new(area.position.x + area.size.width as i32 - width as i32 - 16, area.position.y + 16));
    }
    let closed_app = app.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            let _ = closed_app.emit_to("main", "gameaccess:ai-guide-closed", serde_json::json!({ "saved": KEY_KEPT.load(Ordering::SeqCst) }));
        }
    });
    Ok(())
}

/// Opens OpenRouter's key page again, when the player closed that tab.
#[tauri::command]
pub fn ai_open_keys_in_browser() -> Result<(), String> { crate::execution_profiles::open_external(KEYS_PAGE) }

// ---- Connecting without copying anything: OAuth PKCE (Seba, 2026-11-21) ----

/// Set while a connection is being waited for, so a second button press does not open two browsers and so
/// `ai_oauth_cancel` can stop the wait.
static OAUTH_WAITING: AtomicBool = AtomicBool::new(false);

/// Percent-encoding for what goes in the query string. Everything that is not unreserved is escaped, which is more
/// than strictly needed and never less.
fn escaped(text: &str) -> String {
    text.bytes().map(|byte| match byte {
        b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => (byte as char).to_string(),
        other => format!("%{other:02X}"),
    }).collect()
}

/// The `code_verifier` of PKCE: a fresh secret per attempt, never leaves this PC.
fn new_verifier() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 48];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    use base64::Engine as _;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

/// The `code_challenge` OpenRouter checks the verifier against: base64url (no padding) of its SHA-256. Only `S256`
/// is accepted, so the verifier never travels.
fn challenge_of(verifier: &str) -> String {
    use sha2::{Digest, Sha256};
    use base64::Engine as _;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

/// The page the player is sent to. The callback is this PC on a port the system just gave us: OpenRouter accepts
/// localhost on any port, so nothing has to be registered with them and there is no secret to keep.
fn auth_url(port: u16, challenge: &str, state: &str) -> String {
    let callback = escaped(&format!("http://localhost:{port}/callback"));
    format!("{AUTH_PAGE}?callback_url={callback}&code_challenge={challenge}&code_challenge_method=S256\
&key_label={}&limit={KEY_LIMIT}&state={state}", escaped("Game Access"))
}

/// The `code` of a callback like `GET /callback?code=abc&state=xyz HTTP/1.1`, when `state` is the one we sent.
/// None for anything else the browser may ask for on the way (favicon, for one).
fn code_in_request(line: &str, state: &str) -> Option<String> {
    let target = line.strip_prefix("GET ")?.split_whitespace().next()?;
    let query = target.split_once('?')?.1;
    let mut code = None;
    let mut came_back = false;
    for pair in query.split('&') {
        match pair.split_once('=') {
            Some(("code", value)) if !value.is_empty() => code = Some(value.to_string()),
            Some(("state", value)) => came_back = value == state,
            _ => {}
        }
    }
    if came_back { code } else { None }
}

/// What the browser shows when it comes back, so the player knows to return to Game Access.
fn thanks_page() -> String {
    let body = "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><title>Game Access</title>\
<body style=\"margin:0;display:grid;place-items:center;height:100vh;background:#15161a;color:#f3f3f3;\
font:16px/1.5 system-ui,sans-serif\"><div style=\"text-align:center\"><h1 style=\"font-size:22px\">Listo</h1>\
<p>Ya pod\u{e9}s volver a Game Access y cerrar esta pesta\u{f1}a.</p></div>";
    format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len())
}

/// Waits on the port for the browser to come back with the code. "cancelled" if the player stopped it or never
/// finished: the port is freed either way.
fn wait_for_code(listener: &std::net::TcpListener, state: &str) -> Result<String, String> {
    use std::io::{BufRead, BufReader, Write};
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let until = std::time::Instant::now() + OAUTH_WAIT;
    while std::time::Instant::now() < until {
        if !OAUTH_WAITING.load(Ordering::SeqCst) { return Err("cancelled".into()); }
        match listener.accept() {
            Ok((mut stream, _)) => {
                stream.set_nonblocking(false).ok();
                stream.set_read_timeout(Some(std::time::Duration::from_secs(5))).ok();
                let mut line = String::new();
                if BufReader::new(&stream).read_line(&mut line).is_err() { continue; }
                let found = code_in_request(line.trim_end(), state);
                let _ = stream.write_all(thanks_page().as_bytes());
                let _ = stream.flush();
                if let Some(code) = found { return Ok(code); }
            }
            Err(err) if err.kind() == io::ErrorKind::WouldBlock => std::thread::sleep(std::time::Duration::from_millis(120)),
            Err(err) => return Err(err.to_string()),
        }
    }
    Err("cancelled".into())
}

/// The single-use code for the key. The exchange carries no secret of ours: PKCE is the whole proof.
fn exchange(code: &str, verifier: &str) -> Result<String, String> {
    let client = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(30)).build().map_err(|e| e.to_string())?;
    let body = serde_json::json!({ "code": code, "code_verifier": verifier, "code_challenge_method": "S256" });
    let response = client.post(EXCHANGE_URL).json(&body).send().map_err(|err| {
        log("WARN", format!("OpenRouter did not answer the exchange: {err}"));
        "offline".to_string()
    })?;
    let status = response.status().as_u16();
    if status != 200 {
        log("ERROR", format!("OpenRouter refused the exchange ({status})"));
        // Measured 2026-11-21: a code that is not good comes back 400 {"error":{"message":"Invalid code"}}, not the
        // 403 the docs name. Both mean the same to the player: the authorization did not go through.
        return Err(if status == 400 || status == 403 { "rejected".into() } else { format!("failed:{status}") });
    }
    let value: serde_json::Value = response.json().map_err(|_| "failed:body".to_string())?;
    match value["key"].as_str() {
        Some(key) if !key.is_empty() => Ok(key.to_string()),
        _ => Err("failed:body".into()),
    }
}

/// Connects without the player copying anything: their browser opens on OpenRouter, they log in and authorize, and
/// the key comes back to a port of this PC. Returns the state with the key already kept, as `ai_save_key` leaves it.
/// Errors: "busy" if one is already being waited for, "cancelled" if it was stopped or never came back, plus the ones
/// of the exchange.
#[tauri::command]
pub async fn ai_oauth_connect(app: tauri::AppHandle) -> Result<AiState, String> {
    if OAUTH_WAITING.swap(true, Ordering::SeqCst) { return Err("busy".into()); }
    let kept = tauri::async_runtime::spawn_blocking(move || {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let verifier = new_verifier();
        let state = new_verifier();
        crate::execution_profiles::open_external(&auth_url(port, &challenge_of(&verifier), &state))?;
        let code = wait_for_code(&listener, &state)?;
        let key = exchange(&code, &verifier)?;
        save_at(&store_path()?, &key)
    }).await;
    OAUTH_WAITING.store(false, Ordering::SeqCst);
    let state = kept.map_err(|e| e.to_string())??;
    KEY_KEPT.store(true, Ordering::SeqCst);
    let _ = app.emit_to("main", "gameaccess:ai-key", serde_json::json!({ "ending": state.ending }));
    if let Some(window) = app.get_webview_window(STEPS_LABEL) { let _ = window.close(); }
    Ok(state)
}

/// Stops the wait, when the player closes the dialog or presses cancel.
#[tauri::command]
pub fn ai_oauth_cancel() { OAUTH_WAITING.store(false, Ordering::SeqCst); }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_json_is_found_inside_what_the_model_wrote() {
        assert_eq!(json_in("{\"a\":1}").unwrap()["a"], 1);
        assert_eq!(json_in("```json
{\"a\":1}
```").unwrap()["a"], 1);
        assert_eq!(json_in("Here it is: {\"a\":{\"b\":2}} done").unwrap()["a"]["b"], 2);
        assert!(json_in("no json here").is_none());
        assert!(json_in("{broken").is_none());
    }

    #[test]
    fn keys_must_be_one_clean_token() {
        assert_eq!(clean_key("  sk-or-v1-abcdef0123456789  ").unwrap(), "sk-or-v1-abcdef0123456789");
        assert!(clean_key("short").is_err());
        assert!(clean_key("abcdef0123456789 with space").is_err());
        assert!(clean_key("abcdef0123456789\nnext").is_err());
    }

    #[test]
    fn only_a_free_model_of_openrouter_can_be_chosen() {
        assert_eq!(clean_model(" baidu/ernie-5.5-flash-preview:free ").unwrap(), "baidu/ernie-5.5-flash-preview:free");
        assert_eq!(clean_model(DEFAULT_MODEL).unwrap(), DEFAULT_MODEL);
        // Not free: it would start charging the player.
        assert!(clean_model("openai/gpt-5").is_err());
        assert!(clean_model("baidu/ernie-5.5-flash-preview").is_err());
        // Not a model name.
        assert!(clean_model("gemma:free").is_err());
        assert!(clean_model("a/b c:free").is_err());
    }

    #[test]
    fn the_catalog_keeps_the_free_models_that_answer_in_json() {
        let body = serde_json::json!({ "data": [
            { "id": "paid/one", "name": "Paid one", "supported_parameters": ["response_format", "structured_outputs"] },
            { "id": "maker/loose:free", "name": "Loose", "supported_parameters": ["response_format"] },
            { "id": "maker/no-json:free", "name": "No JSON", "supported_parameters": ["tools"] },
            { "id": "maker/strict:free", "name": "Strict", "supported_parameters": ["response_format", "structured_outputs"] },
        ] });
        let models = free_models(&body);
        assert_eq!(models.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(), ["maker/strict:free", "maker/loose:free"]);
        assert!(models[0].schema);
        assert!(!models[1].schema);
    }

    #[test]
    fn the_shape_asked_for_depends_on_the_model() {
        let schema = serde_json::json!({ "type": "object" });
        let (format, told) = answer_shape(&schema, true);
        assert_eq!(format["type"], "json_schema");
        assert_eq!(format["json_schema"]["schema"], schema);
        assert_eq!(format["json_schema"]["strict"], true);
        assert!(told.is_empty());
        let (format, told) = answer_shape(&schema, false);
        assert_eq!(format["type"], "json_object");
        assert!(told.contains("\"type\":\"object\""));
    }

    #[test]
    fn the_state_says_the_model_even_without_a_key() {
        let empty = state_of(&Stored::default());
        assert_eq!(empty, AiState { connected: false, ending: String::new(), model: DEFAULT_MODEL.to_string() });
        let chosen = state_of(&Stored { openrouter_key: Some("sk-or-v1-abcdef0123456789".into()), model: Some("maker/strict:free".into()), schema: true });
        assert_eq!(chosen, AiState { connected: true, ending: "6789".to_string(), model: "maker/strict:free".to_string() });
        // Sin modelo elegido va el de fabrica CON su propia bandera de esquema: `schema` es false hasta que se elige
        // uno, y tomarla de ahi le pediria `json_object` a un modelo que acepta el esquema.
        assert_eq!(model_of(&Stored::default()), (DEFAULT_MODEL.to_string(), DEFAULT_SCHEMA));
        assert_eq!(model_of(&Stored { openrouter_key: None, model: Some("maker/loose:free".into()), schema: false }), ("maker/loose:free".to_string(), false));
    }

    #[test]
    fn only_an_answer_that_was_not_json_is_asked_for_again() {
        assert!(worth_retrying("failed:json"));
        assert!(worth_retrying("failed:empty"));
        // Insistir no arregla ninguno de estos.
        assert!(!worth_retrying("rejected"));
        assert!(!worth_retrying("limit"));
        assert!(!worth_retrying("offline"));
        assert!(!worth_retrying("failed:500"));
    }

    #[test]
    fn the_challenge_is_the_sha256_of_the_verifier_in_base64url() {
        // El vector del RFC 7636, apendice B: con ese verificador el desafio es exactamente este.
        assert_eq!(challenge_of("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        // Y cada intento estrena verificador: dos seguidos no pueden salir iguales.
        assert_ne!(new_verifier(), new_verifier());
    }

    #[test]
    fn the_page_the_player_is_sent_to_carries_what_pkce_needs() {
        let url = auth_url(51423, "DESAFIO", "ESTADO");
        assert!(url.starts_with("https://openrouter.ai/auth?"));
        assert!(url.contains("callback_url=http%3A%2F%2Flocalhost%3A51423%2Fcallback"));
        assert!(url.contains("code_challenge=DESAFIO"));
        // S256 es el unico metodo que OpenRouter acepta.
        assert!(url.contains("code_challenge_method=S256"));
        assert!(url.contains("state=ESTADO"));
        // Con tope de credito, para que una clave que se filtre no vacie la cuenta del jugador.
        assert!(url.contains("limit=1"));
        assert!(url.contains("key_label=Game%20Access"));
    }

    #[test]
    fn only_the_callback_that_comes_back_with_our_state_counts() {
        let good = "GET /callback?code=abc123&state=ESTADO HTTP/1.1";
        assert_eq!(code_in_request(good, "ESTADO").as_deref(), Some("abc123"));
        // Otro estado es otra ventana, o alguien probando: no se toma.
        assert_eq!(code_in_request(good, "OTRO"), None);
        // Lo que el navegador pide de paso no trae codigo.
        assert_eq!(code_in_request("GET /favicon.ico HTTP/1.1", "ESTADO"), None);
        assert_eq!(code_in_request("GET /callback?state=ESTADO HTTP/1.1", "ESTADO"), None);
        assert_eq!(code_in_request("POST /callback?code=abc&state=ESTADO HTTP/1.1", "ESTADO"), None);
    }

    #[test]
    fn what_openrouter_s_statuses_mean() {
        assert_eq!(error_for(401), "rejected");
        assert_eq!(error_for(403), "rejected");
        assert_eq!(error_for(402), "limit");
        assert_eq!(error_for(429), "limit");
        assert_eq!(error_for(500), "failed:500");
    }
}
