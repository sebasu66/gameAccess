//! Lists delivered by a script plugin (script_plugins.rs): each one is replaced or patched in a single transaction,
//! with its download links, and matched against the catalog games like the HTTP plugins' index.

use super::*;
use rusqlite::OptionalExtension;

#[derive(Debug, Clone, Default)]
pub struct ListLink { pub url: String, pub size: String }

#[derive(Debug, Clone, Default)]
pub struct ListEntry { pub key: String, pub title: String, pub source: String, pub multiplayer: bool, pub uploaded_at: String, pub links: Vec<ListLink> }

#[derive(serde::Serialize, Debug)]
pub struct StoredSource { pub plugin_id: String, pub title: String, pub source_name: String, pub url: String, pub size: String, pub score: f64 }

fn ensure(conn: &Connection) -> Result<(), String> {
    ensure_source_tables(conn)?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS download_links (
            source_key TEXT NOT NULL REFERENCES download_sources(source_key) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            url TEXT NOT NULL,
            size TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (source_key, position)
        );
        CREATE TABLE IF NOT EXISTS script_lists (
            plugin_id TEXT NOT NULL,
            list TEXT NOT NULL,
            revision TEXT NOT NULL,
            PRIMARY KEY (plugin_id, list)
        );
        CREATE TABLE IF NOT EXISTS script_profiles (plugin_id TEXT PRIMARY KEY, data TEXT NOT NULL);",
    ).map_err(|e| e.to_string())?;
    for column in ["list", "uploaded_at"] {
        let present: bool = conn.query_row("SELECT EXISTS(SELECT 1 FROM pragma_table_info('download_sources') WHERE name = ?1)", params![column], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        if !present {
            conn.execute_batch(&format!("ALTER TABLE download_sources ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")).map_err(|e| e.to_string())?;
        }
    }
    conn.execute_batch("CREATE INDEX IF NOT EXISTS ix_download_sources_list ON download_sources(plugin_id, list);").map_err(|e| e.to_string())
}

