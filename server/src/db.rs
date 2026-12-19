//! SQLite persistence layer.
//!
//! Everything lives in one file (rows, tombstones, blobs, sessions) so a backup
//! is just "copy the database file". The connection is opened in WAL mode with a
//! busy timeout; all statements are short and executed while holding the
//! `AppState` mutex.

use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension, Transaction};

/// Tombstones older than this are pruned on startup. Clients that have been
/// offline for longer than this would need a full re-sync.
const TOMBSTONE_RETENTION_MS: i64 = 180 * 24 * 60 * 60 * 1000;

/// Current wall-clock time in milliseconds since the Unix epoch.
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Opens (creating if needed) the database and applies the schema.
pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.busy_timeout(std::time::Duration::from_secs(5))?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id          TEXT PRIMARY KEY,
            email       TEXT NOT NULL UNIQUE,
            auth_key    TEXT NOT NULL,
            created_at  INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token_hash  TEXT PRIMARY KEY,
            user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at  INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

        CREATE TABLE IF NOT EXISTS rows (
            user_id     TEXT NOT NULL,
            kind        TEXT NOT NULL,
            id          TEXT NOT NULL,
            body        TEXT NOT NULL,
            updated_at  INTEGER NOT NULL,
            PRIMARY KEY (user_id, kind, id)
        );
        CREATE INDEX IF NOT EXISTS rows_since ON rows(user_id, updated_at);

        CREATE TABLE IF NOT EXISTS deleted (
            user_id     TEXT NOT NULL,
            kind        TEXT NOT NULL,
            id          TEXT NOT NULL,
            updated_at  INTEGER NOT NULL,
            PRIMARY KEY (user_id, kind, id)
        );
        CREATE INDEX IF NOT EXISTS deleted_since ON deleted(user_id, updated_at);

        CREATE TABLE IF NOT EXISTS blobs (
            user_id     TEXT NOT NULL,
            id          TEXT NOT NULL,
            data        BLOB NOT NULL,
            size        INTEGER NOT NULL,
            updated_at  INTEGER NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        "#,
    )?;
    let cutoff = now_ms() - TOMBSTONE_RETENTION_MS;
    conn.execute("DELETE FROM deleted WHERE updated_at < ?1", params![cutoff])?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Users & sessions
// ---------------------------------------------------------------------------

pub fn find_user_auth_key(conn: &Connection, email: &str) -> rusqlite::Result<Option<(String, String)>> {
    conn.query_row(
        "SELECT id, auth_key FROM users WHERE email = ?1",
        params![email],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .optional()
}

/// Creates the account, or replaces the auth key of an existing account with
/// the same email (account recovery by re-registering).
pub fn upsert_user(conn: &Connection, email: &str, auth_key: &str) -> rusqlite::Result<String> {
    let now = now_ms();
    if let Some((id, _)) = find_user_auth_key(conn, email)? {
        conn.execute(
            "UPDATE users SET auth_key = ?1 WHERE id = ?2",
            params![auth_key, id],
        )?;
        // Invalidate every existing session: the credentials changed.
        conn.execute("DELETE FROM sessions WHERE user_id = ?1", params![id])?;
        return Ok(id);
    }
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO users (id, email, auth_key, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![id, email, auth_key, now],
    )?;
    Ok(id)
}

pub fn create_session(conn: &Connection, user_id: &str, token_hash: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?1, ?2, ?3)",
        params![token_hash, user_id, now_ms()],
    )?;
    Ok(())
}

