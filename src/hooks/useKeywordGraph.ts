import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { notify } from "../lib/notifications";
import type { KeywordProgress, KeywordExtractionDone, GroupingTree } from "../types";

export type ExtractionStatus = "idle" | "extracting" | "building" | "done" | "error";

export interface ProgressState {
  completed: number;
  total: number;
  currentFile: string;
}

export function useKeywordGraph(vaultPath: string, onDone?: () => void) {
  const [status, setStatus] = useState<ExtractionStatus>("idle");
  const [progress, setProgress] = useState<ProgressState>({
    completed: 0,
    total: 0,
    currentFile: "",
  });
  const [tree, setTree] = useState<GroupingTree | null>(null);
  const unlistenProgress = useRef<UnlistenFn | null>(null);
  const unlistenDone = useRef<UnlistenFn | null>(null);

  // イベントリスナーをマウント時に登録
  useEffect(() => {
    let cleanup = false;

    listen<KeywordProgress>("keyword-progress", (e) => {
      if (cleanup) return;
      setProgress({
        completed: e.payload.completed,
        total: e.payload.total,
        currentFile: e.payload.current_file,
      });
    }).then((fn) => {
      if (cleanup) fn();
      else unlistenProgress.current = fn;
    });

    listen<KeywordExtractionDone>("keyword-extraction-done", (_e) => {
      if (cleanup) return;
      setStatus("building");
      // 抽出完了後、自動的にグルーピングツリーを取得
      invoke<GroupingTree>("get_grouping_tree", { vaultPath })
        .then((result) => {
          if (!cleanup) {
            setTree(result);
            setStatus("done");
            onDone?.();
          }
        })
        .catch((e) => {
          if (!cleanup) {
            console.error("get_grouping_tree error:", e);
            notify(`グループ構築に失敗しました: ${e}`, "error");
            setStatus("error");
          }
        });
    }).then((fn) => {
      if (cleanup) fn();
      else unlistenDone.current = fn;
    });

    return () => {
      cleanup = true;
      unlistenProgress.current?.();
      unlistenDone.current?.();
    };
  }, [vaultPath]);

  const extractKeywords = useCallback(async () => {
    if (status === "extracting" || status === "building") return;
    setStatus("extracting");
    setProgress({ completed: 0, total: 0, currentFile: "" });
    setTree(null);
    try {
      await invoke("extract_keywords", { vaultPath });
    } catch (e) {
      console.error("extract_keywords error:", e);
      notify(`キーワード抽出に失敗しました: ${e}`, "error");
      setStatus("error");
    }
  }, [status, vaultPath]);

  const loadExistingTree = useCallback(async () => {
    if (status === "extracting" || status === "building") return;
    setStatus("building");
    try {
      const result = await invoke<GroupingTree>("get_grouping_tree", { vaultPath });
      setTree(result);
      setStatus("done");
    } catch (e) {
      console.error("get_grouping_tree error:", e);
      notify(`グラフの読み込みに失敗しました: ${e}`, "error");
      setStatus("idle");
    }
  }, [status, vaultPath]);

  return {
    status,
    progress,
    tree,
    extractKeywords,
    loadExistingTree,
  };
}
