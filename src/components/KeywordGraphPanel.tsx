import { useEffect, useRef, useState } from "react";
import cytoscape from "cytoscape";
import dagre from "cytoscape-dagre";
import type { ExtractionStatus, ProgressState } from "../hooks/useKeywordGraph";
import type { ModelStatus } from "../hooks/useAI";
import type { GroupingTree } from "../types";

cytoscape.use(dagre);

interface KeywordGraphPanelProps {
  vaultPath: string;
  status: ExtractionStatus;
  progress: ProgressState;
  tree: GroupingTree | null;
  modelStatus: ModelStatus;
  onExtract: () => void;
  onLoad: () => void;
  onLoadModel: () => void;
}

export function KeywordGraphPanel({
  status,
  progress,
  tree,
  modelStatus,
  onExtract,
  onLoad,
  onLoadModel,
}: KeywordGraphPanelProps) {
  const [width, setWidth] = useState(360);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const startX = useRef(0);
  const startWidth = useRef(width);
  const cyContainerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);

  // リサイズハンドラ
  const handleResizeStart = (e: React.MouseEvent) => {
    startX.current = e.clientX;
    startWidth.current = width;
    const onMove = (ev: MouseEvent) => {
      const delta = startX.current - ev.clientX;
      setWidth(Math.max(280, Math.min(700, startWidth.current + delta)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // ツリーデータをCytoscapeノード/エッジに変換してグラフを描画する
  useEffect(() => {
    if (!tree || !cyContainerRef.current) return;

    // 既存のインスタンスを破棄
    if (cyRef.current) {
      cyRef.current.destroy();
    }

    // ノードを merge_level でスタイリング（大きいほど大きいノード）
    const maxLevel = Math.max(...tree.nodes.map((n) => n.merge_level), 1);

    const elements: cytoscape.ElementDefinition[] = [];

    // ノード
    for (const node of tree.nodes) {
      const isRoot = tree.root_ids.includes(node.id);
      const size = 30 + node.merge_level * 18;
      const topKeywords = node.keywords.slice(0, 3).join(", ");
      const label =
        node.node_type === "file"
          ? node.label
          : `${node.label}\n(${topKeywords})`;
      elements.push({
        data: {
          id: node.id,
          label,
          nodeType: node.node_type,
          mergeLevel: node.merge_level,
          isRoot,
          size,
          maxLevel,
        },
      });
    }

    // エッジ（親→子）
    for (const node of tree.nodes) {
      for (const childId of node.children) {
        elements.push({
          data: {
            id: `${node.id}->${childId}`,
            source: node.id,
            target: childId,
          },
        });
      }
    }

    const cy = cytoscape({
      container: cyContainerRef.current,
      elements,
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "text-valign": "center",
            "text-halign": "center",
            "text-wrap": "wrap",
            "text-max-width": "120px",
            "font-size": "11px",
            "font-family": "system-ui, sans-serif",
            width: "data(size)",
            height: "data(size)",
            "background-color": "#4a7cff",
            color: "#fff",
            "border-width": 0,
            padding: "8px",
          },
        },
        {
          selector: "node[nodeType='file']",
          style: {
            "background-color": "#2d6a4f",
            "font-size": "10px",
          },
        },
        {
          selector: "node[?isRoot]",
          style: {
            "background-color": "#c1440e",
            "border-width": 2,
            "border-color": "#ff8c55",
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": "#555",
            opacity: 0.6,
            "curve-style": "bezier",
            "target-arrow-shape": "none",
          },
        },
        {
          selector: ":selected",
          style: {
            "border-width": 2,
            "border-color": "#fff",
          },
        },
      ],
      layout: {
        name: "dagre",
        rankDir: "TB",
        nodeSep: 40,
        rankSep: 60,
        padding: 20,
      } as cytoscape.LayoutOptions,
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [tree]);

  // 全画面切り替え時にグラフをfitする
  useEffect(() => {
    if (cyRef.current) {
      setTimeout(() => cyRef.current?.fit(undefined, 20), 100);
    }
  }, [isFullscreen, width]);

  const panelStyle: React.CSSProperties = isFullscreen
    ? {
        position: "fixed",
        inset: 0,
        zIndex: 200,
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-primary, #1a1a1a)",
      }
    : {
        width,
        minWidth: 280,
        maxWidth: 700,
        display: "flex",
        flexDirection: "column",
        borderLeft: "1px solid var(--border, #333)",
        background: "var(--bg-primary, #1a1a1a)",
        position: "relative",
        flexShrink: 0,
      };

  return (
    <>
      {!isFullscreen && (
        <div
          className="resize-handle"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: 4,
            cursor: "ew-resize",
            zIndex: 10,
          }}
          onMouseDown={handleResizeStart}
        />
      )}
      <aside style={panelStyle}>
        {/* ヘッダー */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            borderBottom: "1px solid var(--border, #333)",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary, #eee)" }}>
            🕸 キーワードグラフ
          </span>
          <div style={{ display: "flex", gap: 4 }}>
            {status === "done" && (
              <button
                className="header-btn"
                onClick={() => setIsFullscreen((v) => !v)}
                title={isFullscreen ? "縮小" : "全画面"}
                style={{ fontSize: 13 }}
              >
                {isFullscreen ? "⊡" : "⊞"}
              </button>
            )}
          </div>
        </div>

        {/* コンテンツ */}
        <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {status === "idle" && (
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              <p style={{ fontSize: 12, color: "var(--text-secondary, #999)", margin: 0 }}>
                Vaultのファイルからキーワードを抽出し、意味的なグループに分類します。
              </p>
              {modelStatus !== "ready" ? (
                <>
                  <p style={{ fontSize: 11, color: "#e5a050", margin: 0 }}>
                    AIモデルがロードされていません。先にロードしてください。
                  </p>
                  <button
                    onClick={onLoadModel}
                    disabled={modelStatus === "loading"}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 6,
                      background: "#4a7cff",
                      color: "#fff",
                      border: "none",
                      cursor: modelStatus === "loading" ? "not-allowed" : "pointer",
                      fontSize: 13,
                      opacity: modelStatus === "loading" ? 0.6 : 1,
                    }}
                  >
                    {modelStatus === "loading" ? "ロード中..." : "モデルをロード"}
                  </button>
                </>
              ) : (
                <button
                  className="primary-btn"
                  onClick={onExtract}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 6,
                    background: "#4a7cff",
                    color: "#fff",
                    border: "none",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  キーワードを抽出
                </button>
              )}
              <button
                onClick={onLoad}
                style={{
                  padding: "8px 12px",
                  borderRadius: 6,
                  background: "transparent",
                  color: "var(--text-secondary, #999)",
                  border: "1px solid var(--border, #333)",
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                キャッシュから読み込む
              </button>
            </div>
          )}

          {status === "extracting" && (
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
              <p style={{ fontSize: 12, color: "var(--text-secondary, #999)", margin: 0 }}>
                キーワードを抽出中…
              </p>
              {progress.total > 0 && (
                <>
                  <div
                    style={{
                      height: 6,
                      borderRadius: 3,
                      background: "var(--border, #333)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        borderRadius: 3,
                        background: "#4a7cff",
                        width: `${(progress.completed / progress.total) * 100}%`,
                        transition: "width 0.3s ease",
                      }}
                    />
                  </div>
                  <p style={{ fontSize: 11, color: "var(--text-secondary, #999)", margin: 0 }}>
                    {progress.completed} / {progress.total} ファイル
                  </p>
                  {progress.currentFile && (
                    <p
                      style={{
                        fontSize: 11,
                        color: "var(--text-secondary, #777)",
                        margin: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {progress.currentFile}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {status === "building" && (
            <div style={{ padding: 16 }}>
              <p style={{ fontSize: 12, color: "var(--text-secondary, #999)", margin: 0 }}>
                グループを構築中…
              </p>
            </div>
          )}

          {status === "error" && (
            <div style={{ padding: 16 }}>
              <p style={{ fontSize: 12, color: "#e57373", margin: 0 }}>
                エラーが発生しました。
              </p>
              <button
                onClick={onExtract}
                style={{
                  marginTop: 8,
                  padding: "6px 10px",
                  borderRadius: 4,
                  background: "transparent",
                  color: "var(--text-secondary, #999)",
                  border: "1px solid var(--border, #333)",
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                再試行
              </button>
            </div>
          )}

          {status === "done" && tree && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  padding: "4px 12px",
                  fontSize: 11,
                  color: "var(--text-secondary, #777)",
                  borderBottom: "1px solid var(--border, #333)",
                  flexShrink: 0,
                }}
              >
                {tree.total_files} ファイル · {tree.root_ids.length} トップグループ
              </div>
              <div
                ref={cyContainerRef}
                style={{ flex: 1, minHeight: 0, background: "var(--bg-secondary, #111)" }}
              />
              <div
                style={{
                  padding: "4px 12px",
                  fontSize: 10,
                  color: "var(--text-secondary, #555)",
                  borderTop: "1px solid var(--border, #333)",
                  flexShrink: 0,
                }}
              >
                <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#c1440e", marginRight: 4 }} />
                トップグループ
                <span style={{ marginLeft: 12, display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#4a7cff", marginRight: 4 }} />
                中間グループ
                <span style={{ marginLeft: 12, display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#2d6a4f", marginRight: 4 }} />
                ファイル
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
