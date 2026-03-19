interface Props {
  threshold: number;
  onThresholdChange: (v: number) => void;
  disabled?: boolean;
  loading?: boolean;
  onAnalyze: () => void;
}

export function Controls({ threshold, onThresholdChange, disabled, loading, onAnalyze }: Props) {
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <label style={{ display: "grid", gap: 6, fontSize: 12, opacity: 0.9 }}>
        閾値: {threshold.toFixed(2)}
        <input
          type="range"
          min={0.5}
          max={0.95}
          step={0.01}
          value={threshold}
          onChange={(e) => onThresholdChange(Number(e.target.value))}
        />
      </label>
      <button className="header-btn" onClick={onAnalyze} disabled={disabled || loading}>
        {loading ? "解析中..." : "解析"}
      </button>
    </div>
  );
}

