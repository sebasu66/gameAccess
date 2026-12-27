//! El arte de los juegos que viene de SteamGridDB (Seba lo encontró, 2026-11-22; vault/SteamGridDB.md).
//!
//! Steam publica para cada juego imágenes apaisadas; SteamGridDB, en cambio, tiene **arte cuadrado** (512 × 512 y
//! 1024 × 1024), que es lo más parecido que existe a un hexágono de la colmena, y logos con fondo transparente.
//!
//! **La clave es de cada jugador.** Sus términos de uso limitan el servicio al uso personal y no comercial, y Game
//! Access se cobra: no podemos poner una clave nuestra ni un proxy en nuestro servidor. Cada quien saca la suya en
//! las preferencias del sitio y la pega en Configuración › Apariencia; sin clave, esto no hace nada y la app anda
//! igual, con el arte de Steam.
//!
//! **Por qué vive en Rust y no en la interfaz**: la API no manda cabeceras de CORS, así que desde la ventana del
//! navegador el pedido ni sale. Y de paso la clave queda donde las otras, en un archivo que Windows protege (DPAPI)
//! para esta cuenta, y a la interfaz solo le llegan si hay una y sus últimos cuatro caracteres.
use std::{collections::HashMap, env, fs, io, path::{Path, PathBuf}, sync::Mutex};

const API: &str = "https://www.steamgriddb.com/api/v2";
/// Solo arte cuadrado: lo demás lo cubre mejor la propia imagen de Steam.
const SQUARE: &str = "512x512,1024x1024";
/// Cuánto se espera a su servidor antes de seguir sin arte.
const TIMEOUT_S: u64 = 15;

/// Lo consultado en esta sesión, para no volver a pedir lo mismo. `None` es «este juego no tiene» y también se
/// guarda: sus términos miran con lupa el uso automatizado, así que cada app id se pregunta una sola vez.
static SEEN: Mutex<Option<HashMap<u32, Option<String>>>> = Mutex::new(None);

#[derive(serde::Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct GridState {
    pub connected: bool,
    /// Los últimos cuatro caracteres de la clave, para reconocerla. Vacío sin clave.
    pub ending: String,
}

#[derive(serde::Serialize, serde::Deserialize, Debug, Default)]
struct Stored {
    key: Option<String>,
}

fn store_path() -> Result<PathBuf, String> {
    let base = env::var_os("LOCALAPPDATA").ok_or("Windows application data is unavailable")?;
    Ok(PathBuf::from(base).join("GameAccess").join("art").join("steamgriddb-key.dpapi"))
}

fn read_at(path: &Path) -> Result<Stored, String> {
    let encrypted = match fs::read(path) {
        Ok(data) => data,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(Stored::default()),
        Err(err) => return Err(format!("Cannot read the SteamGridDB key: {err}")),
    };
    let plain = crate::access_activation::windows_protection::unprotect(&encrypted)?;
    serde_json::from_slice(&plain).map_err(|_| "The SteamGridDB key is damaged".to_string())
}

fn write_at(path: &Path, stored: &Stored) -> Result<(), String> {
    if let Some(dir) = path.parent() { fs::create_dir_all(dir).map_err(|err| format!("Cannot create the folder: {err}"))?; }
    let plain = serde_json::to_vec(stored).map_err(|_| "Cannot encode the SteamGridDB key".to_string())?;
    let encrypted = crate::access_activation::windows_protection::protect(&plain)?;
    let temp = path.with_extension("tmp");
    fs::write(&temp, encrypted).map_err(|err| format!("Cannot save the SteamGridDB key: {err}"))?;
    fs::rename(&temp, path).map_err(|err| format!("Cannot save the SteamGridDB key: {err}"))
}

/// Una clave del sitio: un solo token sin espacios. El largo se deja holgado por si cambian el formato.
fn clean_key(key: &str) -> Result<String, String> {
    let key = key.trim();
    let fits = (16..=256).contains(&key.len()) && key.chars().all(|c| c.is_ascii_graphic());
    if fits { Ok(key.to_string()) } else { Err("bad_key".into()) }
}

fn state_of(stored: &Stored) -> GridState {
    match &stored.key {
        Some(key) => GridState { connected: true, ending: key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect() },
        None => GridState::default(),
    }
}

fn key_of() -> Option<String> {
    store_path().ok().and_then(|path| read_at(&path).ok()).and_then(|stored| stored.key)
}

/// Pide el arte cuadrado del juego y devuelve la dirección del primero. `None` si no hay clave, no hay arte o su
/// servidor no contesta: en todos esos casos la vista se queda con el arte de Steam.
fn fetch_art(app_id: u32, key: &str) -> Option<String> {
    let url = format!("{API}/grids/steam/{app_id}?dimensions={SQUARE}&nsfw=false&humor=false&types=static&limit=1");
    let client = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(TIMEOUT_S)).build().ok()?;
    let response = client.get(url).bearer_auth(key).send().ok()?;
    if !response.status().is_success() { return None; }
    let body: serde_json::Value = response.json().ok()?;
    body.get("data")?.as_array()?.first()?.get("url")?.as_str().map(str::to_string)
}

