では順番に整理します。まず全体設計図から。では、全体設計図 → フロントエンドのネットワーク図実装の順で描きます。

まずアーキテクチャ全体図です。

![architect](./architect.png)

次にデータフローの詳細です。

![db](./data_flow.png)

次にフロントエンドのネットワーク図実装です。Cytoscape.jsを使います。

---

## ディレクトリ構成

```
src-tauri/
├── src/
│   ├── main.rs
│   ├── embedder.rs     # EmbeddingGemma推論
│   ├── extractor.rs    # ファイル種別テキスト抽出
│   └── similarity.rs   # コサイン類似度・GraphData生成
├── models/
│   ├── model_q8.onnx
│   └── tokenizer.json
src/
├── App.tsx
├── components/
│   ├── FileDropZone.tsx   # ファイル選択UI
│   ├── NetworkGraph.tsx   # Cytoscapeネットワーク図
│   └── Controls.tsx       # threshold・オプション
└── types.ts               # GraphData型定義
```

---

## フロントエンド実装

### `src/types.ts`

```typescript
export interface NodeData {
  id: string;
  label: string;
}

export interface EdgeData {
  source: string;
  target: string;
  similarity: number;
}

export interface GraphData {
  nodes: NodeData[];
  edges: EdgeData[];
}
```

### `src/components/NetworkGraph.tsx`

```tsx
import { useEffect, useRef } from "react";
import cytoscape, { Core } from "cytoscape";
import type { GraphData } from "../types";

interface Props {
  data: GraphData;
  threshold: number;
}

export function NetworkGraph({ data, threshold }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // エッジ幅を類似度でスケール (0.6〜1.0 → 1px〜8px)
    const minSim = Math.min(...data.edges.map(e => e.similarity));
    const maxSim = Math.max(...data.edges.map(e => e.similarity));
    const scale = (v: number) =>
      maxSim === minSim ? 4 : 1 + ((v - minSim) / (maxSim - minSim)) * 7;

    cyRef.current = cytoscape({
      container: containerRef.current,

      elements: [
        ...data.nodes.map(n => ({
          data: { id: n.id, label: n.label },
        })),
        ...data.edges.map(e => ({
          data: {
            source: e.source,
            target: e.target,
            similarity: e.similarity,
            width: scale(e.similarity),
          },
        })),
      ],

      layout: {
        name: "cose",         // force-directed、ファイル数が多くても綺麗に広がる
        animate: true,
        animationDuration: 600,
        nodeRepulsion: () => 8000,
        idealEdgeLength: () => 100,
        gravity: 1,
      },

      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "text-valign": "bottom",
            "text-margin-y": 6,
            "font-size": "11px",
            "font-family": "var(--font-sans)",
            color: "var(--color-text-primary)",
            "background-color": "#7F77DD",   // purple-400
            "border-width": 1.5,
            "border-color": "#534AB7",        // purple-600
            width: 36,
            height: 36,
          },
        },
        {
          selector: "node:selected",
          style: {
            "background-color": "#EF9F27",   // amber-400
            "border-color": "#BA7517",
          },
        },
        {
          selector: "edge",
          style: {
            width: "data(width)",
            "line-color": "#9FE1CB",         // teal-100
            "curve-style": "bezier",
            opacity: 0.75,
          },
        },
        {
          selector: "edge:selected",
          style: {
            "line-color": "#1D9E75",         // teal-400
            opacity: 1,
          },
        },
      ],
    });

    // ノードをクリックしたら類似ファイル名をパネルに表示
    cyRef.current.on("tap", "node", (evt) => {
      const node = evt.target;
      const neighbors = node.neighborhood("node");
      cyRef.current?.nodes().style("background-color", "#7F77DD");
      neighbors.style("background-color", "#5DCAA5"); // teal-400
      node.style("background-color", "#EF9F27");      // amber-400
    });

    // エッジをクリックしたら類似度をツールチップ的に表示
    cyRef.current.on("tap", "edge", (evt) => {
      const edge = evt.target;
      const sim: number = edge.data("similarity");
      console.log(`similarity: ${sim.toFixed(3)}`);
    });

    return () => {
      cyRef.current?.destroy();
    };
  }, [data]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "600px",
        background: "var(--color-background-secondary)",
        borderRadius: "var(--border-radius-lg)",
        border: "0.5px solid var(--color-border-tertiary)",
      }}
    />
  );
}
```

### `src/App.tsx`

```tsx
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { NetworkGraph } from "./components/NetworkGraph";
import type { GraphData } from "./types";

export default function App() {
  const [files, setFiles] = useState<string[]>([]);
  const [threshold, setThreshold] = useState(0.70);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(false);

  async function pickFiles() {
    const selected = await open({
      multiple: true,
      filters: [{ name: "対応ファイル", extensions: ["txt","md","pdf","py","rs","ts","js"] }],
    });
    if (selected) setFiles(Array.isArray(selected) ? selected : [selected]);
  }

  async function analyze() {
    if (files.length === 0) return;
    setLoading(true);
    try {
      const result = await invoke<GraphData>("analyze_files", {
        paths: files,
        threshold,
      });
      setGraph(result);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ padding: "24px", fontFamily: "var(--font-sans)" }}>
      <h2 style={{ fontSize: "18px", fontWeight: 500, marginBottom: "16px" }}>
        ファイルトピック類似度マップ
      </h2>

      <div style={{ display: "flex", gap: "12px", alignItems: "center", marginBottom: "16px" }}>
        <button onClick={pickFiles}>ファイルを選択</button>
        <span style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>
          {files.length} 件選択中
        </span>
        <label style={{ fontSize: "13px", display: "flex", gap: "8px", alignItems: "center" }}>
          閾値
          <input
            type="range" min={0.5} max={0.95} step={0.01}
            value={threshold}
            onChange={e => setThreshold(Number(e.target.value))}
          />
          {threshold.toFixed(2)}
        </label>
        <button onClick={analyze} disabled={loading || files.length === 0}>
          {loading ? "解析中..." : "解析"}
        </button>
      </div>

      {graph && <NetworkGraph data={graph} threshold={threshold} />}
    </div>
  );
}
```

---

## 依存関係まとめ

```bash
# フロントエンド
npm install cytoscape @types/cytoscape
npm install @tauri-apps/plugin-dialog

# Cargo.toml 追記
[dependencies]
ort = { version = "2", features = ["load-dynamic"] }
tokenizers = "0.21"
pdf-extract = "0.7"
ndarray = "0.16"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tauri = { version = "2" }
anyhow = "1"
```

---

## Cytoscape.js を選んだ理由

| ライブラリ | 特徴 | 今回の判断 |
|---|---|---|
| Cytoscape.js | グラフ特化・ノード操作API充実 | ✅ 採用 |
| D3.js | 自由度高いが記述量大 | ファイル数が50+の場合は有力 |
| Sigma.js | 大規模グラフに強い | 1000ノード超なら検討 |

ファイル数が数十程度なら Cytoscape.js の `cose` レイアウトが最もバランスよく動きます。ファイルが100を超えてきたら Sigma.js への乗り換えを検討するタイミングです。

次に進める部分（`extractor.rs` のコード詳細、`similarity.rs`、モデルのビルド時バンドル方法など）はどこから始めますか？