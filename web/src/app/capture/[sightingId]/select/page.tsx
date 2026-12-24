"use client";

import { Suspense, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { CaretLeft, Cat, Dog } from "@phosphor-icons/react";

interface Detection {
  species: "cat" | "dog";
  confidence: number;
  box: { x1: number; y1: number; x2: number; y2: number };
}

function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: "var(--line)", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 3, backgroundColor: "var(--moss)" }} />
      </div>
      <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", flexShrink: 0 }}>{pct}%</span>
    </div>
  );
}

export default function SelectAnimalPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</p>
      </div>
    }>
      <SelectContent />
    </Suspense>
  );
}

function SelectContent() {
  const router = useRouter();
  const { sightingId } = useParams<{ sightingId: string }>();
  const searchParams = useSearchParams();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  let detections: Detection[] = [];
  try {
    const d = searchParams.get("d");
    if (d) detections = JSON.parse(atob(d)) as Detection[];
  } catch { /* invalid param */ }

  if (!detections.length) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>參數錯誤</p>
      </div>
    );
  }

  async function handleSelect(d: Detection) {
    setSubmitting(true);
    setError("");
    const res = await fetch(`/api/sightings/${sightingId}/select-animal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ species: d.species, box: d.box }),
    });
    const data = await res.json() as { candidate_count?: number; error?: string };
    setSubmitting(false);

    if (!res.ok) {
      setError(data.error ?? "選取失敗，請再試一次");
      return;
    }

    if ((data.candidate_count ?? 0) > 0) {
      router.push(`/capture/${sightingId}/match`);
    } else {
      router.push(`/capture/${sightingId}/new`);
    }
  }

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>
        <div style={{ padding: "16px 0 8px", display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => router.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }}>
            <CaretLeft size={22} color="var(--ink)" />
          </button>
          <div>
            <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>選擇要記錄的動物</h1>
            <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginTop: 2 }}>
              AI 在照片中偵測到 {detections.length} 隻動物，請選擇你要記錄的那一隻
            </p>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 8 }}>
          {detections.map((d, i) => (
            <button
              key={i}
              onClick={() => handleSelect(d)}
              disabled={submitting}
              style={{
                width: "100%",
                padding: "16px",
                borderRadius: 14,
                border: "1px solid var(--line)",
                backgroundColor: "var(--paper-raised)",
                cursor: submitting ? "not-allowed" : "pointer",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                gap: 16,
                opacity: submitting ? 0.6 : 1,
              }}
            >
              <div style={{
                width: 48, height: 48, borderRadius: 12,
                backgroundColor: "var(--persimmon)",
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0,
              }}>
                {d.species === "cat"
                  ? <Cat size={24} color="var(--paper)" weight="fill" />
                  : <Dog size={24} color="var(--paper)" weight="fill" />}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)", marginBottom: 6 }}>
                  第 {i + 1} 隻 — {d.species === "cat" ? "貓" : "狗"}
                </p>
                <ConfidenceBar value={d.confidence} />
              </div>

              <div style={{
                fontSize: 13, fontFamily: "var(--font-heading)",
                color: "var(--paper)", backgroundColor: "var(--moss)",
                padding: "8px 14px", borderRadius: 8,
                flexShrink: 0,
              }}>
                選這隻
              </div>
            </button>
          ))}
        </div>

        {error && (
          <p style={{ marginTop: 12, fontSize: 13, color: "var(--persimmon)", padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--persimmon)" }}>
            {error}
          </p>
        )}

        {submitting && (
          <p style={{ marginTop: 16, textAlign: "center", fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
            AI 分析中…
          </p>
        )}
      </div>
    </div>
  );
}
