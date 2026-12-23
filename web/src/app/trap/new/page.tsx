"use client";

export const dynamic = "force-dynamic";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CaretLeft, Package, WarningCircle, PawPrint } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

interface AnimalOption {
  id: string;
  species: string;
  name: string | null;
}

export default function TrapNewPage() {
  return (
    <Suspense fallback={<div style={{ height: "100dvh", display: "flex", alignItems: "center", justifyContent: "center" }}><p style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink-soft)" }}>載入中…</p></div>}>
      <TrapNewContent />
    </Suspense>
  );
}

function TrapNewContent() {
  const router = useRouter();
  const params = useSearchParams();
  const presetAnimalId = params.get("animal_id");

  const [animals, setAnimals] = useState<AnimalOption[]>([]);
  const [selectedAnimalId, setSelectedAnimalId] = useState<string>(presetAnimalId ?? "");
  const [cageSource, setCageSource] = useState<"own" | "borrow">("own");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/collections")
      .then(r => r.ok ? r.json() : { collections: [] })
      .then(d => setAnimals((d.collections ?? []).map((c: { animal_id: string; species: string; name: string | null }) => ({ id: c.animal_id, species: c.species, name: c.name }))))
      .catch(() => {});
  }, []);

  const isDog = useMemo(() => {
    if (!selectedAnimalId) return false;
    return animals.find(a => a.id === selectedAnimalId)?.species === "dog";
  }, [selectedAnimalId, animals]);

  async function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/trap/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          animal_id: selectedAnimalId || null,
          cage_source: cageSource,
          note: note.trim() || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error ?? "建立失敗");
      }
      const { id } = await res.json();
      router.push(`/trap/tasks/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "發生錯誤");
      setSubmitting(false);
    }
  }

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
      {/* Header */}
      <div style={{ padding: "16px 16px 0", flexShrink: 0, display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={() => router.back()} style={{ background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex", alignItems: "center" }} aria-label="返回">
          <CaretLeft size={22} color="var(--ink)" />
        </button>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>建立誘捕任務</h1>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "20px 16px 24px" }}>

        {/* 目標動物 */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: "block", fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 8 }}>
            目標動物（選填）
          </label>
          <select
            value={selectedAnimalId}
            onChange={e => setSelectedAnimalId(e.target.value)}
            style={{ width: "100%", padding: "12px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)", outline: "none" }}
          >
            <option value="">不指定（區域誘捕）</option>
            {animals.map(a => (
              <option key={a.id} value={a.id}>
                {a.species === "dog" ? "狗" : "貓"} {a.name ?? a.id.slice(0, 6)}
              </option>
            ))}
          </select>
          <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", marginTop: 6 }}>
            選擇你已收藏且可能未絕育的動物，或留空進行區域誘捕
          </p>
        </div>

        {/* 狗的咬傷風險提醒 */}
        {isDog && (
          <div style={{ padding: "14px 16px", borderRadius: 14, border: "1px solid var(--persimmon)", backgroundColor: "rgba(203,88,50,0.07)", marginBottom: 20, display: "flex", gap: 10 }}>
            <WarningCircle size={18} color="var(--persimmon)" weight="fill" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 4 }}>狗的誘捕注意事項</p>
              <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.65 }}>
                誘捕狗有較高的咬傷風險。請確認目標動物沒有攻擊性，並全程保持安全距離。
                若動物有攻擊行為，請撥打 1959 交由專業人員處理。
              </p>
            </div>
          </div>
        )}

        {/* 籠子來源 */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: "block", fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 8 }}>
            誘捕籠來源
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            {([["own", "自備", <Package key="pkg" size={16} />], ["borrow", "借用", <Package key="pkg2" size={16} />]] as [string, string, React.ReactNode][]).map(([v, label]) => (
              <button key={v} onClick={() => setCageSource(v as "own" | "borrow")}
                style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: `1px solid ${cageSource === v ? "var(--moss)" : "var(--line)"}`, cursor: "pointer", backgroundColor: cageSource === v ? "rgba(47,93,80,0.1)" : "var(--paper-raised)", color: cageSource === v ? "var(--moss)" : "var(--ink-soft)", fontFamily: "var(--font-heading)", fontSize: 14 }}>
                {label}
              </button>
            ))}
          </div>
          {cageSource === "borrow" && (
            <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", marginTop: 6 }}>
              借籠點位置可在地圖頁查詢
            </p>
          )}
        </div>

        {/* 備註 */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ display: "block", fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 8 }}>
            備註（選填）
          </label>
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="例：公園東側草叢附近，有三隻幼貓出沒"
            rows={3}
            style={{ width: "100%", padding: "12px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)", resize: "vertical", outline: "none", boxSizing: "border-box" }}
          />
        </div>

        {/* 提示 */}
        <div style={{ padding: "14px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", marginBottom: 24, display: "flex", gap: 10 }}>
          <PawPrint size={16} color="var(--moss)" weight="fill" style={{ flexShrink: 0, marginTop: 2 }} />
          <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.65, margin: 0 }}>
            建立任務後，你將在地圖上記錄放籠位置，之後依序回報誘捕成功、送醫、絕育結果、放回原地。
          </p>
        </div>

        {error && (
          <p style={{ color: "var(--persimmon)", fontSize: 13, fontFamily: "var(--font-mono)", marginBottom: 12 }}>{error}</p>
        )}

        <button
          onClick={handleSubmit}
          disabled={submitting}
          style={{ width: "100%", padding: "14px 0", borderRadius: 12, border: "none", cursor: submitting ? "not-allowed" : "pointer", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 15, opacity: submitting ? 0.6 : 1 }}
        >
          {submitting ? "建立中…" : "建立任務"}
        </button>
      </div>

      <BottomNav />
    </div>
  );
}
