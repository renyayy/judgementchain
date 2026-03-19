import { useEffect, useRef, useState } from "react";
import cytoscape, { type Core } from "cytoscape";
import type { GraphData, GraphNodeData, GraphEdgeData } from "../types";

interface ClusterInfo {
  id: number;
  label: string;
  color: string;
  x: number;
  y: number;
}

interface TooltipState {
  x: number;
  y: number;
  label: string;
}

const CLUSTER_COLORS = [
  "#7F77DD", "#EF9F27", "#5DCAA5", "#E06C75", "#61AFEF",
  "#C678DD", "#98C379", "#E5C07B", "#56B6C2", "#D19A66",
];

function findClusters(nodes: GraphNodeData[], edges: GraphEdgeData[]): Map<string, number> {
  const clusterMap = new Map<string, number>();
  const visited = new Set<string>();
  const adj = new Map<string, string[]>();

  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    adj.get(e.source)?.push(e.target);
    adj.get(e.target)?.push(e.source);
  }

  let clusterId = 0;
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const queue = [n.id];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      clusterMap.set(curr, clusterId);
      for (const neighbor of adj.get(curr) ?? []) {
        if (!visited.has(neighbor)) queue.push(neighbor);
      }
    }
    clusterId++;
  }

  return clusterMap;
}

const MIN_CLUSTER_LABEL_SIZE = 5;

function getGenreLabel(
  nodeIds: string[],
  nodeMap: Map<string, GraphNodeData>,
): string {
  // クラスタ内の全ノードのキーワードを集計
  const kwCount = new Map<string, number>();
  for (const id of nodeIds) {
    for (const kw of nodeMap.get(id)?.keywords ?? []) {
      kwCount.set(kw, (kwCount.get(kw) ?? 0) + 1);
    }
  }

  if (kwCount.size === 0) return "関連ドキュメント群";

  // 出現頻度上位のキーワードを最大2つ並べる
  const top = [...kwCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([w]) => w);

  return top.join(" · ");
}

interface Props {
  data: GraphData;
  onNodeClick?: (nodeId: string) => void;
}

