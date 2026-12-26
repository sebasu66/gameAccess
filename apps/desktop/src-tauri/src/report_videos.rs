//! The narrated video an AI makes for a suggestion report. It arrives as an https link (a web AI) or a file of this PC;
//! either way it ends up in the app's own folder (the only one the asset protocol can play from), and copies no report uses any more are removed.

use std::fs;
use std::io::{self, Read};
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MAX_BYTES: u64 = 700 * 1024 * 1024;
const EXTENSIONS: [&str; 2] = ["mp4", "webm"];

fn videos_dir() -> Result<PathBuf, String> {
    let base = std::env::var_os("LOCALAPPDATA").ok_or("No local data folder")?;
    let dir = PathBuf::from(base).join("gameAccess").join("reports").join("videos");
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

fn allowed(extension: Option<&str>) -> Option<String> {
    extension
        .map(str::to_ascii_lowercase)
        .filter(|value| EXTENSIONS.contains(&value.as_str()))
}

fn target(app_id: u64, extension: &str) -> Result<PathBuf, String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or_default();
    Ok(videos_dir()?.join(format!("{app_id}-{stamp}.{extension}")))
}

fn copy_file(source: &str, app_id: u64) -> Result<PathBuf, String> {
    let source = PathBuf::from(source);
    let extension = allowed(source.extension().and_then(|value| value.to_str()))
        .ok_or("Only .mp4 and .webm videos")?;
    let meta = fs::metadata(&source).map_err(|_| "The video file does not exist".to_string())?;
    if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_BYTES {
        return Err("The video must be a file of up to 700 MB".into());
    }
    let target = target(app_id, &extension)?;
    fs::copy(&source, &target).map_err(|error| error.to_string())?;
    Ok(target)
}

/// A web AI cannot hand over a file of this PC: it gives an https link and the video is downloaded. The type is the
/// server's `video/mp4` or `video/webm`; while it arrives it is a `.part` file, which pruning leaves alone.
fn download(url: &str, app_id: u64) -> Result<PathBuf, String> {
    let client = reqwest::blocking::Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(15 * 60))
        .build()
        .map_err(|error| error.to_string())?;
    let response = client
        .get(url)
        .send()
        .and_then(|response| response.error_for_status())
        .map_err(|error| error.to_string())?;
    let kind = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(str::trim)
        .unwrap_or_default()
        .to_ascii_lowercase();
    let extension = match kind.as_str() {
        "video/mp4" => "mp4",
        "video/webm" => "webm",
        _ => return Err("The link is not an mp4 or webm video file".into()),
    };
    let target = target(app_id, extension)?;
    let part = target.with_extension("part");
    let written = fs::File::create(&part)
        .and_then(|mut file| io::copy(&mut response.take(MAX_BYTES + 1), &mut file))
        .map_err(|error| error.to_string());
    match written {
        Ok(size) if size > 0 && size <= MAX_BYTES => {
            fs::rename(&part, &target).map_err(|error| error.to_string())?;
            Ok(target)
        }
        other => {
            let _ = fs::remove_file(&part);
            Err(other.err().unwrap_or_else(|| "The video must be of up to 700 MB".into()))
        }
    }
}

/// `source` is an https link or a file of this PC; answers with the path of the app's own copy.
#[tauri::command]
pub async fn report_video_import(source: String, app_id: u64) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let target = if source.starts_with("https://") {
            download(&source, app_id)?
        } else {
            copy_file(&source, app_id)?
        };
        Ok(target.to_string_lossy().into_owned())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Removes every copied video that is not in `keep`.
#[tauri::command]
pub async fn report_videos_prune(keep: Vec<String>) -> Result<(), String> {
    let keep: Vec<PathBuf> = keep.into_iter().map(PathBuf::from).collect();
    for entry in fs::read_dir(videos_dir()?).map_err(|error| error.to_string())? {
        let path = entry.map_err(|error| error.to_string())?.path();
        if path.is_file() && !keep.contains(&path) && path.extension() != Some("part".as_ref()) {
            let _ = fs::remove_file(path);
        }
    }
    Ok(())
}