/// Returns the user id owning `token_hash`, deleting the session if it is older
/// than `ttl_ms`.
pub fn session_user(conn: &Connection, token_hash: &str, ttl_ms: i64) -> rusqlite::Result<Option<String>> {
    let found: Option<(String, i64)> = conn
        .query_row(
            "SELECT user_id, created_at FROM sessions WHERE token_hash = ?1",
            params![token_hash],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    match found {
        Some((user_id, created_at)) if now_ms() - created_at <= ttl_ms => Ok(Some(user_id)),
        Some(_) => {
            conn.execute("DELETE FROM sessions WHERE token_hash = ?1", params![token_hash])?;
            Ok(None)
        }
        None => Ok(None),
    }
}

pub fn delete_session(conn: &Connection, token_hash: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM sessions WHERE token_hash = ?1", params![token_hash])?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Rows & tombstones
// ---------------------------------------------------------------------------

/// Inserts or updates a row with last-write-wins semantics.
///
/// Returns `false` when the server already holds a strictly newer version, in
/// which case nothing is written (the caller reports a conflict).
pub fn upsert_row(
    tx: &Transaction<'_>,
    user_id: &str,
    kind: &str,
    id: &str,
    body: &str,
    updated_at: i64,
) -> rusqlite::Result<bool> {
    // A deletion wins over any row that is not strictly newer. Without this
    // check an offline device would resurrect a deleted row on its next push.
    let deleted_at: Option<i64> = tx
        .query_row(
            "SELECT updated_at FROM deleted WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
            params![user_id, kind, id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(tombstone_at) = deleted_at {
        if updated_at <= tombstone_at {
            return Ok(false);
        }
    }
    let existing: Option<i64> = tx
        .query_row(
            "SELECT updated_at FROM rows WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
            params![user_id, kind, id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(server_updated_at) = existing {
        if server_updated_at > updated_at {
            return Ok(false);
        }
    }
    tx.execute(
        r#"
        INSERT INTO rows (user_id, kind, id, body, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
        ON CONFLICT(user_id, kind, id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at
        "#,
        params![user_id, kind, id, body, updated_at],
    )?;
    // A live row supersedes any tombstone for the same id.
    tx.execute(
        "DELETE FROM deleted WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
        params![user_id, kind, id],
    )?;
    Ok(true)
}

/// Records a tombstone and removes the row. A deletion older than the
/// tombstone already on file is ignored, and a live row newer than the
/// deletion wins so an offline device cannot delete a later edit.
pub fn record_deletion(
    tx: &Transaction<'_>,
    user_id: &str,
    kind: &str,
    id: &str,
    updated_at: i64,
) -> rusqlite::Result<()> {
    let existing: Option<i64> = tx
        .query_row(
            "SELECT updated_at FROM deleted WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
            params![user_id, kind, id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(server_updated_at) = existing {
        if server_updated_at > updated_at {
            return Ok(());
        }
    }
    let live: Option<i64> = tx
        .query_row(
            "SELECT updated_at FROM rows WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
            params![user_id, kind, id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(row_updated_at) = live {
        if row_updated_at > updated_at {
            return Ok(());
        }
    }
    tx.execute(
        r#"
        INSERT INTO deleted (user_id, kind, id, updated_at) VALUES (?1, ?2, ?3, ?4)
        ON CONFLICT(user_id, kind, id) DO UPDATE SET updated_at = excluded.updated_at
        "#,
        params![user_id, kind, id, updated_at],
    )?;
    tx.execute(
        "DELETE FROM rows WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
        params![user_id, kind, id],
    )?;
    Ok(())
}

/// Live rows changed strictly after `since`, optionally limited to `kinds`.
pub fn rows_since(
    conn: &Connection,
    user_id: &str,
    since: i64,
    kinds: Option<&[String]>,
) -> rusqlite::Result<Vec<(String, String, String, i64)>> {
    let mut stmt = conn.prepare(
        "SELECT kind, id, body, updated_at FROM rows WHERE user_id = ?1 AND updated_at > ?2",
    )?;
    let rows = stmt.query_map(params![user_id, since], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, i64>(3)?))
    })?;
    let mut out = Vec::new();
    for row in rows {
        let row = row?;
        if kinds.map_or(true, |k| k.iter().any(|x| x == &row.0)) {
            out.push(row);
        }
    }
    Ok(out)
}

/// Tombstones newer than `since`, optionally limited to `kinds`.
pub fn deletions_since(
    conn: &Connection,
    user_id: &str,
    since: i64,
    kinds: Option<&[String]>,
) -> rusqlite::Result<Vec<(String, String, i64)>> {
    let mut stmt = conn.prepare(
        "SELECT kind, id, updated_at FROM deleted WHERE user_id = ?1 AND updated_at > ?2",
    )?;
    let rows = stmt.query_map(params![user_id, since], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?))
    })?;
    let mut out = Vec::new();
    for row in rows {
        let row = row?;
        if kinds.map_or(true, |k| k.iter().any(|x| x == &row.0)) {
            out.push(row);
        }
    }
    Ok(out)
}

// ---------------------------------------------------------------------------
// Blobs
// ---------------------------------------------------------------------------

pub fn put_blob(conn: &Connection, user_id: &str, id: &str, data: &[u8]) -> rusqlite::Result<()> {
    conn.execute(
        r#"
        INSERT INTO blobs (user_id, id, data, size, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
        ON CONFLICT(user_id, id) DO UPDATE SET data = excluded.data, size = excluded.size, updated_at = excluded.updated_at
        "#,
        params![user_id, id, data, data.len() as i64, now_ms()],
    )?;
    Ok(())
}

pub fn get_blob(conn: &Connection, user_id: &str, id: &str) -> rusqlite::Result<Option<Vec<u8>>> {
    conn.query_row(
        "SELECT data FROM blobs WHERE user_id = ?1 AND id = ?2",
        params![user_id, id],
        |r| r.get(0),
    )
    .optional()
}
