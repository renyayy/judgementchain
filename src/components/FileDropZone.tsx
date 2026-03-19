import { open } from "@tauri-apps/plugin-dialog";
import { useCallback, type DragEvent } from "react";

interface Props {
  paths: string[];
  onChange: (paths: string[]) => void;
}

export function FileDropZone({ paths, onChange }: Props) {
  const pickFiles = useCallback(async () => {
    const selected = await open({
      multiple: true,
      filters: [{ name: "対応ファイル", extensions: ["txt", "md", "pdf", "py", "rs", "ts", "js"] }],
    });
    if (!selected) return;
    onChange(Array.isArray(selected) ? selected : [selected]);
  }, [onChange]);

  const pickFolder = useCallback(async () => {
    const selected = await open({ directory: true, multiple: false });
    if (!selected) return;
    onChange([typeof selected === "string" ? selected : selected[0]]);
  }, [onChange]);

  const onDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files);
      const dropped = files
        .map((f) => (f as unknown as { path?: string }).path)
        .filter((p): p is string => typeof p === "string" && p.length > 0);
      if (dropped.length > 0) onChange(dropped);
    },
    [onChange],
  );

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      style={{
        border: "1px dashed var(--border)",
        borderRadius: 10,
        padding: 12,
        background: "var(--bg-secondary)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontSize: 13, opacity: 0.9 }}>ファイル選択 / ドロップ</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="header-btn" onClick={pickFiles} title="ファイルを選択">
            ファイル
          </button>
          <button className="header-btn" onClick={pickFolder} title="フォルダを選択（再帰解析）">
            フォルダ
          </button>
        </div>
      </div>
      <div style={{ marginTop: 8, fontSize: 12, opacity: 0.8 }}>
        {paths.length === 0 ? "未選択" : `${paths.length} 件`}
      </div>
    </div>
  );
}

