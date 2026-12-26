//! Putting a script plugin on disk and taking it away: one folder per plugin in the app's data, with its code and the
//! `settings.json` the player's choices are kept in.

use super::{present, valid, wake, Manifest};
use std::{fs, path::{Path, PathBuf}};

/// The folder of a downloaded package, when what it holds is a script plugin: its `manifest.json` is at the top or in
/// the only folder. Anything else is a plugin of the older kind, installed as before.
pub(crate) fn package(extracted: &Path) -> Option<PathBuf> {
    let written_as_script = |folder: &Path| fs::read_to_string(folder.join("manifest.json")).ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(text.trim_start_matches('\u{feff}')).ok())
        .is_some_and(|value| value.get("script").is_some() && value.get("endpoint").is_none());
    if written_as_script(extracted) { return Some(extracted.to_path_buf()); }
    let entries: Vec<PathBuf> = fs::read_dir(extracted).ok()?.flatten().map(|entry| entry.path()).collect();
    match entries.as_slice() {
        [only] if only.is_dir() && written_as_script(only) => Some(only.clone()),
        _ => None,
    }
}

fn manifest_of(folder: &Path) -> Result<Manifest, String> {
    let text = fs::read_to_string(folder.join("manifest.json")).map_err(|e| e.to_string())?;
    let manifest: Manifest = serde_json::from_str(text.trim_start_matches('\u{feff}'))
        .map_err(|e| format!("El manifest.json no sigue el formato: {e}"))?;
    if !valid(&manifest) || !folder.join(&manifest.script).is_file() {
        return Err("El plugin no sigue el formato de Game Access.".to_string());
    }
    Ok(manifest)
}

/// Only the files at the top: a script plugin is its manifest, its code and little else.
fn copy_files(from: &Path, to: &Path) -> Result<(), String> {
    for entry in fs::read_dir(from).map_err(|e| e.to_string())?.flatten() {
        if entry.path().is_file() { fs::copy(entry.path(), to.join(entry.file_name())).map_err(|e| e.to_string())?; }
    }
    Ok(())
}

/// Installs or updates, keeping the player's settings. Returns the plugin's id.
pub(crate) fn install(from: &Path, root: &Path) -> Result<String, String> {
    let id = manifest_of(from)?.id;
    // Prepared beside the plugins folder and moved in, so a half copy is never a plugin.
    let staging = root.parent().ok_or("No se encontró la carpeta de datos.")?.join("plugins-staging");
    let _ = fs::remove_dir_all(&staging);
    let (new, old, target) = (staging.join("new"), staging.join("old"), root.join(&id));
    let result = (|| {
        fs::create_dir_all(&new).map_err(|e| e.to_string())?;
        fs::create_dir_all(root).map_err(|e| e.to_string())?;
        copy_files(from, &new)?;
        let settings = target.join("settings.json");
        if settings.is_file() { fs::copy(&settings, new.join("settings.json")).map_err(|e| e.to_string())?; }
        if target.exists() { fs::rename(&target, &old).map_err(|e| format!("No se pudo reemplazar el plugin: {e}"))?; }
        fs::rename(&new, &target).map_err(|e| {
            let _ = fs::rename(&old, &target);
            format!("No se pudo instalar el plugin: {e}")
        })
    })();
    let _ = fs::remove_dir_all(&staging);
    result.map(|_| id)
}

/// Every script plugin on disk, on or off.
pub(crate) fn ids() -> Vec<String> {
    present().into_iter().map(|plugin| plugin.manifest.id).collect()
}

pub(crate) fn folder_of(id: &str) -> Option<PathBuf> {
    present().into_iter().find(|plugin| plugin.manifest.id == id).map(|plugin| plugin.folder)
}

/// Deletes an installed plugin's folder; its downloads leave the database right after.
pub(crate) fn uninstall(id: &str, folder: &Path) -> Result<(), String> {
    if folder.parent() != crate::plugin_registry::script_plugins_root().as_deref() {
        return Err("Este plugin no se instaló desde Game Access: hay que borrarlo a mano.".into());
    }
    fs::remove_dir_all(folder).map_err(|e| format!("No se pudo borrar la carpeta del plugin: {e}"))?;
    wake(id);
    Ok(())
}

