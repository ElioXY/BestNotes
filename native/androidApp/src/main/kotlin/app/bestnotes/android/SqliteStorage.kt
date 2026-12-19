package app.bestnotes.android

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import app.bestnotes.shared.data.SharedStorage
import java.io.File

/**
 * Local SQLite database: one row per document (library, settings, tasks). Each write runs in
 * a transaction, so a crash or a full disk keeps the previous good copy.
 */
class BestNotesDatabase(context: Context) {
    private val helper = object : SQLiteOpenHelper(context.applicationContext, DB_NAME, null, 1) {
        override fun onCreate(db: SQLiteDatabase) {
            db.execSQL(
                "CREATE TABLE IF NOT EXISTS documents (" +
                    "key TEXT PRIMARY KEY NOT NULL, " +
                    "value TEXT NOT NULL, " +
                    "updated_at INTEGER NOT NULL)",
            )
        }

        override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
    }

    fun read(key: String): String? = runCatching {
        helper.readableDatabase.rawQuery("SELECT value FROM documents WHERE key = ?", arrayOf(key)).use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }.getOrNull()

    fun write(key: String, value: String): Boolean = runCatching {
        val db = helper.writableDatabase
        db.beginTransaction()
        try {
            val values = ContentValues().apply {
                put("key", key)
                put("value", value)
                put("updated_at", System.currentTimeMillis())
            }
            db.insertWithOnConflict("documents", null, values, SQLiteDatabase.CONFLICT_REPLACE)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        true
    }.getOrDefault(false)

    companion object {
        const val DB_NAME = "bestnotes.db"
    }
}

/**
 * [SharedStorage] over SQLite. The first time it runs it moves the old JSON file content into
 * the database and deletes the JSON file. A failed write keeps the previous row and reports it.
 */
class SqliteStorage(
    private val database: BestNotesDatabase,
    private val key: String,
    private val legacyFile: File? = null,
    private val onError: (String) -> Unit = {},
) : SharedStorage {
    override fun load(): String? {
        val stored = database.read(key)
        if (stored != null) return stored
        val legacy = legacyFile?.takeIf { it.exists() } ?: return null
        val text = runCatching { legacy.readText() }.getOrNull() ?: return null
        return if (database.write(key, text)) {
            runCatching { legacy.delete() }
            text
        } else {
            text
        }
    }

    override fun save(text: String): Boolean {
        val ok = database.write(key, text)
        if (!ok) onError("No se pudo guardar en la base de datos local")
        return ok
    }
}