/// Cuántas imágenes se ofrecen para elegir.
const CHOICES: u32 = 24;

/// Una imagen para el selector: la entera y su miniatura.
#[derive(serde::Serialize, Debug, PartialEq)]
pub struct GridChoice {
    pub url: String,
    pub thumb: String,
    pub width: u64,
    pub height: u64,
}

/// De qué lista del sitio sale cada forma de la biblioteca (gameCard.ts) y con qué medidas.
fn source_of(shape: &str) -> Option<(&'static str, &'static str)> {
    match shape {
        "cover" => Some(("grids", "600x900,342x482,660x930")),
        "hex" => Some(("grids", SQUARE)),
        "header" => Some(("grids", "460x215,920x430")),
        "banner" => Some(("heroes", "1920x620,3840x1240,1600x650")),
        // The logos (transparent) and the icons of a game, for the hexagons of the hive: any size.
        "logo" => Some(("logos", "")),
        "icon" => Some(("icons", "")),
        _ => None,
    }
}

fn choices_of(body: &serde_json::Value) -> Vec<GridChoice> {
    let Some(items) = body.get("data").and_then(|data| data.as_array()) else { return Vec::new() };
    items.iter().filter_map(|item| {
        let url = item.get("url")?.as_str()?.to_string();
        let thumb = item.get("thumb").and_then(|thumb| thumb.as_str()).unwrap_or(&url).to_string();
        let size = |field: &str| item.get(field).and_then(|value| value.as_u64()).unwrap_or(0);
        Some(GridChoice { thumb, width: size("width"), height: size("height"), url })
    }).collect()
}

/// Las imágenes de una forma de un juego, para que el jugador elija. Sin ninguna, la lista va vacía; "no_key",
/// "bad_key" u "unreachable" si no se pudo preguntar.
#[tauri::command]
pub async fn steamgrid_list(app_id: u32, shape: String) -> Result<Vec<GridChoice>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (list, dimensions) = source_of(&shape).ok_or("bad_shape")?;
        let key = key_of().ok_or("no_key")?;
        let sizes = if dimensions.is_empty() { String::new() } else { format!("dimensions={dimensions}&") };
        let url = format!("{API}/{list}/steam/{app_id}?{sizes}nsfw=false&humor=false&types=static&limit={CHOICES}");
        let client = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(TIMEOUT_S)).build().map_err(|_| "unreachable")?;
        let response = client.get(url).bearer_auth(key).send().map_err(|_| "unreachable")?;
        match response.status().as_u16() {
            200..=299 => Ok(choices_of(&response.json().map_err(|_| "unreachable")?)),
            404 => Ok(Vec::new()),
            401 | 403 => Err("bad_key".to_string()),
            _ => Err("unreachable".to_string()),
        }
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn steamgrid_state() -> Result<GridState, String> {
    tauri::async_runtime::spawn_blocking(|| Ok(state_of(&read_at(&store_path()?)?))).await.map_err(|e| e.to_string())?
}

/// Guarda la clave que el jugador pegó en Configuración. "bad_key" si no parece una clave.
#[tauri::command]
pub async fn steamgrid_save_key(key: String) -> Result<GridState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = store_path()?;
        let mut stored = read_at(&path)?;
        stored.key = Some(clean_key(&key)?);
        write_at(&path, &stored)?;
        if let Ok(mut seen) = SEEN.lock() { seen.take(); }
        Ok(state_of(&stored))
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn steamgrid_forget() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        if let Ok(mut seen) = SEEN.lock() { seen.take(); }
        match fs::remove_file(store_path()?) {
            Ok(()) => Ok(()),
            Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(err) => Err(err.to_string()),
        }
    }).await.map_err(|e| e.to_string())?
}

/// El arte cuadrado de un juego, o nada. Cada app id se pregunta una sola vez por sesión.
#[tauri::command]
pub async fn steamgrid_art(app_id: u32) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if let Ok(seen) = SEEN.lock() {
            if let Some(found) = seen.as_ref().and_then(|map| map.get(&app_id)) { return Ok(found.clone()); }
        }
        let art = key_of().and_then(|key| fetch_art(app_id, &key));
        if let Ok(mut seen) = SEEN.lock() { seen.get_or_insert_with(HashMap::new).insert(app_id, art.clone()); }
        Ok(art)
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn una_clave_con_espacios_o_vacia_no_pasa() {
        assert!(clean_key("").is_err());
        assert!(clean_key("con espacios adentro de la clave").is_err());
        assert_eq!(clean_key("  abcdefghijklmnop  ").unwrap(), "abcdefghijklmnop");
    }

    #[test]
    fn el_estado_solo_cuenta_los_ultimos_cuatro() {
        let sin = state_of(&Stored::default());
        assert!(!sin.connected && sin.ending.is_empty());
        let con = state_of(&Stored { key: Some("abcdefghijklmnop".into()) });
        assert!(con.connected);
        assert_eq!(con.ending, "mnop");
    }
}
