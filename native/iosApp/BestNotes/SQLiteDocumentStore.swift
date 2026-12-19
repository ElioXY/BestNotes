import Foundation
import SQLite3

private let sqliteTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

/// Small SQLite document store (key → text). Writes run in a transaction, so a crash or a full
/// disk keeps the previous good copy of the library.
final class SQLiteDocumentStore {
    private var db: OpaquePointer?
    private let queue = DispatchQueue(label: "app.bestnotes.sqlite")

    init(url: URL) {
        if sqlite3_open_v2(
            url.path,
            &db,
            SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX,
            nil
        ) == SQLITE_OK {
            _ = queue.sync {
                sqlite3_exec(
                    db,
                    "CREATE TABLE IF NOT EXISTS documents (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL)",
                    nil,
                    nil,
                    nil
                )
            }
        }
    }

    deinit {
        if let db {
            sqlite3_close(db)
        }
    }

    func read(_ key: String) -> String? {
        queue.sync {
            var stmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "SELECT value FROM documents WHERE key = ?", -1, &stmt, nil) == SQLITE_OK else {
                return nil
            }
            defer { sqlite3_finalize(stmt) }
            sqlite3_bind_text(stmt, 1, key, -1, sqliteTransient)
            guard sqlite3_step(stmt) == SQLITE_ROW, let text = sqlite3_column_text(stmt, 0) else {
                return nil
            }
            return String(cString: text)
        }
    }

    /// Returns false when the write fails; the previous row stays untouched.
    @discardableResult
    func write(_ key: String, _ value: String) -> Bool {
        queue.sync {
            guard sqlite3_exec(db, "BEGIN IMMEDIATE", nil, nil, nil) == SQLITE_OK else {
                return false
            }
            var stmt: OpaquePointer?
            guard sqlite3_prepare_v2(
                db,
                "INSERT INTO documents (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                -1,
                &stmt,
                nil
            ) == SQLITE_OK, let prepared = stmt else {
                sqlite3_exec(db, "ROLLBACK", nil, nil, nil)
                return false
            }
            sqlite3_bind_text(prepared, 1, key, -1, sqliteTransient)
            sqlite3_bind_text(prepared, 2, value, -1, sqliteTransient)
            sqlite3_bind_int64(prepared, 3, Int64(Date().timeIntervalSince1970 * 1000))
            let ok = sqlite3_step(prepared) == SQLITE_DONE
            sqlite3_finalize(prepared)
            sqlite3_exec(db, ok ? "COMMIT" : "ROLLBACK", nil, nil, nil)
            return ok
        }
    }
}
