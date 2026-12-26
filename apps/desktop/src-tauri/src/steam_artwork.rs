use std::sync::OnceLock;

static CLIENT: OnceLock<reqwest::blocking::Client> = OnceLock::new();

fn get_client() -> &'static reqwest::blocking::Client {
    CLIENT.get_or_init(|| {
        reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(6))
            .build()
            .unwrap_or_else(|_| reqwest::blocking::Client::new())
    })
}

/// Which store asset a card asks for.
#[derive(Clone, Copy)]
enum ArtSize {
    /// The 300x450 capsule (cards at or below 300 device pixels).
    Small,
    /// The 600x900 capsule.
    Large,
    /// The hashed header, for wide cards whose unhashed `header.jpg` does not exist.
    Wide,
}

/// Each portrait size falls back to the other, because some titles only publish one of them; the header falls
/// back to the 616x353 main capsule. A portrait never falls back to a wide asset.
fn portrait_url(response: &serde_json::Value, app_id: u32, size: ArtSize) -> Option<String> {
    let item = response
        .get("response")?
        .get("store_items")?
        .as_array()?
        .first()?;
    if item.get("appid")?.as_u64()? != u64::from(app_id) {
        return None;
    }
    let assets = item.get("assets")?;
    let (first, second) = match size {
        ArtSize::Small => ("library_capsule", "library_capsule_2x"),
        ArtSize::Large => ("library_capsule_2x", "library_capsule"),
        ArtSize::Wide => ("header", "main_capsule"),
    };
    let filename = assets
        .get(first)
        .or_else(|| assets.get(second))?
        .as_str()?;
    let template = assets.get("asset_url_format")?.as_str()?;
    if !template.starts_with(&format!("steam/apps/{app_id}/")) || filename.contains("..") {
        return None;
    }
    Some(format!(
        "https://shared.akamai.steamstatic.com/store_item_assets/{}",
        template.replace("${FILENAME}", filename)
    ))
}

fn fetch_portrait(app_id: u32, size: ArtSize) -> Result<Option<String>, String> {
    let input = serde_json::json!({
        "ids": [{"appid": app_id}],
        "context": {"language": "english", "country_code": "US"},
        "data_request": {"include_assets": true}
    }).to_string();

    let client = get_client();
    let response = client
        .get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/")
        .query(&[("input_json", &input)])
        .header(reqwest::header::USER_AGENT, "GameAccess/1.0")
        .send()
        .map_err(|error| error.to_string())?;

    if !response.status().is_success() {
        return Err("Steam portrait lookup failed".into());
    }

    let payload: serde_json::Value = response.json().map_err(|error| error.to_string())?;
    Ok(portrait_url(&payload, app_id, size))
}

/// The store's cover response omits logos. Read the public app's library logo filename from its PICS metadata
/// and keep the image request on the Steam CDN.
fn library_logo_url(response: &serde_json::Value, app_id: u32) -> Option<String> {
    let id = app_id.to_string();
    let images = response.get("data")?.get(id.as_str())?.get("common")?
        .get("library_assets_full")?.get("library_logo")?.get("image")?.as_object()?;
    let url = |value: &serde_json::Value| {
        let (hash, filename) = value.as_str()?.split_once('/')?;
        if hash.len() != 40 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
            || !filename.starts_with("logo") || !filename.ends_with(".png")
            || !filename.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'.'))
        {
            return None;
        }
        Some(format!("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{app_id}/{hash}/{filename}"))
    };
    images.get("english").into_iter().chain(images.values()).find_map(url)
}

#[tauri::command]
pub async fn steam_library_cover(app_id: u32, size: Option<String>) -> Result<Option<String>, String> {
    if size.as_deref() == Some("logo") {
        return tauri::async_runtime::spawn_blocking(move || {
            let response = fetch_json(&format!("https://api.steamcmd.net/v1/info/{app_id}"))?;
            library_logo_url(&response, app_id)
        }).await.map_err(|error| error.to_string());
    }
    let size = match size.as_deref() {
        Some("1x") => ArtSize::Small,
        Some("wide") => ArtSize::Wide,
        _ => ArtSize::Large,
    };
    tauri::async_runtime::spawn_blocking(move || fetch_portrait(app_id, size))
        .await
        .map_err(|error| error.to_string())?
}

/// App ids of a list of store items (`[{"id": 123, "type": 0}, ...]`); type 0 is an app, the others are bundles and packages.
fn store_item_ids(items: Option<&serde_json::Value>) -> Vec<u32> {
    items
        .and_then(|value| value.as_array())
        .map(|items| {
            items
                .iter()
                .filter(|item| item.get("type").and_then(|kind| kind.as_u64()).unwrap_or(0) == 0)
                .filter_map(|item| item.get("id")?.as_u64().and_then(|id| u32::try_from(id).ok()))
                .collect()
        })
        .unwrap_or_default()
}

