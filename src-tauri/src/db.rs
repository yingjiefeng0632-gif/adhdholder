use rusqlite::{Connection, Result};
use std::path::PathBuf;

fn get_db_path() -> PathBuf {
    let app_data = dirs::data_local_dir()
        .unwrap_or_else(|| PathBuf::from("."));
    app_data.join("adhdholder").join("adhdholder.db")
}

pub fn init_db() -> Result<Connection> {
    if let Some(parent) = get_db_path().parent() {
        std::fs::create_dir_all(parent).ok();
    }
    let conn = Connection::open(get_db_path())?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS episodes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ts INTEGER NOT NULL,
            type TEXT NOT NULL,
            payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS preferences (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );"
    )?;
    Ok(conn)
}

pub fn record_episode(conn: &Connection, ep_type: &str, payload: &str) -> Result<i64> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    conn.execute(
        "INSERT INTO episodes (ts, type, payload) VALUES (?1, ?2, ?3)",
        rusqlite::params![now, ep_type, payload],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn get_episodes(conn: &Connection, limit: i64) -> Result<Vec<(i64, String, String)>> {
    let mut stmt = conn.prepare(
        "SELECT id, ts, type, payload FROM episodes ORDER BY ts DESC LIMIT ?1"
    )?;
    let rows = stmt.query_map(rusqlite::params![limit], |row| {
        Ok((row.get(1)?, row.get(2)?, row.get(3)?))
    })?;
    rows.collect()
}

pub fn set_preference(conn: &Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO preferences (key, value) VALUES (?1, ?2)",
        rusqlite::params![key, value],
    )?;
    Ok(())
}

pub fn get_preference(conn: &Connection, key: &str) -> Result<Option<String>> {
    let mut stmt = conn.prepare("SELECT value FROM preferences WHERE key = ?1")?;
    let result = stmt.query_row(rusqlite::params![key], |row| row.get(0));
    match result {
        Ok(v) => Ok(Some(v)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e),
    }
}