export function NetworkGraph({ data, onNodeClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const onNodeClickRef = useRef(onNodeClick);
  onNodeClickRef.current = onNodeClick;

  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [clusterLabels, setClusterLabels] = useState<ClusterInfo[]>([]);

  useEffect(() => {
    if (!containerRef.current) return;

    const edges = data.edges ?? [];
    const nodes = data.nodes ?? [];
    const nodeCount = nodes.length;

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    // 連結成分によるクラスタリング
    const clusterMap = findClusters(nodes, edges);
    const clusterGroups = new Map<number, string[]>();
    for (const [nodeId, clusterId] of clusterMap) {
      const group = clusterGroups.get(clusterId) ?? [];
      group.push(nodeId);
      clusterGroups.set(clusterId, group);
    }

    const degreeById = new Map<string, number>();
    for (const e of edges) {
      degreeById.set(e.source, (degreeById.get(e.source) ?? 0) + 1);
      degreeById.set(e.target, (degreeById.get(e.target) ?? 0) + 1);
    }

    const topByDegree = [...degreeById.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => id);
    const labelById = new Set<string>(
      nodeCount > 30
        ? topByDegree.filter(Boolean).concat(
            [...degreeById.entries()]
              .filter(([, deg]) => deg >= 3)
              .map(([id]) => id),
          )
        : nodes.map((n) => n.id),
    );

    const baseFont = nodeCount > 60 ? 8 : nodeCount > 30 ? 9 : 11;
    const nodeSize = nodeCount > 60 ? 26 : nodeCount > 30 ? 30 : 34;
    const edgeOpacity = edges.length > 250 ? 0.35 : 0.65;

    const minSim = edges.length > 0 ? Math.min(...edges.map((e) => e.similarity)) : 0;
    const maxSim = edges.length > 0 ? Math.max(...edges.map((e) => e.similarity)) : 1;
    const scale = (v: number) => (maxSim === minSim ? 3 : 1 + ((v - minSim) / (maxSim - minSim)) * 7);

    cyRef.current?.destroy();
    cyRef.current = cytoscape({
      container: containerRef.current,
      elements: [
        ...nodes.map((n) => ({
          data: {
            id: n.id,
            label: labelById.has(n.id) ? n.label : "",
            fullLabel: n.label,
            fullPath: n.id,
            clusterColor: CLUSTER_COLORS[(clusterMap.get(n.id) ?? 0) % CLUSTER_COLORS.length],
          },
        })),
        ...edges.map((e) => ({
          data: { source: e.source, target: e.target, similarity: e.similarity, width: scale(e.similarity) },
        })),
      ],
      layout: {
        name: "cose",
        animate: true,
        animationDuration: 500,
        nodeRepulsion: () => (nodeCount > 40 ? 25000 : nodeCount > 20 ? 16000 : 8000),
        idealEdgeLength: () => (nodeCount > 40 ? 140 : nodeCount > 20 ? 110 : 90),
        gravity: 1,
      },
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-wrap": "wrap",
            "text-max-width": "80px",
            "font-size": `${baseFont}px`,
            color: "#e6e8ee",
            "background-color": "data(clusterColor)",
            "border-width": 2,
            "border-color": "data(clusterColor)",
            "border-opacity": 0.5,
            width: nodeSize,
            height: nodeSize,
          },
        },
        {
          selector: "node:selected",
          style: {
            "background-color": "#ffffff",
            "border-color": "#ffffff",
            "border-width": 3,
          },
        },
        {
          selector: "node:active",
          style: {
            "overlay-opacity": 0.15,
          },
        },
        {
          selector: "edge",
          style: {
            width: "data(width)",
            "line-color": "#5DCAA5",
            "curve-style": "bezier",
            opacity: edgeOpacity,
          },
        },
        {
          selector: "edge:selected",
          style: {
            "line-color": "#1D9E75",
            opacity: 1,
          },
        },
      ],
    });

    const cy = cyRef.current;

    // クラスタラベルのモデル空間座標（pan/zoom 変化時に再計算）
    const clusterCentroids = new Map<number, { x: number; y: number; label: string; color: string }>();

    const refreshClusterLabels = () => {
      const pan = cy.pan();
      const zoom = cy.zoom();
      const labels: ClusterInfo[] = [];
      for (const [id, c] of clusterCentroids) {
        labels.push({
          id,
          label: c.label,
          color: c.color,
          x: c.x * zoom + pan.x,
          y: c.y * zoom + pan.y,
        });
      }
      setClusterLabels(labels);
    };

    cy.on("layoutstop", () => {
      clusterCentroids.clear();
      for (const [clusterId, nodeIds] of clusterGroups) {
        // 5件未満のクラスタはラベル表示しない
        if (nodeIds.length < MIN_CLUSTER_LABEL_SIZE) continue;

        const positions = nodeIds
          .map((id) => cy.getElementById(id).position())
          .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
        if (positions.length === 0) continue;

        const mx = positions.reduce((s, p) => s + p.x, 0) / positions.length;
        const my = positions.reduce((s, p) => s + p.y, 0) / positions.length;

        clusterCentroids.set(clusterId, {
          x: mx,
          y: my,
          label: getGenreLabel(nodeIds, nodeMap),
          color: CLUSTER_COLORS[clusterId % CLUSTER_COLORS.length],
        });
      }
      refreshClusterLabels();
    });

    cy.on("pan zoom", refreshClusterLabels);

    // ホバー: ファイルパスをツールチップ表示
    cy.on("mouseover", "node", (e) => {
      const node = e.target;
      const renderedPos = node.renderedPosition();
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      setTooltip({
        x: rect.left + renderedPos.x,
        y: rect.top + renderedPos.y - 52,
        label: (node.data("fullPath") as string) ?? (node.data("fullLabel") as string),
      });
    });

    cy.on("mousemove", "node", (e) => {
      const node = e.target;
      const renderedPos = node.renderedPosition();
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      setTooltip((prev) =>
        prev
          ? {
              ...prev,
              x: rect.left + renderedPos.x,
              y: rect.top + renderedPos.y - 52,
            }
          : null,
      );
    });

    cy.on("mouseout", "node", () => setTooltip(null));

    // クリック: エディタでファイルを開く
    cy.on("tap", "node", (e) => {
      onNodeClickRef.current?.(e.target.id() as string);
    });

    cy.fit(undefined, 60);

    return () => {
      cy.destroy();
      cyRef.current = null;
      setTooltip(null);
      setClusterLabels([]);
    };
  }, [data]);

  return (
    <div style={{ position: "relative" }}>
      <div
        ref={containerRef}
        style={{
          width: "100%",
          height: 520,
          borderRadius: 10,
          border: "1px solid var(--border)",
          background: "#12131a",
        }}
      />
      {/* クラスタラベルオーバーレイ */}
      {clusterLabels.map((cl) => (
        <div
          key={cl.id}
          style={{
            position: "absolute",
            left: cl.x,
            top: cl.y,
            transform: "translate(-50%, -50%)",
            background: `${cl.color}18`,
            border: `1px solid ${cl.color}55`,
            borderRadius: 6,
            padding: "2px 8px",
            fontSize: 10,
            color: cl.color,
            pointerEvents: "none",
            whiteSpace: "nowrap",
            userSelect: "none",
          }}
        >
          {cl.label}
        </div>
      ))}
      {/* ホバーツールチップ */}
      {tooltip && (
        <div
          style={{
            position: "fixed",
            left: tooltip.x,
            top: tooltip.y,
            transform: "translateX(-50%)",
            background: "#1e2030ee",
            border: "1px solid var(--border)",
            borderRadius: 6,
            padding: "4px 10px",
            fontSize: 11,
            color: "#e6e8ee",
            pointerEvents: "none",
            zIndex: 9999,
            maxWidth: 420,
            wordBreak: "break-all",
          }}
        >
          {tooltip.label}
        </div>
      )}
    </div>
  );
}
