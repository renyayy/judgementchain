use serde::{Deserialize, Serialize};
use tauri::{Emitter, State};
use crate::AppState;
use crate::config::Config;
use crate::database::ActivityLog;
use crate::vault::{FileEntry, NoteContent};
use walkdir::WalkDir;

#[derive(Serialize, Deserialize)]
pub struct MarginAnnotation {
    pub id: String,
    pub annotation_type: String,
    pub icon: String,
    pub title: String,
    pub content: String,
    pub link: Option<String>,
}

#[derive(Serialize, Deserialize)]
pub struct SimilarNote {
    pub file_path: String,
    pub similarity: f32,
    pub preview: String,
}

#[derive(Serialize, Deserialize)]
pub struct CommitInfo {
    pub hash: String,
    pub message: String,
    pub timestamp: i64,
}

#[derive(Clone, Serialize)]
pub struct GraphProgressPayload {
    pub current: usize,
    pub total: usize,
    pub file: String,
    pub step: String,
}

#[tauri::command]
pub async fn analyze_files(
    paths: Vec<String>,
    threshold: f32,
    app: tauri::AppHandle,
) -> Result<crate::similarity::GraphData, String> {
    if paths.is_empty() {
        return Err("ファイルが選択されていません".to_string());
    }

    let (model_path, tokenizer_path) = crate::embedder::get_bundled_embedding_paths(&app)?;
    if !model_path.exists() || !tokenizer_path.exists() {
        return Err(format!(
            "埋め込みモデルが見つかりません。\n必要ファイル:\n- {}\n- {}\n\n対処:\n- dev の場合: `src-tauri/models/` に配置してください\n- release の場合: `bundle.resources` に `models/` が同梱されているか確認してください",
            model_path.to_string_lossy(),
            tokenizer_path.to_string_lossy()
        ));
    }

    let mut embedder = crate::embedder::Embedder::new(
        &model_path.to_string_lossy(),
        &tokenizer_path.to_string_lossy(),
    )?;

    let expanded = expand_paths_recursively(&paths);
    if expanded.is_empty() {
        return Err("解析対象が見つかりません（対応拡張子: txt/md/pdf/py/rs/ts/js）".to_string());
    }

    let total = expanded.len();
    let _ = app.emit("graph:progress", GraphProgressPayload {
        current: 0,
        total,
        file: String::new(),
        step: format!("{}件のファイルを検出", total),
    });

    let mut ok_paths: Vec<String> = vec![];
    let mut ok_keywords: Vec<Vec<String>> = vec![];
    let mut embeddings: Vec<Vec<f32>> = vec![];

    for (i, p) in expanded.into_iter().enumerate() {
        let file_name = std::path::Path::new(&p)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&p)
            .to_string();

        let _ = app.emit("graph:progress", GraphProgressPayload {
            current: i + 1,
            total,
            file: file_name,
            step: "埋め込み生成中".to_string(),
        });

        let extracted = match crate::extractor::extract_text(&p, 1500) {
            Ok(t) => t,
            Err(_) => continue,
        };
        let keywords = extract_keywords(&extracted, 8);
        let emb = match embedder.embed(None, &extracted) {
            Ok(e) => e,
            Err(_) => continue,
        };
        ok_paths.push(p);
        ok_keywords.push(keywords);
        embeddings.push(emb);
    }

    if ok_paths.len() < 2 {
        return Err("解析可能なファイルが2件以上必要です".to_string());
    }

    let _ = app.emit("graph:progress", GraphProgressPayload {
        current: total,
        total,
        file: String::new(),
        step: "グラフ構築中".to_string(),
    });

    Ok(crate::similarity::build_graph(&ok_paths, &ok_keywords, &embeddings, threshold))
}

fn expand_paths_recursively(paths: &[String]) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for p in paths {
        let path = std::path::Path::new(p);
        if path.is_dir() {
            for entry in WalkDir::new(path)
                .follow_links(false)
                .into_iter()
                .filter_map(|e| e.ok())
            {
                if !entry.file_type().is_file() {
                    continue;
                }
                let fp = entry.path();
                if is_supported_graph_file(fp) {
                    out.push(fp.to_string_lossy().to_string());
                }
            }
        } else if path.is_file() && is_supported_graph_file(path) {
            out.push(p.clone());
        }
    }
    out.sort();
    out.dedup();
    out
}

