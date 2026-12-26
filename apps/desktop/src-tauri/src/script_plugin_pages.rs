//! The two things a script plugin cannot do from its own page: read a site that only answers a browser, and find the
//! file a download page hands out. Each opens its own hidden window on the site, with no way into the app, limited to
//! the plugin's hosts, and closes it.

use super::{close_message_channel, net};
use std::{sync::mpsc, time::{Duration, Instant}};

const LIMIT: Duration = Duration::from_secs(45);

fn allowed(url: &tauri::Url, hosts: &[String]) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|host| net::host_allowed(host, hosts))
}

/// A file a page may hand out from a host of its own (a CDN the plugin cannot know in advance).
fn looks_like_file(url: &tauri::Url) -> bool {
    let path = url.path().to_ascii_lowercase();
    url.scheme() == "https" && [".rar", ".zip", ".7z", ".iso", ".exe", ".001", ".torrent"].iter().any(|end| path.ends_with(end))
}

enum Event { Loaded, File(String) }

fn open(app: &tauri::AppHandle, address: &str, hosts: &[String]) -> Result<(tauri::WebviewWindow, mpsc::Receiver<Event>), String> {
    let target = tauri::Url::parse(address).map_err(|_| "Invalid address".to_string())?;
    if !allowed(&target, hosts) { return Err(format!("Address not allowed for this plugin: {}", target.host_str().unwrap_or_default())); }
    let (send, events) = mpsc::channel::<Event>();
    let (navigated, popped, downloaded, loaded) = (send.clone(), send.clone(), send.clone(), send);
    let (navigation_hosts, popup_hosts) = (hosts.to_vec(), hosts.to_vec());
    let label = format!("script-plugin-page-{}", uuid::Uuid::new_v4());
    let blank = tauri::Url::parse("about:blank").map_err(|e| e.to_string())?;
    let handle = app.clone();
    let popup_label = label.clone();
    let window = tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::External(blank))
        .visible(false).focused(false).skip_taskbar(true).incognito(true)
        .on_navigation(move |url| {
            if url.as_str() == "about:blank" || allowed(url, &navigation_hosts) { return true; }
            if looks_like_file(url) { let _ = navigated.send(Event::File(url.to_string())); }
            false
        })
        .on_new_window(move |url, _| {
            use tauri::Manager;
            // Some sites start the download in a pop-up: it opens in this same hidden window, or is the file itself.
            if looks_like_file(&url) { let _ = popped.send(Event::File(url.to_string())); }
            else if allowed(&url, &popup_hosts) { if let Some(window) = handle.get_webview_window(&popup_label) { let _ = window.navigate(url); } }
            tauri::webview::NewWindowResponse::Deny
        })
        .on_download(move |_, event| {
            if let tauri::webview::DownloadEvent::Requested { url, .. } = event { let _ = downloaded.send(Event::File(url.to_string())); }
            false
        })
        .on_page_load(move |_, payload| {
            if payload.event() == tauri::webview::PageLoadEvent::Finished && payload.url().scheme() == "https" { let _ = loaded.send(Event::Loaded); }
        })
        .build().map_err(|e| e.to_string())?;
    let started = close_message_channel(&window).and_then(|_| {
        std::thread::sleep(Duration::from_millis(300));
        window.navigate(target).map_err(|e| e.to_string())
    });
    if let Err(error) = started { let _ = window.destroy(); return Err(error); }
    Ok((window, events))
}

/// Opens the page and returns the address of the download it starts. `script` is the plugin's own, run in the page
/// every second (to press the site's buttons).
pub fn capture_download(app: &tauri::AppHandle, address: &str, script: &str, hosts: &[String]) -> Result<String, String> {
    let (window, events) = open(app, address, hosts)?;
    let (started, mut loaded) = (Instant::now(), false);
    let found = loop {
        match events.recv_timeout(Duration::from_secs(1)) {
            Ok(Event::File(url)) => break Ok(url),
            Ok(Event::Loaded) => loaded = true,
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => break Err("The page window closed".to_string()),
        }
        if started.elapsed() > LIMIT { break Err("The page did not start a download in 45 seconds".to_string()); }
        if loaded && !script.is_empty() { let _ = window.eval(script); }
    };
    let _ = window.destroy();
    found
}

/// The HTML of a page once a browser has loaded it.
#[cfg(windows)]
pub fn read(app: &tauri::AppHandle, address: &str, hosts: &[String]) -> Result<String, String> {
    use webview2_com::ExecuteScriptCompletedHandler;
    use windows_core::HSTRING;
    let (window, events) = open(app, address, hosts)?;
    let started = Instant::now();
    let result = loop {
        match events.recv_timeout(LIMIT.saturating_sub(started.elapsed())) {
            Ok(Event::Loaded) => break Ok(()),
            Ok(Event::File(_)) => {}
            Err(_) => break Err("The page did not load in 45 seconds".to_string()),
        }
    }.and_then(|_| {
        // Pages that check the browser first redirect a moment after loading.
        std::thread::sleep(Duration::from_secs(3));
        let (send, html) = mpsc::channel();
        window.with_webview(move |webview| {
            let handler = ExecuteScriptCompletedHandler::create(Box::new(move |_, json| { let _ = send.send(json); Ok(()) }));
            if let Ok(core) = unsafe { webview.controller().CoreWebView2() } {
                let _ = unsafe { core.ExecuteScript(&HSTRING::from("document.documentElement.outerHTML"), &handler) };
            }
        }).map_err(|e| e.to_string())?;
        let json = html.recv_timeout(Duration::from_secs(20)).map_err(|_| "The page did not answer".to_string())?;
        serde_json::from_str::<String>(&json).map_err(|e| e.to_string())
    });
    let _ = window.destroy();
    result
}

#[cfg(not(windows))]
pub fn read(_app: &tauri::AppHandle, _address: &str, _hosts: &[String]) -> Result<String, String> {
    Err("Script plugins only run on Windows".into())
}