/// What the Steam store puts in front, most prominent first, without repeats: its top sellers and specials
/// (`featuredcategories`), its featured games for Windows (`featured`) and the most played games of the week
/// (charts, so there are always enough well-known games). A missing answer just leaves its part out.
fn featured_ids(categories: Option<&serde_json::Value>, featured: Option<&serde_json::Value>, charts: Option<&serde_json::Value>) -> Vec<u32> {
    let section = |root: Option<&serde_json::Value>, name: &str| store_item_ids(root.and_then(|root| root.get(name)).and_then(|part| part.get("items")));
    let most_played: Vec<u32> = charts
        .and_then(|charts| charts.get("response")?.get("ranks")?.as_array().cloned())
        .unwrap_or_default()
        .iter()
        .filter_map(|rank| rank.get("appid")?.as_u64().and_then(|id| u32::try_from(id).ok()))
        .collect();
    let mut seen = std::collections::HashSet::new();
    section(categories, "top_sellers")
        .into_iter()
        .chain(section(categories, "specials"))
        .chain(store_item_ids(featured.and_then(|featured| featured.get("featured_win"))))
        .chain(most_played)
        .filter(|id| seen.insert(*id))
        .collect()
}

fn fetch_json(url: &str) -> Option<serde_json::Value> {
    let response = get_client().get(url).header(reqwest::header::USER_AGENT, "GameAccess/1.0").send().ok()?;
    if !response.status().is_success() {
        return None;
    }
    response.json().ok()
}

/// The games the Steam store features now (see `featured_ids`), for the catalog banner.
/// Biggest picture a game's own cover may be (a cover, not a wallpaper).
const OWN_COVER_MAX: usize = 12 * 1024 * 1024;

/// The picture's media type by its first bytes; None when it is not a picture the card can show.
pub(crate) fn picture_type(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { Some("image/png") }
    else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) { Some("image/jpeg") }
    else if bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" { Some("image/webp") }
    else if bytes.starts_with(b"GIF8") { Some("image/gif") }
    else { None }
}

/// The cover the player chose in a game's card (gameCard.ts) as a data URL: a picture on this PC or a web address.
/// Read here because the page may only load Steam's pictures (the window's content policy) and has no file access.
#[tauri::command]
pub async fn own_cover_picture(source: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let source = source.trim();
        let bytes = if source.starts_with("https://") || source.starts_with("http://") {
            let response = get_client().get(source).send().map_err(|error| error.to_string())?;
            if !response.status().is_success() { return Err(format!("HTTP {}", response.status())); }
            if response.content_length().unwrap_or(0) as usize > OWN_COVER_MAX { return Err("too big".into()); }
            response.bytes().map_err(|error| error.to_string())?.to_vec()
        } else {
            let meta = std::fs::metadata(source).map_err(|error| error.to_string())?;
            if meta.len() as usize > OWN_COVER_MAX { return Err("too big".into()); }
            std::fs::read(source).map_err(|error| error.to_string())?
        };
        if bytes.len() > OWN_COVER_MAX { return Err("too big".into()); }
        let kind = picture_type(&bytes).ok_or("not a picture")?;
        use base64::Engine as _;
        Ok(format!("data:{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes)))
    })
    .await
    .map_err(|error| error.to_string())?
}

