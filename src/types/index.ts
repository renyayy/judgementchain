export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  children?: FileEntry[];
}

export interface NoteContent {
  content: string;
  path: string;
}

export interface MarginAnnotation {
  id: string;
  annotation_type: string;
  icon: string;
  title: string;
  content: string;
  link?: string;
}

export interface Backlink {
  source: string;
  text: string;
}

export interface Config {
  vault?: {
    path: string;
  };
  git?: {
    enabled: boolean;
  };
}

// ─── キーワードグラフ ──────────────────────────────────────────────────────────

export interface KeywordProgress {
  current_file: string;
  completed: number;
  total: number;
  keywords: string[];
}

export interface KeywordExtractionDone {
  total_extracted: number;
  total_skipped: number;
}

export type GraphNodeType = "file" | "group";

export interface GraphNode {
  id: string;
  node_type: GraphNodeType;
  label: string;
  keywords: string[];
  children: string[];
  file_path?: string;
  merge_level: number;
}

export interface GroupingTree {
  nodes: GraphNode[];
  root_ids: string[];
  total_files: number;
  built_at: number;
}

export type EditorTabType = "file" | "diff" | "commit";

export interface EditorTab {
  id: string;
  path: string;
  tabType: EditorTabType;
  content: string;
  savedContent: string;
  isDirty: boolean;
  rawDiff?: string;
  annotations: MarginAnnotation[];
  backlinks: Backlink[];
}

export interface GitFileStatus {
  path: string;
  status: string; // M, A, D, ?, R
  staged: boolean;
}

export interface GitStatus {
  is_repo: boolean;
  branch: string;
  files: GitFileStatus[];
}

export interface GitCommit {
  hash: string;
  short_hash: string;
  parents: string[];
  message: string;
  timestamp: number;
  refs: string;
}
