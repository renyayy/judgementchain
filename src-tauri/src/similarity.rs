use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NodeData {
    pub id: String,
    pub label: String,
    pub keywords: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EdgeData {
    pub source: String,
    pub target: String,
    pub similarity: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphData {
    pub nodes: Vec<NodeData>,
    pub edges: Vec<EdgeData>,
}

pub fn cosine_similarity_l2_normalized(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }
    a.iter().zip(b.iter()).map(|(x, y)| x * y).sum()
}

pub fn build_graph(paths: &[String], keywords_list: &[Vec<String>], embeddings: &[Vec<f32>], threshold: f32) -> GraphData {
    let nodes = paths
        .iter()
        .zip(keywords_list.iter())
        .map(|(p, kw)| NodeData {
            id: p.clone(),
            label: file_label(p),
            keywords: kw.clone(),
        })
        .collect::<Vec<_>>();

    let mut edges: Vec<EdgeData> = vec![];
    for i in 0..embeddings.len() {
        for j in (i + 1)..embeddings.len() {
            let sim = cosine_similarity_l2_normalized(&embeddings[i], &embeddings[j]);
            if sim >= threshold {
                edges.push(EdgeData {
                    source: paths[i].clone(),
                    target: paths[j].clone(),
                    similarity: sim,
                });
            }
        }
    }

    GraphData { nodes, edges }
}

fn file_label(path: &str) -> String {
    std::path::Path::new(path)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(path)
        .to_string()
}

