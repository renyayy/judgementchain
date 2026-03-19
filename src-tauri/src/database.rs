use rusqlite::{Connection, Result as SqlResult, params};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

pub struct Database {
    conn: Mutex<Connection>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ActivityLog {
    pub id: i64,
    pub file_path: String,
    pub action: String,
    pub timestamp: i64,
    pub duration_sec: Option<u32>,
}

impl Database {
    pub fn new() -> Result<Self, String> {
        let db_path = Self::db_file_path()?;

        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create data directory: {}", e))?;
        }

        let conn = Connection::open(&db_path)
            .map_err(|e| format!("Failed to open database: {}", e))?;

        Self::init_schema(&conn).map_err(|e| format!("Failed to initialize schema: {}", e))?;

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    fn db_file_path() -> Result<std::path::PathBuf, String> {
        dirs::data_local_dir()
            .map(|d| d.join("nomos").join("nomos.db"))
            .ok_or_else(|| "Could not determine data directory".to_string())
    }

    fn init_schema(conn: &Connection) -> SqlResult<()> {
        conn.execute_batch("
            CREATE TABLE IF NOT EXISTS activity_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_path TEXT NOT NULL,
                action TEXT NOT NULL,
                timestamp INTEGER NOT NULL,
                duration_sec INTEGER
            );

            CREATE TABLE IF NOT EXISTS note_embeddings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_path TEXT NOT NULL UNIQUE,
                embedding BLOB NOT NULL,
                content_hash TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS weekly_summaries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                week_start INTEGER NOT NULL,
                week_end INTEGER NOT NULL,
                summary TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS wikilinks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                target TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS contradiction_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_a TEXT NOT NULL,
                file_b TEXT NOT NULL,
                description TEXT NOT NULL,
                checked_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS file_keywords (
                file_path TEXT NOT NULL UNIQUE,
                keywords TEXT NOT NULL,
                content_hash TEXT NOT NULL,
                extracted_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS grouping_cache (
                vault_path TEXT NOT NULL UNIQUE,
                tree_json TEXT NOT NULL,
                built_at INTEGER NOT NULL,
                file_count INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_wikilinks_source ON wikilinks(source);
            CREATE INDEX IF NOT EXISTS idx_wikilinks_target ON wikilinks(target);
            CREATE INDEX IF NOT EXISTS idx_activity_log_file ON activity_log(file_path);
            CREATE INDEX IF NOT EXISTS idx_note_embeddings_path ON note_embeddings(file_path);
            CREATE INDEX IF NOT EXISTS idx_file_keywords_path ON file_keywords(file_path);
            CREATE INDEX IF NOT EXISTS idx_grouping_cache_vault ON grouping_cache(vault_path);
        ")?;
        Ok(())
    }

    pub fn log_activity(&self, file_path: &str, action: &str, duration_sec: Option<u32>) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let timestamp = chrono::Utc::now().timestamp();
        conn.execute(
            "INSERT INTO activity_log (file_path, action, timestamp, duration_sec) VALUES (?1, ?2, ?3, ?4)",
            params![file_path, action, timestamp, duration_sec],
        ).map_err(|e| format!("Failed to log activity: {}", e))?;
        Ok(())
    }

    pub fn get_activity_stats(&self, limit: usize) -> Result<Vec<ActivityLog>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let mut stmt = conn.prepare(
            "SELECT id, file_path, action, timestamp, duration_sec FROM activity_log ORDER BY timestamp DESC LIMIT ?1"
        ).map_err(|e| format!("Failed to prepare statement: {}", e))?;

        let logs = stmt.query_map(params![limit as i64], |row| {
            Ok(ActivityLog {
                id: row.get(0)?,
                file_path: row.get(1)?,
                action: row.get(2)?,
                timestamp: row.get(3)?,
                duration_sec: row.get(4)?,
            })
        }).map_err(|e| format!("Failed to query activity log: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

        Ok(logs)
    }

    pub fn store_wikilinks(&self, source: &str, targets: &[String]) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let timestamp = chrono::Utc::now().timestamp();

        conn.execute("DELETE FROM wikilinks WHERE source = ?1", params![source])
            .map_err(|e| format!("Failed to delete old wikilinks: {}", e))?;

        for target in targets {
            conn.execute(
                "INSERT INTO wikilinks (source, target, updated_at) VALUES (?1, ?2, ?3)",
                params![source, target, timestamp],
            ).map_err(|e| format!("Failed to insert wikilink: {}", e))?;
        }

        Ok(())
    }

    pub fn get_backlinks(&self, target: &str) -> Result<Vec<String>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let mut stmt = conn.prepare(
            "SELECT source FROM wikilinks WHERE target = ?1"
        ).map_err(|e| format!("Failed to prepare statement: {}", e))?;

        let links = stmt.query_map(params![target], |row| {
            row.get::<_, String>(0)
        }).map_err(|e| format!("Failed to query backlinks: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

        Ok(links)
    }

    pub fn store_embedding(&self, file_path: &str, embedding: &[f32], content_hash: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let timestamp = chrono::Utc::now().timestamp();

        // Convert f32 slice to bytes
        let bytes: Vec<u8> = embedding.iter()
            .flat_map(|f| f.to_le_bytes())
            .collect();

        conn.execute(
            "INSERT OR REPLACE INTO note_embeddings (file_path, embedding, content_hash, updated_at) VALUES (?1, ?2, ?3, ?4)",
            params![file_path, bytes, content_hash, timestamp],
        ).map_err(|e| format!("Failed to store embedding: {}", e))?;

        Ok(())
    }

    pub fn get_embedding(&self, file_path: &str) -> Result<Option<Vec<f32>>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let result = conn.query_row(
            "SELECT embedding FROM note_embeddings WHERE file_path = ?1",
            params![file_path],
            |row| row.get::<_, Vec<u8>>(0),
        );

        match result {
            Ok(bytes) => {
                let floats = bytes_to_f32_vec(&bytes);
                Ok(Some(floats))
            }
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Failed to get embedding: {}", e)),
        }
    }

    pub fn find_similar(&self, embedding: &[f32], top_k: usize, exclude_path: &str) -> Result<Vec<(String, f32)>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let mut stmt = conn.prepare(
            "SELECT file_path, embedding FROM note_embeddings WHERE file_path != ?1"
        ).map_err(|e| format!("Failed to prepare statement: {}", e))?;

        let mut similarities: Vec<(String, f32)> = stmt.query_map(params![exclude_path], |row| {
            let path: String = row.get(0)?;
            let bytes: Vec<u8> = row.get(1)?;
            Ok((path, bytes))
        }).map_err(|e| format!("Failed to query embeddings: {}", e))?
        .filter_map(|r| r.ok())
        .map(|(path, bytes)| {
            let stored_embedding = bytes_to_f32_vec(&bytes);
            let sim = cosine_similarity(embedding, &stored_embedding);
            (path, sim)
        })
        .collect();

        similarities.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        similarities.truncate(top_k);

        Ok(similarities)
    }

