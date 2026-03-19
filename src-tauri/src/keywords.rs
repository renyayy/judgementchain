/// キーワード抽出・階層グルーピングモジュール

use serde::{Deserialize, Serialize};
use crate::ai::CandleState;

// ─── データ構造 ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileKeywords {
    pub file_path: String,
    pub keywords: Vec<String>,
    pub content_hash: String,
    pub extracted_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum NodeType {
    File,
    Group,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupNode {
    pub id: String,
    pub node_type: NodeType,
    pub label: String,
    pub keywords: Vec<String>,
    pub children: Vec<String>,
    pub file_path: Option<String>,
    pub merge_level: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupingTree {
    pub nodes: Vec<GroupNode>,
    pub root_ids: Vec<String>,
    pub total_files: usize,
    pub built_at: i64,
}

// ─── プロンプト構築 ────────────────────────────────────────────────────────────

/// キーワード抽出用プロンプト（ファイルの全コンテンツを渡す）
pub fn build_keyword_extraction_prompt(content: &str) -> String {
    format!(
        "<start_of_turn>user\n\
         以下のノートから最も重要なキーワードを3〜5個抽出してください。\n\
         キーワードのみをカンマ区切りで出力し、説明は不要です。\n\n\
         ノート:\n{}\n\
         <end_of_turn>\n<start_of_turn>model\n",
        content
    )
}

/// グループペア候補選定用プロンプト
/// Gemmaに「どの2グループが最も概念的に近いか」を聞く
pub fn build_merge_candidate_prompt(groups: &[(&str, &[String])]) -> String {
    let group_list = groups
        .iter()
        .enumerate()
        .map(|(i, (label, keywords))| {
            format!("グループ {}: {} [{}]", i, label, keywords.join(", "))
        })
        .collect::<Vec<_>>()
        .join("\n");

    format!(
        "<start_of_turn>user\n\
         以下のグループの中で、最も概念的に関連している2つのグループの番号を答えてください。\n\
         番号のみを「X and Y」の形式で出力してください（例: 0 and 2）。\n\n\
         {}\n\
         <end_of_turn>\n<start_of_turn>model\n",
        group_list
    )
}

/// マージ後の上位概念名生成用プロンプト
pub fn build_merge_concept_prompt(keywords_a: &[String], keywords_b: &[String]) -> String {
    format!(
        "<start_of_turn>user\n\
         以下の2つのキーワードグループを包括する上位概念を1〜3語で答えてください。\n\
         概念名のみを出力し、説明は不要です。\n\n\
         グループA: {}\n\
         グループB: {}\n\
         <end_of_turn>\n<start_of_turn>model\n",
        keywords_a.join(", "),
        keywords_b.join(", ")
    )
}

// ─── レスポンスパース ──────────────────────────────────────────────────────────

/// キーワード抽出レスポンスのパース（カンマ区切り → Vec<String>）
pub fn parse_keyword_response(response: &str) -> Vec<String> {
    let cleaned = response
        .replace("<end_of_turn>", "")
        .replace("<eos>", "")
        .replace("</s>", "")
        .replace("<|endoftext|>", "");

    cleaned
        .split(|c| c == ',' || c == '\n' || c == '・' || c == '、')
        .map(|s| {
            s.trim()
                .trim_matches(|c: char| c == '.' || c == '。' || c == '-' || c == '・')
                .trim()
                .to_string()
        })
        .filter(|s| !s.is_empty() && s.chars().count() > 1)
        .take(5)
        .collect()
}

/// ペア選定レスポンスのパース（"X and Y" → (i, j)）
pub fn parse_merge_candidate_response(response: &str, group_count: usize) -> (usize, usize) {
    // レスポンスから数値を2つ抽出する
    let numbers: Vec<usize> = response
        .split(|c: char| !c.is_ascii_digit())
        .filter_map(|s| s.parse::<usize>().ok())
        .filter(|&n| n < group_count)
        .collect();

    if numbers.len() >= 2 {
        let a = numbers[0];
        let b = numbers[1];
        if a != b {
            return (a.min(b), a.max(b));
        }
    }

    // フォールバック: 最初の2グループをマージ
    (0, 1)
}

/// 上位概念名レスポンスのパース（最初の非空行を取得）
pub fn parse_concept_response(response: &str) -> String {
    let cleaned = response
        .replace("<end_of_turn>", "")
        .replace("<eos>", "")
        .replace("</s>", "")
        .replace("<|endoftext|>", "");

    cleaned
        .lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty())
        .unwrap_or("グループ")
        .chars()
        .take(30)
        .collect()
}

// ─── ファイル収集 ──────────────────────────────────────────────────────────────

/// Vault 内の全 .md ファイルパスを再帰的に収集する。
pub fn collect_md_files(vault_path: &str) -> Vec<std::path::PathBuf> {
    let base = crate::config::expand_tilde(vault_path);
    collect_md_recursive(&base)
}

fn collect_md_recursive(dir: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut files = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return files;
    };
    for entry in entries.filter_map(|e| e.ok()) {
        let path = entry.path();
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            files.extend(collect_md_recursive(&path));
        } else if path.extension().and_then(|e| e.to_str()) == Some("md") {
            files.push(path);
        }
    }
    files
}

