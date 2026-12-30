"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

interface AiSettings {
  similarity_threshold: number;
  autoconfirm_threshold: number;
  updated_at: string | null;
}

interface AiStats {
  total_with_candidates: number;
  confirmed_matches: number;
  match_rate: number | null;
  avg_top_similarity: number | null;
  period_days: number;
}

function SliderRow({
  label, hint, value, min, max, step, onChange,
}: {
  label: string; hint: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>{label}</span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 14, color: "var(--moss)", fontWeight: 600 }}>
          {value.toFixed(2)}
        </span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", accentColor: "var(--moss)" }}
      />
      <p style={{ fontFamily: "var(--font-body)", fontSize: 11, color: "var(--ink-soft)", marginTop: 4 }}>{hint}</p>
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ flex: 1, padding: "14px 12px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", boxShadow: "var(--shadow-sm)", textAlign: "center" }}>
      <p style={{ fontFamily: "var(--font-mono)", fontSize: 22, color: "var(--moss)", lineHeight: 1, marginBottom: 4 }}>{value}</p>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 11, color: "var(--ink-soft)" }}>{label}</p>
      {sub && <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginTop: 2, opacity: 0.7 }}>{sub}</p>}
    </div>
  );
}

export default function OrgAiSettingsPage() {
  const [settings, setSettings] = useState<AiSettings>({ similarity_threshold: 0.72, autoconfirm_threshold: 0.90, updated_at: null });
  const [stats, setStats] = useState<AiStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [localSim, setLocalSim] = useState(0.72);
  const [localAuto, setLocalAuto] = useState(0.90);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/org/ai-settings");
        if (!res.ok) throw new Error("載入失敗");
        const data = await res.json() as { settings: AiSettings; stats: AiStats };
        if (!cancelled) {
          setSettings(data.settings);
          setStats(data.stats);
          setLocalSim(data.settings.similarity_threshold);
          setLocalAuto(data.settings.autoconfirm_threshold);
        }
      } catch {
        if (!cancelled) setError("無法載入設定");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/org/ai-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ similarity_threshold: localSim, autoconfirm_threshold: localAuto }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(d.error ?? "儲存失敗");
      }
      setSettings(s => ({ ...s, similarity_threshold: localSim, autoconfirm_threshold: localAuto, updated_at: new Date().toISOString() }));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存失敗");
    } finally {
      setSaving(false);
    }
  }

  const isDirty = localSim !== settings.similarity_threshold || localAuto !== settings.autoconfirm_threshold;

  if (loading) {
    return <div style={{ padding: "28px 24px", fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)" }}>載入中…</div>;
  }

  return (
    <div style={{ padding: "28px 24px", maxWidth: 640 }}>
      <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: 4 }}>AI 辨識設定</h1>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginBottom: 28 }}>
        調整本機構的相似度門檻，影響系統提出候選與自動確認的嚴格程度。
      </p>

      {/* Stats */}
      {stats && (
        <div style={{ marginBottom: 28 }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 12 }}>
            近 {stats.period_days} 天辨識統計
          </h2>
          <div style={{ display: "flex", gap: 10 }}>
            <StatCard
              label="有候選的目擊"
              value={String(stats.total_with_candidates)}
            />
            <StatCard
              label="確認配對"
              value={String(stats.confirmed_matches)}
              sub={stats.match_rate != null ? `配對率 ${stats.match_rate}%` : undefined}
            />
            <StatCard
              label="平均相似度"
              value={stats.avg_top_similarity != null ? stats.avg_top_similarity.toFixed(2) : "—"}
            />
          </div>
        </div>
      )}

      {/* Settings */}
      <div style={{ padding: "20px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", boxShadow: "var(--shadow-sm)", marginBottom: 20 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 20 }}>門檻設定</h2>

        <SliderRow
          label="相似度門檻（Similarity Threshold）"
          hint="AI 至少達到此相似度，才會把候選動物列入比對名單。調高會更嚴格、減少誤判，但可能漏掉真正的配對。"
          value={localSim}
          min={0.50} max={0.99} step={0.01}
          onChange={setLocalSim}
        />

        <SliderRow
          label="自動確認門檻（Autoconfirm Threshold）"
          hint="候選相似度超過此值時，系統自動確認配對不送審。調高需人工審核更多，調低自動化程度更高但風險較大。"
          value={localAuto}
          min={0.70} max={0.99} step={0.01}
          onChange={setLocalAuto}
        />

        {/* Visualize thresholds */}
        <div style={{ position: "relative", height: 24, borderRadius: 6, backgroundColor: "var(--line)", overflow: "hidden", marginBottom: 16 }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(localSim - 0.5) / 0.49 * 100}%`, backgroundColor: "var(--persimmon)", opacity: 0.25 }} />
          <div style={{ position: "absolute", left: `${(localSim - 0.5) / 0.49 * 100}%`, top: 0, bottom: 0, width: `${(localAuto - localSim) / 0.49 * 100}%`, backgroundColor: "var(--ochre)", opacity: 0.4 }} />
          <div style={{ position: "absolute", left: `${(localAuto - 0.5) / 0.49 * 100}%`, top: 0, bottom: 0, right: 0, backgroundColor: "var(--moss)", opacity: 0.4 }} />
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "space-around", padding: "0 8px" }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink)", opacity: 0.7 }}>不列入</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink)", opacity: 0.7 }}>候選→人工審</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink)", opacity: 0.7 }}>自動確認</span>
          </div>
        </div>

        {error && (
          <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--persimmon)", marginBottom: 12 }}>{error}</p>
        )}

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button
            onClick={handleSave}
            disabled={!isDirty || saving}
            style={{ padding: "10px 20px", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: isDirty && !saving ? "var(--moss)" : "var(--line)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: isDirty && !saving ? "pointer" : "not-allowed", minHeight: 40 }}
          >
            {saving ? "儲存中…" : "儲存設定"}
          </button>
          {saved && <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--moss)" }}>✓ 已儲存</span>}
          {settings.updated_at && !isDirty && (
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>
              上次更新 {new Date(settings.updated_at).toLocaleDateString("zh-TW")}
            </span>
          )}
        </div>
      </div>

      <div style={{ padding: "14px 16px", borderRadius: 10, backgroundColor: "var(--ochre-tint)", border: "1px solid var(--ochre)" }}>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.6 }}>
          <strong style={{ color: "var(--ochre)" }}>說明：</strong>
          設定值為本機構專屬，不影響其他機構。全系統預設值為相似度 0.72、自動確認 0.90。調整後下一筆目擊才會套用新門檻。
        </p>
      </div>
    </div>
  );
}