    /// 矛盾検出結果をキャッシュに保存（同ペアの既存エントリは上書き）
    pub fn store_contradiction(&self, file_a: &str, file_b: &str, description: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let now = chrono::Utc::now().timestamp();
        conn.execute(
            "INSERT OR REPLACE INTO contradiction_cache (file_a, file_b, description, checked_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![file_a, file_b, description, now],
        ).map_err(|e| format!("Failed to store contradiction: {}", e))?;
        Ok(())
    }

    /// ノートに関連する矛盾を取得（TTL 1時間）
    /// 返り値: Vec<(相手ノートパス, 説明)>
    pub fn get_contradictions(&self, file_path: &str) -> Result<Vec<(String, String)>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let ttl_cutoff = chrono::Utc::now().timestamp() - 3600;

        let mut stmt = conn.prepare(
            "SELECT file_b, description FROM contradiction_cache
             WHERE file_a = ?1 AND checked_at > ?2"
        ).map_err(|e| format!("Failed to prepare statement: {}", e))?;

        let rows = stmt.query_map(params![file_path, ttl_cutoff], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        }).map_err(|e| format!("Failed to query contradictions: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

        Ok(rows)
    }

    /// ノートの矛盾キャッシュを無効化（ノート編集時に呼ぶ）
    pub fn clear_contradictions(&self, file_path: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        conn.execute(
            "DELETE FROM contradiction_cache WHERE file_a = ?1 OR file_b = ?1",
            params![file_path],
        ).map_err(|e| format!("Failed to clear contradictions: {}", e))?;
        Ok(())
    }

    // ─── 週次サマリ ──────────────────────────────────────────────────────────

    /// 週次サマリを保存・更新（week_start = その週の月曜 00:00 UTC Unix タイムスタンプ）
    pub fn store_weekly_summary(&self, week_start: i64, summary: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let now = chrono::Utc::now().timestamp();
        let week_end = week_start + 604_800; // +7日
        conn.execute(
            "INSERT OR REPLACE INTO weekly_summaries (week_start, week_end, summary, created_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![week_start, week_end, summary, now],
        ).map_err(|e| format!("Failed to store weekly summary: {}", e))?;
        Ok(())
    }

    /// 指定した週のサマリを取得
    pub fn get_weekly_summary(&self, week_start: i64) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let result = conn.query_row(
            "SELECT summary FROM weekly_summaries WHERE week_start = ?1",
            params![week_start],
            |row| row.get::<_, String>(0),
        );
        match result {
            Ok(s) => Ok(Some(s)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Failed to get weekly summary: {}", e)),
        }
    }

    // ─── キーワード ───────────────────────────────────────────────────────────

    /// ファイルのキーワードを保存（ハッシュ付き）
    pub fn store_file_keywords(&self, file_path: &str, keywords: &[String], content_hash: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let now = chrono::Utc::now().timestamp();
        let keywords_json = serde_json::to_string(keywords)
            .map_err(|e| format!("JSON serialize error: {}", e))?;
        conn.execute(
            "INSERT OR REPLACE INTO file_keywords (file_path, keywords, content_hash, extracted_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![file_path, keywords_json, content_hash, now],
        ).map_err(|e| format!("Failed to store file keywords: {}", e))?;
        Ok(())
    }

    /// ファイルのキャッシュ済みキーワードを返す。
    /// expected_hash が指定されてハッシュ不一致の場合は None（キャッシュミス）。
    pub fn get_cached_keywords(&self, file_path: &str, expected_hash: Option<&str>) -> Result<Option<Vec<String>>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let result = conn.query_row(
            "SELECT keywords, content_hash FROM file_keywords WHERE file_path = ?1",
            params![file_path],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
        );
        match result {
            Ok((keywords_json, stored_hash)) => {
                if let Some(expected) = expected_hash {
                    if stored_hash != expected {
                        return Ok(None); // ハッシュ不一致: キャッシュミス
                    }
                }
                let keywords: Vec<String> = serde_json::from_str(&keywords_json)
                    .map_err(|e| format!("JSON parse error: {}", e))?;
                Ok(Some(keywords))
            }
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Failed to get file keywords: {}", e)),
        }
    }