/// テキストから頻出語を抽出して返す（日英対応、ストップワード除去）
fn extract_keywords(text: &str, top_n: usize) -> Vec<String> {
    use std::collections::HashMap;

    let en_stop: std::collections::HashSet<&str> = [
        "the","a","an","is","in","on","at","to","for","of","and","or","but",
        "with","by","from","this","that","it","be","was","are","as","not",
        "have","has","can","will","we","i","you","he","she","they","do","did",
        "does","had","its","which","about","than","then","when","where","who",
        "how","what","also","more","into","some","such","been","would","could",
        "there","their","here","just","all","one","may","new","use","used",
        "each","any","only","both","very","so","if","no","up","our","out",
        "get","see","make","like","time","two","way","now","even","most",
        "other","than","first","same","long","little","know","place","years",
    ].iter().copied().collect();

    let ja_stop: std::collections::HashSet<&str> = [
        "の","に","は","を","た","が","で","て","と","し","れ","さ","ある",
        "いる","する","から","な","こと","また","この","その","それ","これ",
        "です","ます","した","して","など","ため","ない","よう","もの","として",
        "について","という","ので","では","には","まで","より","ここ","そこ",
        "ただ","しかし","また","さらに","なお","また","ただし","なぜ","どの",
        "ように","なる","いう","れる","られ","によって","において","に対して",
        "ながら","てい","てき","てし","てあ","てお","てく","てな","てみ",
    ].iter().copied().collect();

    fn is_cjk(c: char) -> bool {
        matches!(c,
            '\u{3041}'..='\u{9FFF}' |  // Hiragana, Katakana, CJK Unified
            '\u{F900}'..='\u{FAFF}'    // CJK Compatibility
        )
    }

    let mut freq: HashMap<String, usize> = HashMap::new();
    let chars: Vec<char> = text.chars().collect();
    let len = chars.len();
    let mut i = 0;

    while i < len {
        if is_cjk(chars[i]) {
            // CJK の連続を bigram/trigram で切る
            let start = i;
            while i < len && is_cjk(chars[i]) { i += 1; }
            let run = &chars[start..i];
            let run_len = run.len();
            for j in 0..run_len.saturating_sub(1) {
                let s: String = run[j..j+2].iter().collect();
                if !ja_stop.contains(s.as_str()) && run_len >= 2 {
                    *freq.entry(s).or_insert(0) += 1;
                }
            }
            for j in 0..run_len.saturating_sub(2) {
                let s: String = run[j..j+3].iter().collect();
                if !ja_stop.contains(s.as_str()) {
                    *freq.entry(s).or_insert(0) += 1;
                }
            }
        } else if chars[i].is_ascii_alphabetic() {
            let start = i;
            while i < len && chars[i].is_ascii_alphabetic() { i += 1; }
            let word: String = chars[start..i].iter().collect::<String>().to_lowercase();
            if word.len() >= 5 && !en_stop.contains(word.as_str()) {
                *freq.entry(word).or_insert(0) += 1;
            }
        } else {
            i += 1;
        }
    }

    let mut entries: Vec<_> = freq.into_iter().filter(|(_, c)| *c >= 2).collect();
    entries.sort_by(|a, b| b.1.cmp(&a.1));
    entries.into_iter().take(top_n).map(|(w, _)| w).collect()
}

fn is_supported_graph_file(path: &std::path::Path) -> bool {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(ext.as_str(), "txt" | "md" | "pdf" | "py" | "rs" | "ts" | "js")
}

#[tauri::command]
pub async fn open_file(path: String, state: State<'_, AppState>) -> Result<NoteContent, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    let note = crate::vault::read_note(&full_path)?;

    // Log activity
    let _ = state.db.log_activity(&full_path, "open", None);

    Ok(note)
}

