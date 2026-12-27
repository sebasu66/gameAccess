//! The collection designs and their pictures, as files (Seba, 2026-12-05).
//!
//! A collection's look is one JSON document (see `docs/COLLECTION_DESIGNS.md`). Each one is saved as
//! `%LOCALAPPDATA%\gameAccess\collections\designs\<name>.json`, and the pictures a design uses (the ones the player's AI
//! uploads through MCP) go in `...\collections\assets\<name>.<ext>`. The designs that come with the installer are in the
//! window's own files (`public/collection-designs/`), not here, so they stay as they were shipped.

use std::fs;
use std::path::PathBuf;

const DESIGN_MAX: usize = 2_000_000;
const ASSET_MAX: usize = 6_000_000;

fn folder(kind: &str) -> Result<PathBuf, String> {
    let base = std::env::var_os("LOCALAPPDATA").ok_or("Windows application data is unavailable")?;
    let dir = PathBuf::from(base).join("gameAccess").join("collections").join(kind);
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

/// Letters, digits, `-` and `_`, in lower case: a name can't point anywhere else than its own folder.
fn clean(name: &str) -> Result<String, String> {
    let name: String = name.trim().to_lowercase().chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' }).collect();
    let name = name.trim_matches('-').to_string();
    if name.is_empty() || name.len() > 60 { return Err("The name must have 1 to 60 letters, digits, - or _.".into()); }
    Ok(name)
}

#[derive(serde::Serialize)]
pub struct Entry { name: String, bytes: u64, modified: u64 }

fn entries(kind: &str, extensions: &[&str]) -> Result<Vec<Entry>, String> {
    let mut found = Vec::new();
    for item in fs::read_dir(folder(kind)?).map_err(|error| error.to_string())?.flatten() {
        let path = item.path();
        let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
        if !extensions.contains(&ext.as_str()) { continue; }
        let meta = item.metadata().map_err(|error| error.to_string())?;
        let modified = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
        found.push(Entry { name: item.file_name().to_string_lossy().to_string(), bytes: meta.len(), modified });
    }
    found.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(found)
}

#[tauri::command]
pub fn collection_design_list() -> Result<Vec<Entry>, String> { entries("designs", &["json"]) }

#[tauri::command]
pub fn collection_design_read(name: String) -> Result<String, String> {
    let path = folder("designs")?.join(format!("{}.json", clean(&name)?));
    fs::read_to_string(path).map_err(|_| format!("There is no saved design called \"{name}\"."))
}

#[tauri::command]
pub fn collection_design_write(name: String, json: String) -> Result<String, String> {
    if json.len() > DESIGN_MAX { return Err("The design is too big.".into()); }
    serde_json::from_str::<serde_json::Value>(&json).map_err(|error| format!("Not valid JSON: {error}"))?;
    let name = clean(&name)?;
    fs::write(folder("designs")?.join(format!("{name}.json")), json).map_err(|error| error.to_string())?;
    Ok(name)
}

#[tauri::command]
pub fn collection_design_delete(name: String) -> Result<(), String> {
    fs::remove_file(folder("designs")?.join(format!("{}.json", clean(&name)?))).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn collection_asset_list() -> Result<Vec<Entry>, String> { entries("assets", &["png", "jpg", "webp", "gif"]) }

/// Saves a picture the AI sends (base64) or one on this PC (`source`, a path) under `name`. Returns the file name, which
/// the design refers to as `asset:<file name>`.
#[tauri::command]
pub async fn collection_asset_save(name: String, base64: Option<String>, source: Option<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use base64::Engine as _;
        let bytes = match (base64, source) {
            (Some(data), _) => {
                let data = data.split_once(',').map(|(_, rest)| rest).unwrap_or(&data).to_string();
                base64::engine::general_purpose::STANDARD.decode(data.trim()).map_err(|_| "The picture is not valid base64.".to_string())?
            }
            (None, Some(path)) => fs::read(path.trim()).map_err(|error| error.to_string())?,
            _ => return Err("Send the picture as base64 or give the path of a file.".to_string()),
        };
        if bytes.len() > ASSET_MAX { return Err(format!("The picture is too big (limit {} MB).", ASSET_MAX / 1_000_000)); }
        let ext = match crate::steam_artwork::picture_type(&bytes) {
            Some("image/png") => "png", Some("image/jpeg") => "jpg", Some("image/webp") => "webp", Some("image/gif") => "gif",
            _ => return Err("Only PNG, JPEG, WebP and GIF pictures are accepted.".to_string()),
        };
        let stem = clean(name.rsplit_once('.').map(|(stem, _)| stem).unwrap_or(&name))?;
        let file = format!("{stem}.{ext}");
        // Same name, other format: the old file goes, so a name always means one picture.
        for other in ["png", "jpg", "webp", "gif"] { if other != ext { let _ = fs::remove_file(folder("assets")?.join(format!("{stem}.{other}"))); } }
        fs::write(folder("assets")?.join(&file), bytes).map_err(|error| error.to_string())?;
        Ok(file)
    }).await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn collection_asset_read(file: String) -> Result<String, String> {
    use base64::Engine as _;
    let file = file.trim();
    if file.contains(['/', '\\']) || file.contains("..") { return Err("Not a picture of the collections.".into()); }
    let bytes = fs::read(folder("assets")?.join(file)).map_err(|_| format!("There is no uploaded picture called \"{file}\"."))?;
    let kind = crate::steam_artwork::picture_type(&bytes).ok_or("not a picture")?;
    Ok(format!("data:{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes)))
}

#[tauri::command]
pub fn collection_asset_delete(file: String) -> Result<(), String> {
    let file = file.trim();
    if file.contains(['/', '\\']) || file.contains("..") { return Err("Not a picture of the collections.".into()); }
    fs::remove_file(folder("assets")?.join(file)).map_err(|error| error.to_string())
}