fn delete_where(tx: &Transaction<'_>, filter: &str, values: &[&str]) -> Result<(), String> {
    for table in ["game_sources", "download_links"] {
        tx.execute(&format!("DELETE FROM {table} WHERE source_key IN (SELECT source_key FROM download_sources WHERE {filter})"), rusqlite::params_from_iter(values))
            .map_err(|e| e.to_string())?;
    }
    tx.execute(&format!("DELETE FROM download_sources WHERE {filter}"), rusqlite::params_from_iter(values)).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn revisions(conn: &mut Connection, plugin_id: &str) -> Result<HashMap<String, String>, String> {
    ensure(conn)?;
    let mut stmt = conn.prepare("SELECT list, revision FROM script_lists WHERE plugin_id = ?1").map_err(|e| e.to_string())?;
    let rows = stmt.query_map(params![plugin_id], |r| Ok((r.get(0)?, r.get(1)?))).map_err(|e| e.to_string())?
        .collect::<Result<_, _>>().map_err(|e| e.to_string());
    rows
}

/// One list, all or nothing. `full` replaces it; otherwise `added` adds or overwrites and `removed` deletes by key.
/// Returns the games that had no download before and have one now.
pub fn apply_list(conn: &mut Connection, plugin_id: &str, list: &str, revision: &str, full: bool, added: &[ListEntry], removed: &[String]) -> Result<Vec<i64>, String> {
    ensure(conn)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let before: std::collections::HashSet<i64> = {
        let mut stmt = tx.prepare("SELECT DISTINCT app_id FROM game_sources").map_err(|e| e.to_string())?;
        let ids = stmt.query_map([], |r| r.get::<_, i64>(0)).map_err(|e| e.to_string())?.collect::<Result<_, _>>().map_err(|e| e.to_string())?;
        ids
    };
    if full {
        delete_where(&tx, "plugin_id = ?1 AND list = ?2", &[plugin_id, list])?;
    } else {
        for key in removed { delete_where(&tx, "plugin_id = ?1 AND list = ?2 AND source_key = ?3", &[plugin_id, list, key])?; }
    }
    let mut linked = std::collections::BTreeSet::new();
    if !added.is_empty() {
        let games = GameTitleIndex::from_db(&tx)?;
        let mut source = tx.prepare(
            "INSERT INTO download_sources(source_key, plugin_id, source_name, title_raw, multiplayer, revision, list, uploaded_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(source_key) DO UPDATE SET plugin_id = excluded.plugin_id, source_name = excluded.source_name, title_raw = excluded.title_raw,
                multiplayer = excluded.multiplayer, revision = excluded.revision, list = excluded.list, uploaded_at = excluded.uploaded_at").map_err(|e| e.to_string())?;
        let mut no_games = tx.prepare("DELETE FROM game_sources WHERE source_key = ?1").map_err(|e| e.to_string())?;
        let mut no_links = tx.prepare("DELETE FROM download_links WHERE source_key = ?1").map_err(|e| e.to_string())?;
        let mut link = tx.prepare("INSERT INTO download_links(source_key, position, url, size) VALUES (?1, ?2, ?3, ?4)").map_err(|e| e.to_string())?;
        let mut game = tx.prepare("INSERT INTO game_sources(app_id, source_key, score) VALUES (?1, ?2, ?3)
             ON CONFLICT(app_id, source_key) DO UPDATE SET score = MAX(game_sources.score, excluded.score)").map_err(|e| e.to_string())?;
        let mut candidates = Vec::with_capacity(16);
        for entry in added {
            no_games.execute(params![entry.key]).map_err(|e| e.to_string())?;
            no_links.execute(params![entry.key]).map_err(|e| e.to_string())?;
            source.execute(params![entry.key, plugin_id, entry.source, entry.title, entry.multiplayer as i64, revision, list, entry.uploaded_at]).map_err(|e| e.to_string())?;
            for (position, item) in entry.links.iter().enumerate() {
                link.execute(params![entry.key, position as i64, item.url, item.size]).map_err(|e| e.to_string())?;
            }
            for (app_id, score) in games.match_source(&entry.title, &mut candidates) {
                game.execute(params![app_id, entry.key, score]).map_err(|e| e.to_string())?;
                linked.insert(app_id);
            }
        }
    }
    tx.execute("INSERT INTO script_lists(plugin_id, list, revision) VALUES (?1, ?2, ?3)
         ON CONFLICT(plugin_id, list) DO UPDATE SET revision = excluded.revision", params![plugin_id, list, revision]).map_err(|e| e.to_string())?;
    let new_downloads = if before.is_empty() { Vec::new() } else { linked.into_iter().filter(|id| !before.contains(id)).collect() };
    tx.commit().map_err(|e| e.to_string())?;
    Ok(new_downloads)
}

pub fn remove_list(conn: &mut Connection, plugin_id: &str, list: &str) -> Result<(), String> {
    ensure(conn)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    delete_where(&tx, "plugin_id = ?1 AND list = ?2", &[plugin_id, list])?;
    tx.execute("DELETE FROM script_lists WHERE plugin_id = ?1 AND list = ?2", params![plugin_id, list]).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

/// The execution profiles a plugin sent with its last update, so playing does not need the plugin to run.
pub fn save_profiles(conn: &mut Connection, plugin_id: &str, data: &str) -> Result<(), String> {
    ensure(conn)?;
    conn.execute("INSERT INTO script_profiles(plugin_id, data) VALUES (?1, ?2) ON CONFLICT(plugin_id) DO UPDATE SET data = excluded.data", params![plugin_id, data])
        .map(|_| ()).map_err(|e| e.to_string())
}

pub fn profiles(conn: &mut Connection, plugin_id: &str) -> Result<Option<String>, String> {
    ensure(conn)?;
    conn.query_row("SELECT data FROM script_profiles WHERE plugin_id = ?1", params![plugin_id], |r| r.get(0)).optional().map_err(|e| e.to_string())
}

/// Removes what script plugins that are gone or turned off had delivered. True when something was removed.
pub fn keep_only(conn: &mut Connection, plugin_ids: &[String]) -> Result<bool, String> {
    ensure(conn)?;
    let stored: Vec<(String, String)> = {
        let mut stmt = conn.prepare("SELECT plugin_id, list FROM script_lists").map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).map_err(|e| e.to_string())?.collect::<Result<_, _>>().map_err(|e| e.to_string())?;
        rows
    };
    let mut removed = false;
    for (plugin, list) in stored.iter().filter(|(plugin, _)| !plugin_ids.contains(plugin)) {
        remove_list(conn, plugin, list)?;
        removed = true;
    }
    Ok(removed)
}

pub fn has_lists(conn: &mut Connection) -> Result<bool, String> {
    ensure(conn)?;
    conn.query_row("SELECT 1 FROM script_lists LIMIT 1", [], |_| Ok(())).optional().map(|row| row.is_some()).map_err(|e| e.to_string())
}

pub fn sources_for(conn: &mut Connection, app_id: i64, plugin_ids: &[String]) -> Result<Vec<StoredSource>, String> {
    ensure(conn)?;
    let mut stmt = conn.prepare(
        "SELECT ds.plugin_id, ds.title_raw, ds.source_name, l.url, l.size, gs.score FROM game_sources gs
         JOIN download_sources ds ON ds.source_key = gs.source_key JOIN download_links l ON l.source_key = gs.source_key
         WHERE gs.app_id = ?1 ORDER BY gs.score DESC, ds.source_key, l.position LIMIT 500").map_err(|e| e.to_string())?;
    let rows = stmt.query_map(params![app_id], |r| Ok(StoredSource { plugin_id: r.get(0)?, title: r.get(1)?, source_name: r.get(2)?, url: r.get(3)?, size: r.get(4)?, score: r.get(5)? }))
        .map_err(|e| e.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(rows.into_iter().filter(|row| plugin_ids.contains(&row.plugin_id)).collect())
}