#[tauri::command]
pub async fn save_file(path: String, content: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    crate::vault::write_note(&full_path, &content)?;

    // Log activity
    let _ = state.db.log_activity(&full_path, "save", None);

    // Store wikilinks
    let wikilinks = crate::vault::extract_wikilinks(&content);
    let _ = state.db.store_wikilinks(&full_path, &wikilinks);

    // Auto-commit if enabled
    {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        if config.git.enabled && config.git.auto_commit {
            let file_name = std::path::Path::new(&full_path)
                .file_name().and_then(|n| n.to_str()).unwrap_or(&full_path);
            let msg = config.git.commit_message_template
                .replace("{action}", "save")
                .replace("{file}", file_name);
            let _ = crate::git::stage_file(&vault_path, &full_path);
            let _ = crate::git::commit_changes(&vault_path, &msg);
        }
    }

    // Async embedding (spawn thread, non-blocking)
    {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        if config.judgement_brain.enabled {
            let backend = config.ai.backend.clone();
            let model = config.ai.embedding_model.clone();
            let db = state.db.clone();
            let content_hash = crate::vault::compute_content_hash(&content);
            let path_clone = full_path.clone();
            let content_clone = content.clone();
            std::thread::spawn(move || {
                // Only regenerate if content changed
                if let Ok(Some(_)) = db.get_embedding(&path_clone) {
                    // Already have embedding; skip for now (could check hash)
                }
                if let Some(embedding) = crate::ai::generate_embedding(&backend, &model, &content_clone) {
                    let _ = db.store_embedding(&path_clone, &embedding, &content_hash);
                }
            });
        }
    }

    Ok(true)
}

#[tauri::command]
pub async fn embed_note(path: String, state: State<'_, AppState>) -> Result<bool, String> {
    let (vault_path, backend, model, enabled) = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        (
            config.get_vault_path().to_string_lossy().to_string(),
            config.ai.backend.clone(),
            config.ai.embedding_model.clone(),
            config.judgement_brain.enabled,
        )
    };

    if !enabled { return Ok(false); }

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    let content = std::fs::read_to_string(&full_path)
        .map_err(|e| format!("Failed to read file: {}", e))?;
    let content_hash = crate::vault::compute_content_hash(&content);

    if let Some(embedding) = crate::ai::generate_embedding(&backend, &model, &content) {
        state.db.store_embedding(&full_path, &embedding, &content_hash)?;
        return Ok(true);
    }

    Ok(false)
}

#[tauri::command]
pub async fn get_similar_notes_for_margin(path: String, state: State<'_, AppState>) -> Result<Vec<MarginAnnotation>, String> {
    let (vault_path, threshold) = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        (
            config.get_vault_path().to_string_lossy().to_string(),
            config.judgement_brain.similarity_threshold,
        )
    };

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    let embedding = match state.db.get_embedding(&full_path)? {
        Some(e) => e,
        None => return Ok(vec![]),
    };

    let similar = state.db.find_similar(&embedding, 5, &full_path)?;

    let annotations = similar.into_iter()
        .filter(|(_, sim)| *sim >= threshold)
        .enumerate()
        .map(|(i, (file_path, similarity))| {
            let name = std::path::Path::new(&file_path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Unknown")
                .to_string();
            MarginAnnotation {
                id: format!("similar_{}", i),
                annotation_type: "related_note".to_string(),
                icon: "💡".to_string(),
                title: name,
                content: format!("類似度: {:.0}%", similarity * 100.0),
                link: Some(file_path),
            }
        })
        .collect();

    Ok(annotations)
}

#[tauri::command]
pub async fn list_files(path: Option<String>, state: State<'_, AppState>) -> Result<Vec<FileEntry>, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let rel_path = path.as_deref();
    crate::vault::list_files(&vault_path, rel_path)
}

#[tauri::command]
pub async fn create_file(path: String, content: Option<String>, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    crate::vault::create_note(&full_path, content.as_deref())?;

    // Log activity
    let _ = state.db.log_activity(&full_path, "create", None);

    Ok(true)
}

#[tauri::command]
pub async fn create_dir(path: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    crate::vault::create_directory(&full_path)?;

    // Log activity
    let _ = state.db.log_activity(&full_path, "create_dir", None);

    Ok(true)
}

#[tauri::command]
pub async fn delete_file(path: String, state: State<'_, AppState>) -> Result<bool, String> {
    let (vault_path, trash_path) = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        let vault = config.get_vault_path().to_string_lossy().to_string();
        let trash = format!("{}/.trash", vault);
        (vault, trash)
    };

    let full_path = if path.starts_with('/') || path.starts_with('~') {
        path.clone()
    } else {
        format!("{}/{}", vault_path, path)
    };

    crate::vault::delete_note(&full_path, &trash_path)?;

    // Log activity
    let _ = state.db.log_activity(&full_path, "delete", None);

    Ok(true)
}

