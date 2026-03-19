use std::path::PathBuf;
use std::sync::Once;

use ort::session::Session;
use ort::value::Tensor;
use tokenizers::Tokenizer;

static ORT_INIT: Once = Once::new();

#[cfg(not(dev))]
use tauri::Manager;

pub const EMBEDDING_MODEL_FILENAME: &str = "model_q4.onnx";
pub const EMBEDDING_TOKENIZER_FILENAME: &str = "tokenizer.json";

pub struct Embedder {
    session: Session,
    tokenizer: Tokenizer,
    output_name: String,
}

impl Embedder {
    /// `model_path`: ONNXモデルファイル（例: `src-tauri/models/model_q8.onnx`）
    /// `tokenizer_path`: tokenizer.json（例: `src-tauri/models/tokenizer.json`）
    pub fn new(model_path: &str, tokenizer_path: &str) -> Result<Self, String> {
        ORT_INIT.call_once(|| {
            // 環境はプロセスで1回だけ初期化される。未設定でも自動生成されるが、明示しておく。
            ort::init().commit();
        });

        let session = Session::builder()
            .map_err(|e| format!("ORT session builder error: {e}"))?
            .commit_from_file(model_path)
            .map_err(|e| format!("モデル読み込み失敗: {e}"))?;

        let tokenizer =
            Tokenizer::from_file(tokenizer_path).map_err(|e| format!("tokenizer読み込み失敗: {e}"))?;

        // モデルによって出力名が異なる可能性があるため、デフォルトは spec の `sentence_embedding`。
        Ok(Self {
            session,
            tokenizer,
            output_name: "sentence_embedding".to_string(),
        })
    }

    /// 埋め込みベクトル（L2正規化済み）を返す。
    pub fn embed(&mut self, title: Option<&str>, text: &str) -> Result<Vec<f32>, String> {
        let prompt = build_prompt(title, text);

        let encoding = self
            .tokenizer
            .encode(prompt, true)
            .map_err(|e| format!("tokenize失敗: {e}"))?;

        let ids_u32 = encoding.get_ids().to_vec();
        let mask_u32 = encoding.get_attention_mask().to_vec();

        if ids_u32.is_empty() {
            return Err("tokenize結果が空です".to_string());
        }

        let seq_len = ids_u32.len();
        let input_ids: Vec<i64> = ids_u32.into_iter().map(|v| v as i64).collect();
        let attention_mask: Vec<i64> = mask_u32.into_iter().map(|v| v as i64).collect();

        // [1, seq_len]
        let input_ids = Tensor::from_array((vec![1_i64, seq_len as i64], input_ids))
            .map_err(|e| format!("input_ids tensor化失敗: {e}"))?;
        let attention_mask = Tensor::from_array((vec![1_i64, seq_len as i64], attention_mask))
            .map_err(|e| format!("attention_mask tensor化失敗: {e}"))?;

        let outputs = self
            .session
            .run(ort::inputs! {
                "input_ids" => input_ids,
                "attention_mask" => attention_mask,
            })
            .map_err(|e| format!("ONNX推論失敗: {e}"))?;

        // 出力が (1, 768) もしくは (1, seq, 768) などの想定に対応する
        let value = &outputs[self.output_name.as_str()];
        let (shape, data) = value
            .try_extract_tensor::<f32>()
            .map_err(|e| format!("出力抽出失敗: {e}"))?;

        let dims: Vec<usize> = shape.iter().map(|d| *d as usize).collect();
        let embedding = match dims.as_slice() {
            // 典型: [1, 768]
            [1, d] => l2_normalize(data[0..*d].to_vec()),
            // 典型: [1, seq, 768]
            [1, s, d] => {
                let seq = *s;
                let dim = *d;
                if seq * dim != data.len() {
                    return Err(format!("出力shapeとデータ長が不整合です: {:?} vs {}", dims, data.len()));
                }
                // attention_mask を使って mean pooling
                // mask は run へ渡したものと同一長の想定。0/1 のみを想定。
                let pooled = mean_pool_masked(data, seq, dim, encoding.get_attention_mask());
                l2_normalize(pooled)
            }
            _ => return Err(format!("未対応の出力shapeです: {:?}", dims)),
        };

        Ok(embedding)
    }
}

/// バンドルされた埋め込みモデル/トークナイザのパスを返す。
/// - dev: `src-tauri/models/` を参照
/// - release: resource_dir 配下の `models/` を参照
pub fn get_bundled_embedding_paths(app: &tauri::AppHandle) -> Result<(PathBuf, PathBuf), String> {
    #[cfg(dev)]
    {
        let _ = app;
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let dir = manifest_dir.join("models");
        return Ok((
            dir.join(EMBEDDING_MODEL_FILENAME),
            dir.join(EMBEDDING_TOKENIZER_FILENAME),
        ));
    }
    #[cfg(not(dev))]
    {
        let resource_dir = app
            .path()
            .resource_dir()
            .map_err(|e| format!("リソースディレクトリの取得に失敗しました: {}", e))?;
        let dir = resource_dir.join("models");
        Ok((
            dir.join(EMBEDDING_MODEL_FILENAME),
            dir.join(EMBEDDING_TOKENIZER_FILENAME),
        ))
    }
}

fn build_prompt(title: Option<&str>, text: &str) -> String {
    let title = title.unwrap_or("none");
    format!("title: {title} | text: {text}")
}

fn l2_normalize(mut v: Vec<f32>) -> Vec<f32> {
    let norm = v.iter().map(|x| x * x).sum::<f32>().sqrt();
    if norm == 0.0 {
        return v;
    }
    for x in v.iter_mut() {
        *x /= norm;
    }
    v
}

fn mean_pool_masked(token_embeddings: &[f32], seq: usize, dim: usize, mask_u32: &[u32]) -> Vec<f32> {
    let mut out = vec![0.0_f32; dim];
    let mut denom = 0.0_f32;

    let mask_len = mask_u32.len().min(seq);
    for i in 0..mask_len {
        if mask_u32[i] == 0 {
            continue;
        }
        let base = i * dim;
        for j in 0..dim {
            out[j] += token_embeddings[base + j];
        }
        denom += 1.0;
    }

    if denom > 0.0 {
        for x in out.iter_mut() {
            *x /= denom;
        }
    }
    out
}

