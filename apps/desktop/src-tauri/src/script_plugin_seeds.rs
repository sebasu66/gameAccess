//! How many are sharing a torrent, asked to its UDP trackers (BEP 15 scrape), with a short cache. A generic service:
//! it takes a magnet and knows nothing about where it came from.

use super::net;
use std::{collections::HashMap, net::{ToSocketAddrs, UdpSocket}, sync::{mpsc, LazyLock, Mutex}, time::{Duration, Instant}};

const FALLBACK: [&str; 2] = ["udp://tracker.opentrackr.org:1337/announce", "udp://open.stealth.si:80/announce"];
const TTL: Duration = Duration::from_secs(600);
static CACHE: LazyLock<Mutex<HashMap<[u8; 20], (Instant, Option<u32>)>>> = LazyLock::new(Default::default);

fn info_hash(text: &str) -> Option<[u8; 20]> {
    let mut hash = [0u8; 20];
    if text.len() == 40 && text.bytes().all(|b| b.is_ascii_hexdigit()) {
        for (i, byte) in hash.iter_mut().enumerate() { *byte = u8::from_str_radix(&text[i * 2..i * 2 + 2], 16).ok()?; }
        return Some(hash);
    }
    if text.len() != 32 { return None; }
    let (mut bits, mut count, mut at) = (0u32, 0u32, 0usize);
    for c in text.bytes() {
        let value = match c.to_ascii_uppercase() { c @ b'A'..=b'Z' => c - b'A', c @ b'2'..=b'7' => c - b'2' + 26, _ => return None };
        bits = (bits << 5) | u32::from(value);
        count += 5;
        if count >= 8 { count -= 8; hash[at] = (bits >> count) as u8; at += 1; }
    }
    Some(hash)
}

fn parse(magnet: &str) -> Option<([u8; 20], Vec<String>)> {
    let url = tauri::Url::parse(&magnet.replace("&amp;", "&")).ok()?;
    if url.scheme() != "magnet" { return None; }
    let hash = url.query_pairs().find_map(|(k, v)| (k == "xt").then(|| v.strip_prefix("urn:btih:").and_then(info_hash)).flatten())?;
    let mut trackers: Vec<String> = url.query_pairs().filter(|(k, _)| k == "tr").map(|(_, v)| v.into_owned()).chain(FALLBACK.iter().map(|t| t.to_string()))
        .filter(|t| t.starts_with("udp://")).collect();
    trackers.sort();
    trackers.dedup();
    trackers.truncate(6);
    Some((hash, trackers))
}

fn scrape(tracker: &str, hash: &[u8; 20]) -> Option<u32> {
    let url = tauri::Url::parse(tracker).ok()?;
    let address = (url.host_str()?, url.port()?).to_socket_addrs().ok()?.find(|a| a.is_ipv4() && net::public(a.ip()))?;
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.set_read_timeout(Some(Duration::from_millis(2500))).ok()?;
    socket.connect(address).ok()?;
    let transaction: [u8; 4] = uuid::Uuid::new_v4().as_bytes()[..4].try_into().ok()?;
    let mut hello = [0u8; 16];
    hello[..8].copy_from_slice(&0x0417_2710_1980u64.to_be_bytes());
    hello[12..].copy_from_slice(&transaction);
    socket.send(&hello).ok()?;
    let mut answer = [0u8; 64];
    let length = socket.recv(&mut answer).ok()?;
    if length < 16 || answer[..4] != [0, 0, 0, 0] || answer[4..8] != transaction { return None; }
    let mut request = [0u8; 36];
    request[..8].copy_from_slice(&answer[8..16]);
    request[8..12].copy_from_slice(&2u32.to_be_bytes());
    request[12..16].copy_from_slice(&transaction);
    request[16..].copy_from_slice(hash);
    socket.send(&request).ok()?;
    let length = socket.recv(&mut answer).ok()?;
    if length < 20 || answer[..4] != [0, 0, 0, 2] || answer[4..8] != transaction { return None; }
    Some(u32::from_be_bytes(answer[8..12].try_into().ok()?))
}

/// The highest count any tracker gives, per magnet. What has not answered by the deadline is left out now and is in
/// the cache for the next question.
pub fn lookup(magnets: &[String], deadline: Duration) -> HashMap<String, u32> {
    let mut found = HashMap::new();
    let (send, answers) = mpsc::channel::<(String, Option<u32>)>();
    let mut asked = 0;
    for magnet in magnets.iter().take(24) {
        let Some((hash, trackers)) = parse(magnet) else { continue };
        if let Some((at, seeds)) = CACHE.lock().unwrap_or_else(|e| e.into_inner()).get(&hash) {
            if at.elapsed() < TTL { if let Some(seeds) = seeds { found.insert(magnet.clone(), *seeds); } continue; }
        }
        asked += 1;
        let (send, magnet) = (send.clone(), magnet.clone());
        std::thread::spawn(move || {
            let parts: Vec<_> = trackers.into_iter().map(|t| std::thread::spawn(move || scrape(&t, &hash))).collect();
            let seeds = parts.into_iter().filter_map(|p| p.join().ok().flatten()).max();
            CACHE.lock().unwrap_or_else(|e| e.into_inner()).insert(hash, (Instant::now(), seeds));
            let _ = send.send((magnet, seeds));
        });
    }
    let until = Instant::now() + deadline;
    while asked > 0 {
        let Ok((magnet, seeds)) = answers.recv_timeout(until.saturating_duration_since(Instant::now())) else { break };
        asked -= 1;
        if let Some(seeds) = seeds { found.insert(magnet, seeds); }
    }
    found
}