#[tauri::command]
pub async fn rename_file(old_path: String, new_path: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let full_old = if old_path.starts_with('/') || old_path.starts_with('~') {
        old_path.clone()
    } else {
        format!("{}/{}", vault_path, old_path)
    };

    let full_new = if new_path.starts_with('/') || new_path.starts_with('~') {
        new_path.clone()
    } else {
        format!("{}/{}", vault_path, new_path)
    };

    crate::vault::rename_note(&full_old, &full_new)?;

    // Log activity
    let _ = state.db.log_activity(&full_old, "rename", None);

    Ok(true)
}

#[tauri::command]
pub async fn resolve_wikilink(link: String, state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };

    let resolved = crate::vault::resolve_wikilink(&vault_path, &link);

    Ok(serde_json::json!({
        "path": resolved.as_deref().unwrap_or(""),
        "exists": resolved.is_some()
    }))
}

#[tauri::command]
pub async fn get_backlinks(path: String, state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let backlinks = state.db.get_backlinks(&path)?;

    let links: Vec<serde_json::Value> = backlinks.into_iter()
        .map(|source| serde_json::json!({
            "source": source,
            "text": source.clone()
        }))
        .collect();

    Ok(serde_json::json!({ "links": links }))
}

#[tauri::command]
pub async fn get_config(state: State<'_, AppState>) -> Result<Config, String> {
    let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
    Ok(config.clone())
}

#[tauri::command]
pub async fn update_config(config: serde_json::Value, state: State<'_, AppState>) -> Result<bool, String> {
    let new_config: Config = serde_json::from_value(config)
        .map_err(|e| format!("Invalid config format: {}", e))?;

    new_config.save()?;

    let mut current = state.config.write().map_err(|e| format!("Config lock error: {}", e))?;
    *current = new_config;

    Ok(true)
}

#[tauri::command]
pub async fn reload_config(state: State<'_, AppState>) -> Result<bool, String> {
    let new_config = Config::load();

    let mut current = state.config.write().map_err(|e| format!("Config lock error: {}", e))?;
    *current = new_config;

    Ok(true)
}

#[tauri::command]
pub async fn get_activity_stats(state: State<'_, AppState>) -> Result<Vec<ActivityLog>, String> {
    state.db.get_activity_stats(50)
}

#[tauri::command]
pub async fn log_activity(
    file_path: String,
    action: String,
    duration_sec: Option<u32>,
    state: State<'_, AppState>,
) -> Result<bool, String> {
    state.db.log_activity(&file_path, &action, duration_sec)?;
    Ok(true)
}