/// The small square icon Steam keeps for each game of the linked accounts, installed or not (the art of its desktop
/// shortcut): `appcache/librarycache/<appid>/<40 hex digits>.jpg`. Games Steam has no icon for are left out.
#[tauri::command]
pub async fn steam_game_icons(app_ids: Vec<u32>) -> Result<std::collections::HashMap<u32, String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut icons = std::collections::HashMap::new();
        let Some(root) = gameaccess_desktop::download_metrics::steam_root() else { return icons; };
        let cache = root.join("appcache").join("librarycache");
        for app_id in app_ids {
            let Ok(entries) = std::fs::read_dir(cache.join(app_id.to_string())) else { continue; };
            let icon = entries.flatten().map(|entry| entry.path()).find(|path| {
                path.file_stem().and_then(|stem| stem.to_str()).is_some_and(|stem| stem.len() == 40 && stem.bytes().all(|byte| byte.is_ascii_hexdigit()))
            });
            let Some(bytes) = icon.and_then(|path| std::fs::read(path).ok()) else { continue; };
            let Some(kind) = picture_type(&bytes) else { continue; };
            use base64::Engine as _;
            icons.insert(app_id, format!("data:{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes)));
        }
        icons
    })
    .await
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn steam_featured_app_ids() -> Result<Vec<u32>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let categories = fetch_json("https://store.steampowered.com/api/featuredcategories?cc=us&l=english");
        let featured = fetch_json("https://store.steampowered.com/api/featured?cc=us&l=english");
        let charts = fetch_json("https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/");
        if categories.is_none() && featured.is_none() && charts.is_none() {
            return Err("Steam featured lookup failed".to_string());
        }
        Ok(featured_ids(categories.as_ref(), featured.as_ref(), charts.as_ref()))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn featured_ids_keep_the_store_order_without_repeats_or_bundles() {
        let categories = serde_json::json!({"top_sellers":{"items":[{"id":10,"type":0},{"id":10,"type":0},{"id":99,"type":1}]},"specials":{"items":[{"id":20,"type":0},{"id":10,"type":0}]}});
        let featured = serde_json::json!({"featured_win":[{"id":30,"type":0}]});
        let charts = serde_json::json!({"response":{"ranks":[{"rank":1,"appid":40},{"rank":2,"appid":20}]}});
        assert_eq!(featured_ids(Some(&categories), Some(&featured), Some(&charts)), vec![10, 20, 30, 40]);
    }
    #[test]
    fn featured_ids_use_whatever_answered() {
        let charts = serde_json::json!({"response":{"ranks":[{"rank":1,"appid":730}]}});
        assert_eq!(featured_ids(None, None, Some(&charts)), vec![730]);
        assert!(featured_ids(None, None, None).is_empty());
    }
    #[test]
    fn uses_hashed_library_asset_only() {
        let response = serde_json::json!({"response":{"store_items":[{"appid":42,"assets":{"asset_url_format":"steam/apps/42/${FILENAME}?t=1","library_capsule_2x":"abc/library_capsule_2x.jpg","header":"wide.jpg"}}]}});
        assert_eq!(portrait_url(&response,42,ArtSize::Large).unwrap(),"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/42/abc/library_capsule_2x.jpg?t=1");
        assert!(portrait_url(&response, 43, ArtSize::Large).is_none());
    }
    #[test]
    fn finds_the_hashed_logo_for_the_requested_game() {
        let response = serde_json::json!({"data":{"5279840":{"common":{"library_assets_full":{
            "library_logo":{"image":{"english":"7feaa36dae06a9f927c91b9ccc7c35a2b1f6efe4/logo.png"}}
        }}}}});
        assert_eq!(library_logo_url(&response, 5279840).as_deref(), Some(
            "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/5279840/7feaa36dae06a9f927c91b9ccc7c35a2b1f6efe4/logo.png"
        ));
        assert!(library_logo_url(&response, 4150720).is_none());
    }
    #[test]
    fn does_not_substitute_landscape_assets() {
        let response = serde_json::json!({"response":{"store_items":[{"appid":42,"assets":{"asset_url_format":"steam/apps/42/${FILENAME}","header":"wide.jpg"}}]}});
        assert!(portrait_url(&response, 42, ArtSize::Large).is_none());
    }
    #[test]
    fn picks_the_requested_portrait_size_with_fallback() {
        let both = serde_json::json!({"response":{"store_items":[{"appid":42,"assets":{"asset_url_format":"steam/apps/42/${FILENAME}","library_capsule":"abc/library_capsule.jpg","library_capsule_2x":"abc/library_capsule_2x.jpg"}}]}});
        assert!(portrait_url(&both, 42, ArtSize::Small).unwrap().ends_with("abc/library_capsule.jpg"));
        assert!(portrait_url(&both, 42, ArtSize::Large).unwrap().ends_with("abc/library_capsule_2x.jpg"));
        let only_large = serde_json::json!({"response":{"store_items":[{"appid":42,"assets":{"asset_url_format":"steam/apps/42/${FILENAME}","library_capsule_2x":"abc/library_capsule_2x.jpg"}}]}});
        assert!(portrait_url(&only_large, 42, ArtSize::Small).unwrap().ends_with("abc/library_capsule_2x.jpg"));
    }
    #[test]
    fn wide_asks_for_the_hashed_header_then_the_main_capsule() {
        let header = serde_json::json!({"response":{"store_items":[{"appid":42,"assets":{"asset_url_format":"steam/apps/42/${FILENAME}","header":"abc/header.jpg","main_capsule":"abc/capsule_616x353.jpg","library_capsule":"abc/library_capsule.jpg"}}]}});
        assert!(portrait_url(&header, 42, ArtSize::Wide).unwrap().ends_with("abc/header.jpg"));
        let capsule = serde_json::json!({"response":{"store_items":[{"appid":42,"assets":{"asset_url_format":"steam/apps/42/${FILENAME}","main_capsule":"abc/capsule_616x353.jpg"}}]}});
        assert!(portrait_url(&capsule, 42, ArtSize::Wide).unwrap().ends_with("abc/capsule_616x353.jpg"));
    }
}
