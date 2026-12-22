"use client";

import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, SealCheck } from "@phosphor-icons/react";

type Species = "cat" | "dog";
const COAT_COLORS = ["黑", "白", "黃", "棕", "灰", "虎斑", "三花", "玳瑁", "其他", "不確定"];
const EAR_NOTCH_OPTIONS = [
  { value: "left", label: "左耳" },
  { value: "right", label: "右耳" },
  { value: "none", label: "沒有剪" },
  { value: "unclear", label: "看不清楚" },
];

export default function NewAnimalPage() {
  const router = useRouter();
  const { sightingId } = useParams<{ sightingId: string }>();

  const [species, setSpecies] = useState<Species>("cat");
  const [coatColor, setCoatColor] = useState("不確定");
  const [sex, setSex] = useState("unknown");
  const [earNotch, setEarNotch] = useState("unclear");
  const [marks, setMarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    const res = await fetch(`/api/sightings/${sightingId}/new-animal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ species, coat_color: coatColor, sex, ear_notch: earNotch, marks }),
    });
    setSubmitting(false);
    if (res.ok) setDone(true);
    else {
      const d = await res.json();
      setError(d.error || "建立失敗");
    }
  }

  if (done) return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px", textAlign: "center" }}>
      <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
        <SealCheck size={28} color="var(--paper)" weight="fill" />
      </div>
      <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", marginBottom: 12 }}>新動物已建立！</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7 }}>機構或其他使用者確認後<br />牠會正式出現在圖鑑中。</p>
      <button onClick={() => router.push("/capture")}
        style={{ marginTop: 32, padding: "13px 32px", borderRadius: 10, border: "none", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 15, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
        繼續拍照
      </button>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>
        <div style={{ padding: "16px 0 8px", display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => router.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }}>
            <ArrowLeft size={22} color="var(--ink)" />
          </button>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>新增動物</h1>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* 種類 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>種類 *</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {(["cat", "dog"] as Species[]).map(s => (
                <button key={s} type="button" onClick={() => setSpecies(s)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 14, fontFamily: "var(--font-heading)", border: species === s ? "none" : "1px solid var(--line)", backgroundColor: species === s ? "var(--moss)" : "var(--paper-raised)", color: species === s ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {s === "cat" ? "貓" : "狗"}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 主要毛色 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>主要毛色 *</legend>
            <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 8 }}>
              {COAT_COLORS.map(c => (
                <button key={c} type="button" onClick={() => setCoatColor(c)}
                  style={{ padding: "8px 14px", borderRadius: 999, fontSize: 13, border: coatColor === c ? "none" : "1px solid var(--line)", backgroundColor: coatColor === c ? "var(--persimmon)" : "var(--paper-raised)", color: coatColor === c ? "var(--paper)" : "var(--ink)", cursor: "pointer", minHeight: 36 }}>
                  {c}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 性別 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>性別</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {[["male", "公"], ["female", "母"], ["unknown", "不確定"]].map(([v, l]) => (
                <button key={v} type="button" onClick={() => setSex(v)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 14, fontFamily: "var(--font-heading)", border: sex === v ? "none" : "1px solid var(--line)", backgroundColor: sex === v ? "var(--moss)" : "var(--paper-raised)", color: sex === v ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {l}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 剪耳 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>剪耳 *</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {EAR_NOTCH_OPTIONS.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => setEarNotch(value)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 13, fontFamily: "var(--font-body)", border: earNotch === value ? "none" : "1px solid var(--line)", backgroundColor: earNotch === value ? "var(--ochre)" : "var(--paper-raised)", color: earNotch === value ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 明顯特徵 */}
          <div>
            <label style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 8 }}>明顯特徵（選填）</label>
            <textarea value={marks} onChange={e => setMarks(e.target.value)} rows={3}
              placeholder="例如：左後腿有疤痕、缺一隻耳朵"
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontSize: 14, color: "var(--ink)", resize: "none", boxSizing: "border-box" as const, fontFamily: "var(--font-body)" }} />
          </div>

          {error && <p style={{ fontSize: 13, color: "var(--persimmon)" }}>{error}</p>}

          <button type="submit" disabled={submitting}
            style={{ padding: "15px 0", borderRadius: 10, border: "none", backgroundColor: submitting ? "var(--line)" : "var(--persimmon)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: submitting ? "not-allowed" : "pointer", minHeight: 44 }}>
            {submitting ? "建立中…" : "建立新動物"}
          </button>
        </form>
      </div>
    </div>
  );
}