#[tauri::command]
pub async fn get_margin_annotations(path: String, state: State<'_, AppState>) -> Result<Vec<MarginAnnotation>, String> {
    // 1) 関連ノート（embedding 類似度）
    let embedding = state.db.get_embedding(&path)?.unwrap_or_default();
    let similar = state.db.find_similar(&embedding, 3, &path)?;

    let mut annotations: Vec<MarginAnnotation> = similar.into_iter()
        .enumerate()
        .map(|(i, (file_path, similarity))| {
            let name = std::path::Path::new(&file_path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Unknown")
                .to_string();
            MarginAnnotation {
                id: format!("related_{}", i),
                annotation_type: "related_note".to_string(),
                icon: "💡".to_string(),
                title: name,
                content: format!("類似度 {:.0}%", similarity * 100.0),
                link: Some(file_path),
            }
        })
        .collect();

    // 2) キャッシュ済み矛盾（TTL 1時間）
    let contradictions = state.db.get_contradictions(&path)?;
    for (i, (conflicting_path, description)) in contradictions.into_iter().enumerate() {
        let name = std::path::Path::new(&conflicting_path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Unknown")
            .to_string();
        annotations.push(MarginAnnotation {
            id: format!("contradiction_{}", i),
            annotation_type: "contradiction".to_string(),
            icon: "⚡".to_string(),
            title: name,
            content: description,
            link: Some(conflicting_path),
        });
    }

    // 3) 論文リンク（BibTeX + keyword 類似度）
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path()
    };
    let note_content = std::fs::read_to_string(&path).unwrap_or_default();
    let bib_files = crate::bibtex::find_bib_files(&vault_path);
    let mut papers: Vec<(f32, String, String, Option<String>)> = vec![]; // (score, title, summary, key)
    for bib_path in bib_files {
        for entry in crate::bibtex::parse_bib_file(&bib_path) {
            let text = entry.text_repr();
            let score = crate::bibtex::keyword_similarity(&note_content, &text);
            if score > 0.04 {
                let year_str = entry.year().map(|y| format!(", {}", y)).unwrap_or_default();
                let summary = format!("{}{}", entry.authors().chars().take(40).collect::<String>(), year_str);
                papers.push((score, entry.title().to_string(), summary, Some(entry.key.clone())));
            }
        }
    }
    papers.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    for (i, (_, title, summary, _)) in papers.into_iter().take(3).enumerate() {
        annotations.push(MarginAnnotation {
            id: format!("paper_{}", i),
            annotation_type: "paper".to_string(),
            icon: "📄".to_string(),
            title: title.chars().take(50).collect(),
            content: summary,
            link: None,
        });
    }

    // 4) 今週のサマリ（キャッシュがある場合のみ）
    let week_start = current_week_start();
    if let Ok(Some(summary)) = state.db.get_weekly_summary(week_start) {
        annotations.push(MarginAnnotation {
            id: "summary_0".to_string(),
            annotation_type: "summary".to_string(),
            icon: "📊".to_string(),
            title: "週次サマリ".to_string(),
            content: summary.chars().take(120).collect(),
            link: None,
        });
    }

    Ok(annotations)
}

fn current_week_start() -> i64 {
    use chrono::{Datelike, Duration, TimeZone, Utc};
    let now = Utc::now();
    let days_since_monday = now.weekday().num_days_from_monday() as i64;
    let monday = now - Duration::days(days_since_monday);
    Utc.with_ymd_and_hms(monday.year(), monday.month(), monday.day(), 0, 0, 0)
        .single()
        .map(|d| d.timestamp())
        .unwrap_or(0)
}

/// 今週のサマリをキャッシュから返す。なければ None。
#[tauri::command]
pub async fn get_weekly_summary(state: State<'_, AppState>) -> Result<Option<String>, String> {
    state.db.get_weekly_summary(current_week_start())
}

/// Candle を使って今週のサマリを生成・保存する。
#[tauri::command]
pub async fn generate_weekly_summary(state: State<'_, AppState>) -> Result<String, String> {
    let week_start = current_week_start();

    // 週次活動を取得
    let activity = state.db.get_week_activity(week_start)?;
    if activity.is_empty() {
        return Err("今週の活動記録がありません".to_string());
    }

    // 週ラベル（例: 2026-W12）
    let week_label = {
        use chrono::{Datelike, TimeZone, Utc};
        let dt = Utc.timestamp_opt(week_start, 0).single().unwrap_or_else(Utc::now);
        format!("{}-W{:02}", dt.year(), dt.iso_week().week())
    };

    let prompt = crate::ai::build_weekly_summary_prompt(&week_label, &activity);
    let candle_arc = std::sync::Arc::clone(&state.candle);

    let summary = tokio::task::spawn_blocking(move || {
        let mut guard = candle_arc.lock().map_err(|e| format!("Lock error: {}", e))?;
        let candle_state = guard.as_mut().ok_or("モデル未ロード")?;
        candle_state.generate(&prompt, 256, |_| {})
    })
    .await
    .map_err(|e| format!("タスクエラー: {}", e))??;

    state.db.store_weekly_summary(week_start, &summary)?;
    Ok(summary)
}

/// バックグラウンドで矛盾検出を実行し、結果をキャッシュに保存する。
/// モデルがロードされていない場合は即座に空を返す（graceful degradation）。
#[tauri::command]
pub async fn detect_contradictions(
    path: String,
    state: State<'_, AppState>,
) -> Result<Vec<MarginAnnotation>, String> {
    // モデル未ロード時はスキップ
    {
        let guard = state.candle.lock().map_err(|e| format!("Lock error: {}", e))?;
        if guard.is_none() {
            return Ok(vec![]);
        }
    }

    // 現在のノート内容を読む
    let current_content = std::fs::read_to_string(&path)
        .map_err(|e| format!("ノート読み込み失敗: {}", e))?;

    // 既存キャッシュを無効化（再チェック）
    state.db.clear_contradictions(&path)?;

    // 類似ノートを取得（top 3）
    let embedding = state.db.get_embedding(&path)?.unwrap_or_default();
    let similar = state.db.find_similar(&embedding, 3, &path)?;
    if similar.is_empty() {
        return Ok(vec![]);
    }

    // 各類似ノートと矛盾チェック
    let mut results: Vec<MarginAnnotation> = vec![];

    for (similar_path, _) in similar {
        let other_content = match std::fs::read_to_string(&similar_path) {
            Ok(c) => c,
            Err(_) => continue,
        };

        let prompt = crate::ai::build_contradiction_prompt(&current_content, &other_content);
        let candle_arc = std::sync::Arc::clone(&state.candle);

        // Candle 推論（spawn_blocking でノンブロッキング）
        let response = tokio::task::spawn_blocking(move || {
            let mut guard = candle_arc.lock().map_err(|e| format!("Lock error: {}", e))?;
            let candle_state = guard.as_mut().ok_or("モデル未ロード")?;
            candle_state.generate(&prompt, 128, |_| {})
        })
        .await
        .map_err(|e| format!("Task error: {}", e))??;

        if let Some(description) = crate::ai::parse_contradiction_response(&response) {
            // キャッシュに保存
            let _ = state.db.store_contradiction(&path, &similar_path, &description);

            let name = std::path::Path::new(&similar_path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Unknown")
                .to_string();
            results.push(MarginAnnotation {
                id: format!("contradiction_{}", results.len()),
                annotation_type: "contradiction".to_string(),
                icon: "⚡".to_string(),
                title: name,
                content: description,
                link: Some(similar_path.clone()),
            });
        }
    }

    Ok(results)
}

#[tauri::command]
pub async fn get_related_notes(path: String, limit: Option<usize>, state: State<'_, AppState>) -> Result<Vec<SimilarNote>, String> {
    let top_k = limit.unwrap_or(5);

    // Try to get the embedding for this note
    let embedding = state.db.get_embedding(&path)?.unwrap_or_default();

    let similar = state.db.find_similar(&embedding, top_k, &path)?;

    let notes: Vec<SimilarNote> = similar.into_iter()
        .map(|(file_path, similarity)| {
            let preview = std::fs::read_to_string(&file_path)
                .ok()
                .map(|c| c.chars().take(200).collect::<String>())
                .unwrap_or_default();

            SimilarNote {
                file_path,
                similarity,
                preview,
            }
        })
        .collect();

    Ok(notes)
}

#[tauri::command]
pub async fn git_repo_status(state: State<'_, AppState>) -> Result<crate::git::GitStatus, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    Ok(crate::git::get_repo_status(&vault_path))
}

#[tauri::command]
pub async fn git_stage(file_path: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    crate::git::stage_file(&vault_path, &file_path)?;
    Ok(true)
}

#[tauri::command]
pub async fn git_unstage(file_path: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    crate::git::unstage_file(&vault_path, &file_path)?;
    Ok(true)
}

#[tauri::command]
pub async fn git_commit(message: String, state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    crate::git::commit_changes(&vault_path, &message)?;
    Ok(true)
}

#[tauri::command]
pub async fn git_log(limit: Option<usize>, state: State<'_, AppState>) -> Result<Vec<crate::git::GitCommit>, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    Ok(crate::git::get_log(&vault_path, limit.unwrap_or(50)))
}

#[tauri::command]
pub async fn git_show(hash: String, state: State<'_, AppState>) -> Result<String, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    let path = crate::config::expand_tilde(&vault_path);
    let git_root = crate::git::find_git_root_pub(&path).ok_or("Not a git repository")?;
    let out = std::process::Command::new("git")
        .args(["show", "--stat", "-p", &hash])
        .current_dir(&git_root)
        .output()
        .map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

#[tauri::command]
pub async fn git_init(state: State<'_, AppState>) -> Result<bool, String> {
    let vault_path = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.get_vault_path().to_string_lossy().to_string()
    };
    crate::git::init_repo(&vault_path)?;
    Ok(true)
}

#[tauri::command]
pub async fn get_diff(path: String, _state: State<'_, AppState>) -> Result<String, String> {
    let p = std::path::Path::new(&path);
    if let Some(parent) = p.parent() {
        // Try working-tree diff vs HEAD first (covers modified files)
        if let Ok(out) = std::process::Command::new("git")
            .args(["diff", "HEAD", "--", &path])
            .current_dir(parent)
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout).to_string();
            if !text.trim().is_empty() {
                return Ok(text);
            }
        }
        // Fall back to cached diff (staged new files)
        if let Ok(out) = std::process::Command::new("git")
            .args(["diff", "--cached", "--", &path])
            .current_dir(parent)
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout).to_string();
            if !text.trim().is_empty() {
                return Ok(text);
            }
        }
        // Untracked file: synthesize a full-addition diff
        if p.exists() {
            if let Ok(content) = std::fs::read_to_string(p) {
                let mut out = format!("+++ {}\n", path);
                for line in content.lines() {
                    out.push('+');
                    out.push_str(line);
                    out.push('\n');
                }
                return Ok(out);
            }
        }
    }

    Ok(String::new())
}

