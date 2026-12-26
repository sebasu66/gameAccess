//! The only network a script plugin has: https, to the hosts it is allowed, never a local or private address.

use std::{collections::HashMap, io::Read, net::{IpAddr, SocketAddr, ToSocketAddrs}, time::{Duration, Instant}};

const MAX_BODY: u64 = 64 * 1024 * 1024;
const MAX_TIMEOUT_MS: u64 = 60_000;

#[derive(Default, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchOptions { #[serde(default)] pub headers: HashMap<String, String>, pub timeout_ms: Option<u64>, pub method: Option<String>, pub body: Option<String> }

#[derive(serde::Serialize)]
pub struct FetchAnswer { pub status: u16, pub headers: HashMap<String, String>, pub text: String }

/// `gofile.io` is that host only; `*.gofile.io` is any subdomain of it.
pub fn host_allowed(host: &str, allowed: &[String]) -> bool {
    let host = host.to_ascii_lowercase();
    allowed.iter().any(|rule| match rule.strip_prefix("*.") {
        Some(domain) => host.strip_suffix(domain).is_some_and(|rest| rest.ends_with('.') && rest.len() > 1),
        None => host == *rule,
    })
}

pub fn public(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(ip) => {
            let [a, b, ..] = ip.octets();
            !(ip.is_private() || ip.is_loopback() || ip.is_link_local() || ip.is_broadcast() || ip.is_multicast() || ip.is_documentation()
                || a == 0 || a >= 240 || (a == 100 && (64..128).contains(&b)) || (a == 198 && (18..20).contains(&b)))
        }
        IpAddr::V6(ip) => match ip.to_ipv4_mapped() {
            Some(v4) => public(IpAddr::V4(v4)),
            // Only global unicast (2000::/3) is a public address.
            None => ip.segments()[0] & 0xe000 == 0x2000,
        },
    }
}

/// The time given is for the whole request, redirects and body included: a server that trickles does not hold it.
pub fn fetch(address: &str, options: &FetchOptions, allowed: &[String]) -> Result<FetchAnswer, String> {
    let deadline = Instant::now() + Duration::from_millis(options.timeout_ms.unwrap_or(MAX_TIMEOUT_MS).clamp(1000, MAX_TIMEOUT_MS));
    let mut url = tauri::Url::parse(address).map_err(|_| "Invalid address".to_string())?;
    let mut post = options.method.as_deref().is_some_and(|m| m.eq_ignore_ascii_case("POST"));
    for _ in 0..10 {
        let host = url.host_str().unwrap_or_default().to_string();
        if url.scheme() != "https" || !host_allowed(&host, allowed) { return Err(format!("Address not allowed for this plugin: {}://{host}", url.scheme())); }
        let found: Vec<SocketAddr> = (host.as_str(), url.port_or_known_default().unwrap_or(443)).to_socket_addrs().map_err(|e| format!("{host}: {e}"))?.collect();
        if found.is_empty() || found.iter().any(|a| !public(a.ip())) { return Err(format!("{host} is not a public address")); }
        let left = deadline.checked_duration_since(Instant::now()).ok_or("Timed out")?;
        // The connection goes to the addresses just checked, not to whatever the name answers a moment later.
        let client = reqwest::blocking::Client::builder().redirect(reqwest::redirect::Policy::none()).resolve_to_addrs(&host, &found).no_proxy().timeout(left)
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)").build().map_err(|e| e.to_string())?;
        let mut request = if post { client.post(url.as_str()).body(options.body.clone().unwrap_or_default()) } else { client.get(url.as_str()) };
        for (name, value) in &options.headers {
            // The client keeps no cookies of its own: a site's session is the one the script sends.
            if !["host", "content-length", "connection"].contains(&name.to_ascii_lowercase().as_str()) { request = request.header(name, value); }
        }
        let response = request.send().map_err(|e| {
            let e = e.without_url();
            let mut text = e.to_string();
            let mut cause = std::error::Error::source(&e);
            while let Some(next) = cause { text = format!("{text}: {next}"); cause = next.source(); }
            text
        })?;
        if response.status().is_redirection() {
            // As a browser does: a form answered with 301, 302 or 303 goes on with a plain GET.
            if post && ![301, 302, 303].contains(&response.status().as_u16()) { return Err("A POST request cannot be redirected".into()); }
            post = false;
            let next = response.headers().get("location").and_then(|v| v.to_str().ok()).ok_or("Redirect without a location")?;
            url = url.join(next).map_err(|_| "Invalid redirect".to_string())?;
            continue;
        }
        let status = response.status().as_u16();
        let headers = response.headers().iter().filter_map(|(k, v)| Some((k.to_string(), v.to_str().ok()?.to_string()))).collect();
        let mut body = Vec::new();
        response.take(MAX_BODY + 1).read_to_end(&mut body).map_err(|e| e.to_string())?;
        if body.len() as u64 > MAX_BODY { return Err("The answer is too large".into()); }
        return Ok(FetchAnswer { status, headers, text: String::from_utf8_lossy(&body).trim_start_matches('\u{feff}').to_string() });
    }
    Err("Too many redirects".into())
}
