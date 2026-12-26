//! La biblioteca de imágenes para armar colecciones (Seba, 2026-12-09): archivos sueltos que el jugador puede
//! reemplazar y a los que puede agregar los suyos. El instalador la deja en `biblioteca-imagenes\` junto a la aplicación,
//! y de ahí se copia a `%LOCALAPPDATA%\gameAccess\collections\library\`, que es la carpeta que se usa. Solo se copia lo
//! que falta: una imagen que el jugador reemplazó no se pisa con una actualización.

use std::fs;
use std::path::{Path, PathBuf};

const EXTENSIONS: [&str; 6] = ["webp", "png", "jpg", "jpeg", "avif", "svg"];

#[derive(serde::Serialize)]
pub struct Picture { set: String, kind: String, file: String, path: String }

#[derive(serde::Serialize)]
pub struct Library { folder: String, pictures: Vec<Picture> }

fn user_folder() -> Result<PathBuf, String> {
    let base = std::env::var_os("LOCALAPPDATA").ok_or("Windows application data is unavailable")?;
    let dir = PathBuf::from(base).join("gameAccess").join("collections").join("library");
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

/// The copy that came with the installer, or the repository's own folder in a development run.
fn shipped_folder() -> Option<PathBuf> {
    let installed = std::env::current_exe().ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join("biblioteca-imagenes")));
    installed.filter(|dir| dir.is_dir()).or_else(|| {
        let project = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../biblioteca-imagenes");
        project.is_dir().then_some(project)
    })
}

fn copy_missing(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for item in fs::read_dir(from)?.flatten() {
        let target = to.join(item.file_name());
        if item.path().is_dir() {
            copy_missing(&item.path(), &target)?;
        } else if !target.exists() {
            fs::copy(item.path(), target)?;
        }
    }
    Ok(())
}

fn folders(dir: &Path) -> Vec<(String, PathBuf)> {
    let Ok(items) = fs::read_dir(dir) else { return Vec::new() };
    items.flatten().filter(|item| item.path().is_dir())
        .map(|item| (item.file_name().to_string_lossy().to_string(), item.path())).collect()
}

/// Every picture in `<root>/<set>/<kind>/`.
fn scan(root: &Path) -> Vec<Picture> {
    let mut pictures = Vec::new();
    for (set, set_dir) in folders(root) {
        for (kind, kind_dir) in folders(&set_dir) {
            let Ok(items) = fs::read_dir(kind_dir) else { continue };
            for item in items.flatten() {
                let path = item.path();
                let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
                if !path.is_file() || !EXTENSIONS.contains(&ext.as_str()) { continue; }
                pictures.push(Picture {
                    set: set.clone(), kind: kind.clone(),
                    file: item.file_name().to_string_lossy().to_string(),
                    path: path.to_string_lossy().to_string(),
                });
            }
        }
    }
    pictures
}

#[tauri::command]
pub async fn collection_library() -> Result<Library, String> {
    let folder = user_folder()?;
    // A picture that could not be copied must not leave the editor without the rest.
    if let Some(shipped) = shipped_folder() {
        if let Err(error) = copy_missing(&shipped, &folder) { eprintln!("picture library: {error}"); }
    }
    Ok(Library { pictures: scan(&folder), folder: folder.to_string_lossy().to_string() })
}

/// The bytes of a picture the player chose in the open dialog, for the editors that keep a copy of it.
#[tauri::command]
pub async fn read_picture(path: String) -> Result<tauri::ipc::Response, String> {
    let ext = Path::new(&path).extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if !EXTENSIONS.contains(&ext.as_str()) && ext != "gif" { return Err("Not a picture".into()); }
    fs::read(&path).map(tauri::ipc::Response::new).map_err(|error| error.to_string())
}