#[tauri::command]
pub async fn get_history(path: String, limit: Option<usize>, state: State<'_, AppState>) -> Result<Vec<CommitInfo>, String> {
    let git_enabled = {
        let config = state.config.read().map_err(|e| format!("Config lock error: {}", e))?;
        config.git.enabled
    };

    if !git_enabled {
        return Ok(vec![]);
    }

    let limit_str = limit.unwrap_or(20).to_string();
    let p = std::path::Path::new(&path);
    if let Some(parent) = p.parent() {
        let output = std::process::Command::new("git")
            .args([
                "log",
                &format!("-{}", limit_str),
                "--pretty=format:%H%x1f%s%x1f%at",
                "--",
                &path,
            ])
            .current_dir(parent)
            .output();

        if let Ok(out) = output {
            if out.status.success() {
                let log_str = String::from_utf8_lossy(&out.stdout);
                let commits: Vec<CommitInfo> = log_str
                    .lines()
                    .filter_map(|line| {
                        let parts: Vec<&str> = line.splitn(3, '\x1f').collect();
                        if parts.len() == 3 {
                            Some(CommitInfo {
                                hash: parts[0].to_string(),
                                message: parts[1].to_string(),
                                timestamp: parts[2].parse().unwrap_or(0),
                            })
                        } else {
                            None
                        }
                    })
                    .collect();
                return Ok(commits);
            }
        }
    }

    Ok(vec![])
}