    /// Vault内の全ファイルキーワードを取得する。
    pub fn get_all_file_keywords(&self, vault_path: &str) -> Result<Vec<crate::keywords::FileKeywords>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let mut stmt = conn.prepare(
            "SELECT file_path, keywords, content_hash, extracted_at FROM file_keywords
             WHERE file_path LIKE ?1 || '%'"
        ).map_err(|e| format!("Failed to prepare statement: {}", e))?;

        let rows = stmt.query_map(params![vault_path], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
            ))
        }).map_err(|e| format!("Failed to query file keywords: {}", e))?
        .filter_map(|r| r.ok())
        .filter_map(|(file_path, keywords_json, content_hash, extracted_at)| {
            serde_json::from_str::<Vec<String>>(&keywords_json).ok().map(|keywords| {
                crate::keywords::FileKeywords { file_path, keywords, content_hash, extracted_at }
            })
        })
        .collect();
        Ok(rows)
    }

    // ─── グルーピングキャッシュ ─────────────────────────────────────────────

    /// グルーピングツリーをキャッシュに保存する。
    pub fn store_grouping_cache(&self, vault_path: &str, tree: &crate::keywords::GroupingTree) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let now = chrono::Utc::now().timestamp();
        let tree_json = serde_json::to_string(tree)
            .map_err(|e| format!("JSON serialize error: {}", e))?;
        conn.execute(
            "INSERT OR REPLACE INTO grouping_cache (vault_path, tree_json, built_at, file_count)
             VALUES (?1, ?2, ?3, ?4)",
            params![vault_path, tree_json, now, tree.total_files as i64],
        ).map_err(|e| format!("Failed to store grouping cache: {}", e))?;
        Ok(())
    }

    /// キャッシュ済みグルーピングツリーを返す。
    /// expected_file_count が違う場合は None（キャッシュミス）。
    pub fn get_grouping_cache(&self, vault_path: &str, expected_file_count: usize) -> Result<Option<crate::keywords::GroupingTree>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let result = conn.query_row(
            "SELECT tree_json, file_count FROM grouping_cache WHERE vault_path = ?1",
            params![vault_path],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
        );
        match result {
            Ok((tree_json, file_count)) => {
                if file_count as usize != expected_file_count {
                    return Ok(None); // ファイル数が変化: キャッシュミス
                }
                let tree: crate::keywords::GroupingTree = serde_json::from_str(&tree_json)
                    .map_err(|e| format!("JSON parse error: {}", e))?;
                Ok(Some(tree))
            }
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Failed to get grouping cache: {}", e)),
        }
    }

    /// グルーピングキャッシュを無効化する。
    pub fn invalidate_grouping_cache(&self, vault_path: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        conn.execute(
            "DELETE FROM grouping_cache WHERE vault_path = ?1",
            params![vault_path],
        ).map_err(|e| format!("Failed to invalidate grouping cache: {}", e))?;
        Ok(())
    }

    /// 今週の活動ログを集計（ファイルごとのアクセス回数）
    pub fn get_week_activity(&self, week_start: i64) -> Result<Vec<(String, u32)>, String> {
        let conn = self.conn.lock().map_err(|e| format!("Lock error: {}", e))?;
        let week_end = week_start + 604_800;
        let mut stmt = conn.prepare(
            "SELECT file_path, COUNT(*) as cnt FROM activity_log
             WHERE timestamp >= ?1 AND timestamp < ?2
             GROUP BY file_path ORDER BY cnt DESC LIMIT 10",
        ).map_err(|e| format!("Failed to prepare statement: {}", e))?;
        let rows = stmt.query_map(params![week_start, week_end], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, u32>(1)?))
        }).map_err(|e| format!("Failed to query week activity: {}", e))?
        .filter_map(|r| r.ok())
        .collect();
        Ok(rows)
    }
}

fn bytes_to_f32_vec(bytes: &[u8]) -> Vec<f32> {
    bytes.chunks_exact(4)
        .map(|chunk| {
            let arr: [u8; 4] = chunk.try_into().unwrap_or([0; 4]);
            f32::from_le_bytes(arr)
        })
        .collect()
}

fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.is_empty() || b.is_empty() || a.len() != b.len() {
        return 0.0;
    }

    let dot: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
    let mag_a: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
    let mag_b: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();

    if mag_a == 0.0 || mag_b == 0.0 {
        return 0.0;
    }

    dot / (mag_a * mag_b)
}
