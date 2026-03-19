use std::path::Path;

/// 抽出したテキスト（埋め込みに渡す入力）を返す。
///
/// - 文字数は `max_chars` で上限を切る（大きいファイルでも安定させる）
/// - 対応拡張子: txt/md/py/rs/ts/js
/// - pdf は依存追加後に対応予定（現時点ではエラー）
pub fn extract_text(path: &str, max_chars: usize) -> Result<String, String> {
    let p = Path::new(path);
    let ext = p
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    match ext.as_str() {
        "txt" => read_text_file(path).map(|s| truncate_chars(&s, max_chars)),
        "md" | "markdown" => read_text_file(path).map(|s| truncate_chars(&s, max_chars)),
        "rs" | "ts" | "js" | "py" => {
            let content = read_text_file(path)?;
            let preferred = extract_comments_first(&content, max_chars);
            Ok(preferred)
        }
        "pdf" => Err("PDFのテキスト抽出は未対応です（pdf-extract導入後に対応）".to_string()),
        _ => Err(format!("未対応の拡張子です: .{}", ext)),
    }
}

fn truncate_chars(s: &str, max_chars: usize) -> String {
    if s.chars().count() <= max_chars {
        return s.to_string();
    }
    s.chars().take(max_chars).collect()
}

fn read_text_file(path: &str) -> Result<String, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("ファイル読み込み失敗: {e}"))?;

    // 1) UTF-8 として読めるならそれを優先
    if let Ok(s) = String::from_utf8(bytes.clone()) {
        return Ok(s);
    }

    // 2) 日本語テキストでよくあるエンコーディングを順に試す
    //    （最初にデコードできたものを採用。誤判定より「読める」ことを優先）
    let candidates = [
        encoding_rs::SHIFT_JIS,
        encoding_rs::EUC_JP,
        encoding_rs::ISO_2022_JP,
        encoding_rs::UTF_16LE,
        encoding_rs::UTF_16BE,
    ];

    for enc in candidates {
        let (cow, _, had_errors) = enc.decode(&bytes);
        if !had_errors {
            return Ok(cow.to_string());
        }
    }

    // 3) 最後にUTF-8として「置換しつつ」返す（完全な失敗にはしない）
    let (cow, _, _) = encoding_rs::UTF_8.decode(&bytes);
    Ok(cow.to_string())
}

fn extract_comments_first(content: &str, max_chars: usize) -> String {
    // まずコメントだけを集め、足りなければ先頭から埋める。
    let mut out = String::new();
    let mut in_block = false;

    for line in content.lines() {
        let trimmed = line.trim_start();

        if in_block {
            out.push_str(line);
            out.push('\n');
            if trimmed.contains("*/") {
                in_block = false;
            }
        } else if trimmed.starts_with("///")
            || trimmed.starts_with("//")
            || trimmed.starts_with("#")
            || trimmed.starts_with("\"\"\"")
        {
            // `#` は Python のコメント想定。`\"\"\"` は簡易的に docstring 開始扱い。
            out.push_str(line);
            out.push('\n');
        } else if trimmed.starts_with("/*") {
            in_block = true;
            out.push_str(line);
            out.push('\n');
            if trimmed.contains("*/") {
                in_block = false;
            }
        }

        if out.chars().count() >= max_chars {
            return truncate_chars(&out, max_chars);
        }
    }

    if out.trim().is_empty() {
        truncate_chars(content, max_chars)
    } else {
        // コメントが短すぎる場合は先頭部分も足す
        let remain = max_chars.saturating_sub(out.chars().count());
        if remain == 0 {
            return truncate_chars(&out, max_chars);
        }
        let mut combined = out;
        combined.push_str(&truncate_chars(content, remain));
        truncate_chars(&combined, max_chars)
    }
}