/// バンドルされたモデルファイルのパスを返す
#[tauri::command]
pub async fn get_model_path(app: tauri::AppHandle) -> Result<String, String> {
    // config はフロント側から取得できるが、ここでは「バンドル or デフォルト」の解決結果を返す
    let path = crate::ai::resolve_model_path(&app, None)?;
    Ok(path.to_string_lossy().to_string())
}

/// Candle モデルをメモリにロードする（初回のみ / 重い処理）。
/// フロントエンドはアプリ起動後の適切なタイミングで一度だけ呼ぶ。
#[tauri::command]
pub async fn load_model(
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    // 既にロード済みならスキップ
    {
        let guard = state.candle.lock().map_err(|e| format!("ロックエラー: {}", e))?;
        if guard.is_some() {
            return Ok(());
        }
    }

    let configured_model_path = {
        let config = state
            .config
            .read()
            .map_err(|e| format!("Config lock error: {}", e))?;
        config.ai.model_path.clone()
    };

    let model_path = crate::ai::resolve_model_path(&app, Some(&configured_model_path))?;
    let candle_arc = std::sync::Arc::clone(&state.candle);

    // モデルロードは重いので blocking スレッドで実行
    tokio::task::spawn_blocking(move || {
        let candle_state = crate::ai::CandleState::load(&model_path)?;
        let mut guard = candle_arc.lock().map_err(|e| format!("ロックエラー: {}", e))?;
        *guard = Some(candle_state);
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("タスクエラー: {}", e))??;

    Ok(())
}

/// Candle でテキストを生成する。
/// トークンは "llm-token" イベントでストリーミング送信される。
/// 戻り値は生成されたテキスト全体。
#[tauri::command]
pub async fn generate_text(
    prompt: String,
    max_tokens: Option<u32>,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let candle_arc = std::sync::Arc::clone(&state.candle);
    let max_tokens = max_tokens.unwrap_or(512);

    let result = tokio::task::spawn_blocking(move || {
        let mut guard = candle_arc.lock().map_err(|e| format!("ロックエラー: {}", e))?;
        let candle = guard
            .as_mut()
            .ok_or_else(|| "モデル未ロード。先に load_model を呼んでください".to_string())?;

        candle.generate(&prompt, max_tokens, |piece| {
            let _ = app.emit("llm-token", piece.to_string());
        })
    })
    .await
    .map_err(|e| format!("タスクエラー: {}", e))??;

    Ok(result)
}
