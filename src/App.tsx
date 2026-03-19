import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { FileTree } from "./components/FileTree";
import { EditorPane, type PaneState } from "./components/EditorPane";
import { MarginPanel } from "./components/MarginPanel";
import { GitPanel } from "./components/GitPanel";
import { NotificationContainer } from "./components/NotificationContainer";
import { AiChatPanel } from "./components/AiChatPanel";
import { FileDropZone } from "./components/FileDropZone";
import { Controls } from "./components/Controls";
import { NetworkGraph } from "./components/NetworkGraph";
import { useVault } from "./hooks/useVault";
import { useAppMenu } from "./hooks/useAppMenu";
import { useGit } from "./hooks/useGit";
import { useAI } from "./hooks/useAI";
import { isViewableFile } from "./components/FileViewer";
import type { EditorTab, GraphData, MarginAnnotation } from "./types";
import "./App.css";

const AUTO_SAVE_DELAY = 1000;
let tabCounter = 0;
const newTabId = () => `tab-${++tabCounter}`;
const EMPTY_PANE: PaneState = { tabs: [], activeId: null };

function App() {
  const { files, listFiles, openFile, saveFile, createFile, createDir, deleteFile, getMarginAnnotations, getBacklinks } = useVault();

  const [leftPane, setLeftPane] = useState<PaneState>(EMPTY_PANE);
  const [rightPane, setRightPane] = useState<PaneState>(EMPTY_PANE);
  const [splitOpen, setSplitOpen] = useState(false);
  const [activePaneId, setActivePaneId] = useState<"left" | "right">("left");

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [marginOpen, setMarginOpen] = useState(true);
  const [gitOpen, setGitOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  const [vaultName, setVaultName] = useState("");
  const [vaultPath, setVaultPath] = useState("");

  const { modelStatus, messages, isGenerating, loadModel, generateText, clearMessages } = useAI();
  const { status: gitStatus, commits: gitCommits, refresh: refreshGit, stage: gitStage, unstage: gitUnstage, commit: gitCommit, initRepo: gitInit } = useGit();
  const [folderExpandSignal, setFolderExpandSignal] = useState<boolean | null>(null);

  // ---- graph panel state ------------------------------------------------------
  const [graphPaths, setGraphPaths] = useState<string[]>([]);
  const [graphThreshold, setGraphThreshold] = useState(0.7);
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [graphProgress, setGraphProgress] = useState<{ current: number; total: number; file: string; step: string } | null>(null);
  const [graphPanelWidth, setGraphPanelWidth] = useState(420);
  const graphPanelWidthRef = useRef(420);

  // グラフパネル: Vault パスをデフォルト解析ディレクトリに設定
  useEffect(() => {
    if (graphOpen && graphPaths.length === 0 && vaultPath) {
      setGraphPaths([vaultPath]);
    }
  }, [graphOpen, vaultPath]);

  // グラフパネル: リサイズドラッグ
  const handleGraphResizeMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = graphPanelWidthRef.current;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      const newWidth = Math.max(300, Math.min(800, startWidth + delta));
      graphPanelWidthRef.current = newWidth;
      setGraphPanelWidth(newWidth);
    };
    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }, []);

  // グラフ解析実行（進捗イベントを購読）
  const runAnalysis = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return;
    setGraphLoading(true);
    setGraphError(null);
    setGraphProgress(null);

    const unlisten = await listen<{ current: number; total: number; file: string; step: string }>(
      "graph:progress",
      (e) => setGraphProgress(e.payload),
    );

    try {
      const result = await invoke<GraphData>("analyze_files", { paths, threshold: graphThreshold });
      setGraphData(result);
    } catch (e) {
      setGraphData(null);
      setGraphError(String(e));
    } finally {
      unlisten();
      setGraphProgress(null);
      setGraphLoading(false);
    }
  }, [graphThreshold]);

  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contradictionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activePaneIdRef = useRef<"left" | "right">("left");
  activePaneIdRef.current = activePaneId;

  // ---- helpers ----------------------------------------------------------------

  const setPane = useCallback((id: "left" | "right", fn: (p: PaneState) => PaneState) => {
    if (id === "left") setLeftPane(fn);
    else setRightPane(fn);
  }, []);

  const getPane = useCallback((id: "left" | "right") =>
    id === "left" ? leftPane : rightPane,
  [leftPane, rightPane]);

  const activeTab = useMemo(() => {
    const p = activePaneId === "left" ? leftPane : rightPane;
    return p.tabs.find((t) => t.id === p.activeId) ?? null;
  }, [activePaneId, leftPane, rightPane]);

  // ---- initial load -----------------------------------------------------------

  useEffect(() => {
    listFiles();
    invoke<{ vault: { path: string } }>("get_config").then((cfg) => {
      const p = cfg.vault.path.replace(/\/$/, "");
      setVaultPath(p);
      setVaultName(p.split("/").pop() ?? p);
    });
    refreshGit();
  }, [listFiles]);

  useEffect(() => {
    const u = listen("vault:changed", () => { listFiles(); refreshGit(); });
    return () => { u.then((f) => f()); };
  }, [listFiles, refreshGit]);

  // ---- open file in pane ------------------------------------------------------

  const openFileInPane = useCallback(async (path: string, paneId: "left" | "right") => {
    const pane = paneId === "left" ? leftPane : rightPane;
    const existing = pane.tabs.find((t) => t.path === path && t.tabType === "file");
    if (existing) {
      setPane(paneId, (p) => ({ ...p, activeId: existing.id }));
      setActivePaneId(paneId);
      return;
    }

    if (isViewableFile(path)) {
      const id = newTabId();
      setPane(paneId, (p) => ({
        tabs: [...p.tabs, { id, path, tabType: "file", content: "", savedContent: "", isDirty: false, annotations: [], backlinks: [] }],
        activeId: id,
      }));
      setActivePaneId(paneId);
      return;
    }

    const note = await openFile(path);
    if (!note) return;
    const [annots, bls] = await Promise.all([getMarginAnnotations(path), getBacklinks(path)]);
    const id = newTabId();
    setPane(paneId, (p) => ({
      tabs: [...p.tabs, { id, path, tabType: "file", content: note.content, savedContent: note.content, isDirty: false, annotations: annots, backlinks: bls }],
      activeId: id,
    }));
    setActivePaneId(paneId);
  }, [leftPane, rightPane, openFile, getMarginAnnotations, getBacklinks, setPane]);

  const handleSelectFile = useCallback((path: string) =>
    openFileInPane(path, activePaneIdRef.current),
  [openFileInPane]);

  // グラフパネル: ノードクリックでエディタに開く
  const handleGraphNodeClick = useCallback((nodeId: string) => {
    openFileInPane(nodeId, activePaneIdRef.current);
  }, [openFileInPane]);

  // ---- diff / commit tabs -----------------------------------------------------

  const openSpecialTab = useCallback((tab: Omit<EditorTab, "id">, paneId: "left" | "right") => {
    const pane = paneId === "left" ? leftPane : rightPane;
    const existing = pane.tabs.find((t) => t.tabType === tab.tabType && t.path === tab.path);
    if (existing) {
      setPane(paneId, (p) => ({ ...p, activeId: existing.id }));
      setActivePaneId(paneId);
      return;
    }
    const id = newTabId();
    setPane(paneId, (p) => ({
      tabs: [...p.tabs, { ...tab, id }],
      activeId: id,
    }));
    setActivePaneId(paneId);
  }, [leftPane, rightPane, setPane]);

  const handleOpenDiff = useCallback((path: string, rawDiff: string) => {
    openSpecialTab({ path, tabType: "diff", content: "", savedContent: "", isDirty: false, rawDiff, annotations: [], backlinks: [] }, activePaneIdRef.current);
  }, [openSpecialTab]);

  const handleOpenCommit = useCallback((hash: string, rawDiff: string) => {
    openSpecialTab({ path: `commit:${hash}`, tabType: "commit", content: "", savedContent: "", isDirty: false, rawDiff, annotations: [], backlinks: [] }, activePaneIdRef.current);
  }, [openSpecialTab]);

  // ---- close tab --------------------------------------------------------------

  const closeTabInPane = useCallback(async (tabId: string, paneId: "left" | "right") => {
    const tab = getPane(paneId).tabs.find((t) => t.id === tabId);
    if (tab?.isDirty && tab.tabType === "file") await saveFile(tab.path, tab.content);
    setPane(paneId, (prev) => {
      const next = prev.tabs.filter((t) => t.id !== tabId);
      let newActiveId = prev.activeId;
      if (prev.activeId === tabId) {
        const idx = prev.tabs.findIndex((t) => t.id === tabId);
        newActiveId = next[Math.min(idx, next.length - 1)]?.id ?? null;
      }
      if (paneId === "right" && next.length === 0) setSplitOpen(false);
      return { tabs: next, activeId: newActiveId };
    });
  }, [getPane, saveFile, setPane]);

  // ---- split (open in other pane) ---------------------------------------------

  const handleSplitTab = useCallback((tabId: string, fromPaneId: "left" | "right") => {
    const toPaneId: "left" | "right" = fromPaneId === "left" ? "right" : "left";
    const tab = getPane(fromPaneId).tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.tabType === "file") {
      openFileInPane(tab.path, toPaneId);
    } else {
      openSpecialTab({ ...tab }, toPaneId);
    }
    setSplitOpen(true);
  }, [getPane, openFileInPane, openSpecialTab]);

  // ---- editor change (auto-save) ----------------------------------------------

  const handleEditorChange = useCallback((value: string, paneId: "left" | "right") => {
    const setPaneLocal = paneId === "left" ? setLeftPane : setRightPane;
    setPaneLocal((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) =>
        t.id === prev.activeId ? { ...t, content: value, isDirty: value !== t.savedContent } : t
      ),
    }));

    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      setPaneLocal((prev) => {
        const tab = prev.tabs.find((t) => t.id === prev.activeId);
        if (!tab || tab.tabType !== "file") return prev;
        saveFile(tab.path, tab.content).then(async () => {
          const annots = await getMarginAnnotations(tab.path);
          refreshGit();
          setPaneLocal((cur) => ({
            ...cur,
            tabs: cur.tabs.map((t) =>
              t.id === tab.id ? { ...t, savedContent: t.content, isDirty: false, annotations: annots } : t
            ),
          }));
          if (contradictionTimer.current) clearTimeout(contradictionTimer.current);
          contradictionTimer.current = setTimeout(async () => {
            const cs = await invoke<MarginAnnotation[]>("detect_contradictions", { path: tab.path }).catch(() => []);
            if (cs.length > 0) {
              setPaneLocal((cur) => ({
                ...cur,
                tabs: cur.tabs.map((t) =>
                  t.id === tab.id ? { ...t, annotations: [...t.annotations.filter((a) => a.annotation_type !== "contradiction"), ...cs] } : t
                ),
              }));
            }
          }, 2000);
        });
        return prev;
      });
    }, AUTO_SAVE_DELAY);
  }, [saveFile, getMarginAnnotations, refreshGit]);

  // ---- file tree operations ---------------------------------------------------

  const handleCreate = useCallback(async (name: string) => { await createFile(name); await listFiles(); }, [createFile, listFiles]);
  const handleCreateDir = useCallback(async (name: string) => { await createDir(name); await listFiles(); }, [createDir, listFiles]);
  const handleDelete = useCallback(async (path: string) => {
    await deleteFile(path);
    for (const paneId of ["left", "right"] as const) {
      const tab = getPane(paneId).tabs.find((t) => t.path === path);
      if (tab) await closeTabInPane(tab.id, paneId);
    }
  }, [deleteFile, getPane, closeTabInPane]);

  const handleOpenNote = useCallback((path: string) => handleSelectFile(path), [handleSelectFile]);

  // ---- vault change -----------------------------------------------------------

  const resetVault = useCallback(async (dir: string) => {
    const currentConfig = await invoke<Record<string, unknown>>("get_config");
    const vault = currentConfig.vault as Record<string, unknown>;
    await invoke("update_config", { config: { ...currentConfig, vault: { ...vault, path: dir } } });
    setLeftPane(EMPTY_PANE);
    setRightPane(EMPTY_PANE);
    setSplitOpen(false);
    const p = dir.replace(/\/$/, "");
    setVaultPath(p);
    setVaultName(p.split("/").pop() ?? p);
    await listFiles();
  }, [listFiles]);

  useAppMenu({
    onOpenVault: async () => {
      const s = await open({ directory: true, multiple: false });
      if (s) await resetVault(typeof s === "string" ? s : s[0]);
    },
    onOpenFolder: async () => {
      const s = await open({ directory: true, multiple: false });
      if (s) await resetVault(typeof s === "string" ? s : s[0]);
    },
    onCloseFolder: () => { setFolderExpandSignal(false); setTimeout(() => setFolderExpandSignal(null), 0); },
    onNewNote: () => window.dispatchEvent(new CustomEvent("nomos:new-note")),
  });

  const showRight = splitOpen && rightPane.tabs.length > 0;
  const showGraph = graphOpen;

  const currentDir = useMemo(() => {
    if (!activeTab || activeTab.tabType !== "file") return null;
    const p = activeTab.path;
    const full = p.startsWith("/") || p.startsWith("~") ? p : `${vaultPath}/${p}`;
    // dirname（末尾がファイル前提）
    const dir = full.replace(/\/[^/]*$/, "");
    return dir.length > 0 ? dir : null;
  }, [activeTab, vaultPath]);

  return (
    <div className="app">
      <NotificationContainer />
      <header className="app-header">
        <div className="app-header-left">
          <button className="header-btn" onClick={() => setSidebarOpen((v) => !v)} title="サイドバー">☰</button>
          <span className="app-title">Nomos</span>
        </div>
        <div className="app-header-right">
          {activeTab?.isDirty && <span className="save-indicator">未保存</span>}
          <button className={`header-btn ${splitOpen ? "active" : ""}`} onClick={() => setSplitOpen((v) => !v)} title="分割表示">◫</button>
          <button className={`header-btn ${gitOpen ? "active" : ""}`} onClick={() => setGitOpen((v) => !v)} title="Git">⎇</button>
          <button className={`header-btn ${aiOpen ? "active" : ""}`} onClick={() => setAiOpen((v) => !v)} title="AI Chat">✦</button>
          <button className={`header-btn ${graphOpen ? "active" : ""}`} onClick={() => setGraphOpen((v) => !v)} title="Graph">⌁</button>
          <button className="header-btn" onClick={() => setMarginOpen((v) => !v)} title="Judgement Brain">◧</button>
        </div>
      </header>

      <div className="app-body">
        {sidebarOpen && (
          <FileTree
            files={files}
            selectedPath={activeTab?.tabType === "file" ? activeTab.path : null}
            forceExpanded={folderExpandSignal}
            vaultName={vaultName}
            vaultPath={vaultPath}
            gitFiles={gitStatus.files}
            onSelect={handleSelectFile}
            onCreate={handleCreate}
            onCreateDir={handleCreateDir}
            onDelete={handleDelete}
          />
        )}

        <main className="editor-main">
          <EditorPane
            pane={leftPane}
            isActive={activePaneId === "left"}
            onFocus={() => setActivePaneId("left")}
            onSwitch={(id) => setLeftPane((p) => ({ ...p, activeId: id }))}
            onClose={(id) => closeTabInPane(id, "left")}
            onSplit={(id) => handleSplitTab(id, "left")}
            onEditorChange={(v) => handleEditorChange(v, "left")}
            onNavigate={handleOpenNote}
          />
          {showRight && (
            <>
              <div className="pane-divider" />
              <EditorPane
                pane={rightPane}
                isActive={activePaneId === "right"}
                onFocus={() => setActivePaneId("right")}
                onSwitch={(id) => setRightPane((p) => ({ ...p, activeId: id }))}
                onClose={(id) => closeTabInPane(id, "right")}
                onSplit={(id) => handleSplitTab(id, "right")}
                onEditorChange={(v) => handleEditorChange(v, "right")}
                onNavigate={handleOpenNote}
              />
            </>
          )}
        </main>

        {gitOpen && (
          <GitPanel
            status={gitStatus}
            commits={gitCommits}
            onRefresh={refreshGit}
            onStage={gitStage}
            onUnstage={gitUnstage}
            onCommit={gitCommit}
            onInit={gitInit}
            onOpenDiff={handleOpenDiff}
            onOpenCommit={handleOpenCommit}
          />
        )}
        {aiOpen && (
          <AiChatPanel
            modelStatus={modelStatus}
            messages={messages}
            isGenerating={isGenerating}
            onLoadModel={loadModel}
            onGenerate={generateText}
            onClear={clearMessages}
          />
        )}
        {showGraph && (
          <div
            style={{
              width: graphPanelWidth,
              flexShrink: 0,
              borderLeft: "1px solid var(--border)",
              background: "var(--bg-secondary)",
              display: "flex",
              flexDirection: "column",
              height: "100%",
              overflow: "hidden",
              position: "relative",
            }}
          >
            {/* リサイズハンドル */}
            <div
              onMouseDown={handleGraphResizeMouseDown}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: 4,
                height: "100%",
                cursor: "ew-resize",
                zIndex: 10,
                background: "transparent",
              }}
              title="ドラッグでパネル幅を調整"
            />
            <div
              style={{
                height: 40,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 12px",
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div style={{ fontSize: 13, opacity: 0.9 }}>類似グラフ</div>
              <button className="header-btn" onClick={() => { setGraphPaths(vaultPath ? [vaultPath] : []); setGraphData(null); setGraphError(null); }} title="クリア">
                ⟲
              </button>
            </div>
            <div style={{ padding: 12, display: "grid", gap: 12, overflow: "auto" }}>
              <FileDropZone paths={graphPaths} onChange={(p) => { setGraphPaths(p); setGraphError(null); }} />
              {currentDir && currentDir !== vaultPath && (
                <button
                  className="header-btn"
                  onClick={() => { setGraphPaths([currentDir]); runAnalysis([currentDir]); }}
                  disabled={graphLoading}
                  title="現在表示しているノートのあるフォルダを再帰的に解析"
                >
                  現在のディレクトリで解析
                </button>
              )}
              <Controls
                threshold={graphThreshold}
                onThresholdChange={setGraphThreshold}
                loading={graphLoading}
                disabled={graphPaths.length === 0}
                onAnalyze={() => runAnalysis(graphPaths)}
              />
              {/* 進捗表示 */}
              {graphLoading && (
                <div style={{ display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, opacity: 0.85 }}>
                    <span>{graphProgress?.step ?? "準備中..."}</span>
                    {graphProgress && graphProgress.total > 0 && (
                      <span>{graphProgress.current} / {graphProgress.total}</span>
                    )}
                  </div>
                  <div style={{ height: 4, background: "var(--border)", borderRadius: 2, overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        background: "var(--accent, #7F77DD)",
                        borderRadius: 2,
                        width: graphProgress && graphProgress.total > 0
                          ? `${(graphProgress.current / graphProgress.total) * 100}%`
                          : "0%",
                        transition: "width 0.15s ease",
                      }}
                    />
                  </div>
                  {graphProgress?.file && (
                    <div style={{ fontSize: 11, opacity: 0.6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {graphProgress.file}
                    </div>
                  )}
                </div>
              )}
              {graphError && (
                <div style={{ fontSize: 12, color: "var(--danger)", whiteSpace: "pre-wrap" }}>
                  {graphError}
                </div>
              )}
              {graphData && (
                <NetworkGraph
                  data={graphData}
                  onNodeClick={handleGraphNodeClick}
                />
              )}
            </div>
          </div>
        )}
        {marginOpen && (
          <MarginPanel
            annotations={activeTab?.annotations ?? []}
            backlinks={activeTab?.backlinks ?? []}
            onOpenNote={handleOpenNote}
          />
        )}
      </div>
    </div>
  );
}

export default App;