// ─── グルーピングツリー ────────────────────────────────────────────────────────

/// 凝集型階層クラスタリングでグルーピングツリーを構築する。
/// Gemmaを使って意味的な類似性を判断し、上位概念名を生成する。
/// spawn_blocking 内から呼ぶこと（CandleState への可変参照が必要）。
pub fn build_grouping_tree(
    file_keywords: Vec<FileKeywords>,
    candle: &mut CandleState,
) -> GroupingTree {
    let total_files = file_keywords.len();
    let now = chrono::Utc::now().timestamp();
    // ファイル数 n に対してノード数は最大 2n-1 なので事前確保
    let mut all_nodes: Vec<GroupNode> = Vec::with_capacity(total_files * 2);
    let mut next_id: usize = 0;

    // 各ファイルをリーフノードとして初期化。
    // active_indices は all_nodes へのインデックスで管理（String clone 不要）。
    let mut active_indices: Vec<usize> = file_keywords
        .into_iter()
        .map(|fk| {
            let id = format!("file_{}", next_id);
            next_id += 1;
            let name = std::path::Path::new(&fk.file_path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Unknown")
                .to_string();
            let idx = all_nodes.len();
            all_nodes.push(GroupNode {
                id,
                node_type: NodeType::File,
                label: name,
                keywords: fk.keywords, // move（clone 不要）
                children: vec![],
                file_path: Some(fk.file_path),
                merge_level: 0,
            });
            idx
        })
        .collect();

    // 2件以下の場合はそのまま返す
    if active_indices.len() <= 2 {
        let root_ids = active_indices.iter().map(|&i| all_nodes[i].id.clone()).collect();
        return GroupingTree { nodes: all_nodes, root_ids, total_files, built_at: now };
    }

    // 凝集型クラスタリング: 2グループになるまでマージを繰り返す
    let mut merge_level = 1u32;
    while active_indices.len() > 2 {
        // 参照だけ借用（clone なし）
        let groups: Vec<(&str, &[String])> = active_indices
            .iter()
            .map(|&i| (all_nodes[i].label.as_str(), all_nodes[i].keywords.as_slice()))
            .collect();

        // Gemmaに最も関連するペアを聞く
        let candidate_prompt = build_merge_candidate_prompt(&groups);
        drop(groups); // 参照を早期解放
        let candidate_response = candle
            .generate(&candidate_prompt, 32, |_| {})
            .unwrap_or_default();
        let (pos_a, pos_b) =
            parse_merge_candidate_response(&candidate_response, active_indices.len());

        let idx_a = active_indices[pos_a];
        let idx_b = active_indices[pos_b];

        // コンセプトプロンプトを先に組み立ててから borrow を解放
        let concept_prompt = build_merge_concept_prompt(
            &all_nodes[idx_a].keywords,
            &all_nodes[idx_b].keywords,
        );
        let concept_response = candle
            .generate(&concept_prompt, 16, |_| {})
            .unwrap_or_default();
        let concept_label = parse_concept_response(&concept_response);

        // マージキーワード（最大7件）
        let mut merged_keywords: Vec<String> = Vec::with_capacity(7);
        merged_keywords.push(concept_label.clone());
        for kw in all_nodes[idx_a].keywords.iter().chain(all_nodes[idx_b].keywords.iter()) {
            if merged_keywords.len() >= 7 { break; }
            if !merged_keywords.contains(kw) {
                merged_keywords.push(kw.clone());
            }
        }

        // 子 ID は既存ノードから clone（1回のみ）
        let id_a = all_nodes[idx_a].id.clone();
        let id_b = all_nodes[idx_b].id.clone();

        let new_id = format!("group_{}", next_id);
        next_id += 1;
        let new_idx = all_nodes.len();

        all_nodes.push(GroupNode {
            id: new_id,
            node_type: NodeType::Group,
            label: concept_label,
            keywords: merged_keywords,
            children: vec![id_a, id_b],
            file_path: None,
            merge_level,
        });

        // インデックスで管理するのでアクティブリスト更新も軽量
        active_indices.retain(|&i| i != idx_a && i != idx_b);
        active_indices.push(new_idx);

        merge_level += 1;
    }

    let root_ids = active_indices.iter().map(|&i| all_nodes[i].id.clone()).collect();
    GroupingTree { nodes: all_nodes, root_ids, total_files, built_at: now }
}
