"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { CaretLeft, SealCheck } from "@phosphor-icons/react";
import { invalidateCache } from "@/lib/page-cache";

type Species = "cat" | "dog";

const COAT_COLORS = ["黑", "白", "黃", "橘", "棕", "灰", "黑白", "虎斑", "三花", "玳瑁", "其他", "不確定"];
const COAT_PATTERNS = ["單色", "雙色", "虎斑", "三花", "玳瑁", "不確定"];
const BODY_SIZES = [
  { value: "小", label: "小" },
  { value: "中", label: "中" },
  { value: "大", label: "大" },
  { value: "不確定", label: "不確定" },
];
const EAR_SHAPE_OPTIONS = [
  { value: "straight", label: "立耳" },
  { value: "folded",   label: "垂耳" },
  { value: "semi",     label: "半立" },
  { value: "unknown",  label: "不確定" },
];
const TAIL_OPTIONS = [
  { value: "long",    label: "長尾" },
  { value: "short",   label: "短尾" },
  { value: "curled",  label: "捲尾" },
  { value: "bobtail", label: "缺尾" },
  { value: "unknown", label: "不確定" },
];
const EAR_NOTCH_OPTIONS = [
  { value: "left",    label: "左耳剪" },
  { value: "right",   label: "右耳剪" },
  { value: "none",    label: "未剪耳" },
  { value: "unclear", label: "不確定" },
];
const COLLAR_OPTIONS = [
  { value: "yes",     label: "有項圈" },
  { value: "no",      label: "無項圈" },
  { value: "unknown", label: "不確定" },
];
const CONDITION_OPTIONS = [
  { value: "injured",  label: "受傷" },
  { value: "pregnant", label: "疑似懷孕" },
  { value: "cubs",     label: "帶幼崽" },
];

export default function NewAnimalPage() {
  const router = useRouter();
  const { sightingId } = useParams<{ sightingId: string }>();

  const [cropUrl, setCropUrl] = useState<string | null>(null);
  const [species, setSpecies] = useState<Species>("cat");
  const [coatColor, setCoatColor] = useState<string | null>(null);
  const [coatPattern, setCoatPattern] = useState<string | null>(null);
  const [bodySize, setBodySize] = useState<string | null>(null);
  const [earShape, setEarShape] = useState("unknown");
  const [tail, setTail] = useState("unknown");
  const [sex, setSex] = useState("unknown");
  const [earNotch, setEarNotch] = useState<string | null>(null);
  const [marks, setMarks] = useState("");
  const [collar, setCollar] = useState("unknown");
  const [conditions, setConditions] = useState<string[]>([]);
  const [companions, setCompanions] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [newAnimalId, setNewAnimalId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/sightings/${sightingId}`)
      .then(r => r.json())
      .then(d => {
        if (d.crop_url) setCropUrl(d.crop_url);
        if (d.species) setSpecies(d.species as Species);
      })
      .catch(() => {});
  }, [sightingId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!coatColor) { setError("請選擇主要毛色"); return; }
    if (!earNotch) { setError("請選擇剪耳狀態（這是追蹤絕育的關鍵資料）"); return; }

    setSubmitting(true);
    setError("");

    const res = await fetch(`/api/sightings/${sightingId}/new-animal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        species,
        coat_color: coatColor,
        coat_pattern: coatPattern ?? "不確定",
        body_size: bodySize ?? "中",
        ear_shape: earShape,
        tail,
        sex,
        ear_notch: earNotch,
        marks,
        collar,
        conditions,
        companions: companions ? parseInt(companions, 10) : null,
      }),
    });
    setSubmitting(false);
    if (res.ok) {
      invalidateCache("/api/map");
      invalidateCache("/api/dex");
      const d = await res.json().catch(() => ({}));
      setNewAnimalId((d as { animal_id?: string }).animal_id ?? null);
      setDone(true);
    } else {
      const d = await res.json().catch(() => ({}));
      setError((d as { error?: string }).error || "建立失敗");
    }
  }

  if (done) return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px", textAlign: "center" }}>
      <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
        <SealCheck size={28} color="var(--paper)" weight="fill" />
      </div>
      <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", marginBottom: 12 }}>新動物已建立！</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7 }}>資料已儲存，當第二位使用者目擊同一隻時<br />牠會出現在圖鑑中。</p>
      <div style={{ marginTop: 32, display: "flex", flexDirection: "column", gap: 12, width: "100%", maxWidth: 280 }}>
        {newAnimalId && (
          <button onClick={() => router.push(`/dex?reveal=1`)}
            style={{ padding: "13px 32px", borderRadius: 10, border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontSize: 15, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
            前往圖鑑看看牠
          </button>
        )}
        <button onClick={() => router.push("/capture")}
          style={{ padding: "13px 32px", borderRadius: 10, border: newAnimalId ? "1px solid var(--line)" : "none", backgroundColor: newAnimalId ? "transparent" : "var(--persimmon)", color: newAnimalId ? "var(--ink-soft)" : "var(--paper)", fontSize: 15, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
          繼續拍照
        </button>
      </div>
    </div>
  );

  const chipStyle = (selected: boolean, activeColor = "var(--moss)"): React.CSSProperties => ({
    padding: "9px 14px",
    borderRadius: 999,
    fontSize: 13,
    border: selected ? "none" : "1px solid var(--line)",
    backgroundColor: selected ? activeColor : "var(--paper-raised)",
    color: selected ? "var(--paper)" : "var(--ink)",
    cursor: "pointer",
    minHeight: 36,
    fontFamily: "var(--font-body)",
  });

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>
        <div style={{ padding: "16px 0 8px", display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => router.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }}>
            <CaretLeft size={22} color="var(--ink)" />
          </button>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>新增動物</h1>
        </div>

        {/* 照片預覽 */}
        {cropUrl && (
          <div style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 72, height: 72, borderRadius: 10, overflow: "hidden", flexShrink: 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cropUrl} alt="目擊照片" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.6 }}>
              填寫特徵幫助 AI 在之後的目擊中辨識牠是不是同一隻。
            </p>
          </div>
        )}
        {!cropUrl && (
          <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginBottom: 20, lineHeight: 1.6 }}>
            填寫特徵幫助 AI 在之後的目擊中辨識牠是不是同一隻。
          </p>
        )}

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
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>
              主要毛色 * {!coatColor && <span style={{ color: "var(--persimmon)" }}>（必選）</span>}
            </legend>
            <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 8 }}>
              {COAT_COLORS.map(c => (
                <button key={c} type="button" onClick={() => setCoatColor(c)} style={chipStyle(coatColor === c, "var(--persimmon)")}>
                  {c}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 花色紋路 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>花色紋路</legend>
            <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 8 }}>
              {COAT_PATTERNS.map(p => (
                <button key={p} type="button" onClick={() => setCoatPattern(p)} style={chipStyle(coatPattern === p)}>
                  {p}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 體型 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>體型</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {BODY_SIZES.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => setBodySize(value)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 14, fontFamily: "var(--font-heading)", border: bodySize === value ? "none" : "1px solid var(--line)", backgroundColor: bodySize === value ? "var(--moss)" : "var(--paper-raised)", color: bodySize === value ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 耳型 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>耳型</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {EAR_SHAPE_OPTIONS.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => setEarShape(value)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 13, fontFamily: "var(--font-body)", border: earShape === value ? "none" : "1px solid var(--line)", backgroundColor: earShape === value ? "var(--moss)" : "var(--paper-raised)", color: earShape === value ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 尾巴 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>尾巴</legend>
            <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 8 }}>
              {TAIL_OPTIONS.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => setTail(value)} style={chipStyle(tail === value)}>
                  {label}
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

          {/* 剪耳（TNR 關鍵欄位） */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 4 }}>
              剪耳狀態 * {!earNotch && <span style={{ color: "var(--persimmon)" }}>（必選）</span>}
            </legend>
            <p style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginBottom: 8 }}>剪耳是判斷流浪動物是否已絕育（TNR）的主要依據</p>
            <div style={{ display: "flex", gap: 8 }}>
              {EAR_NOTCH_OPTIONS.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => setEarNotch(value)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 12, fontFamily: "var(--font-body)", border: earNotch === value ? "none" : "1px solid var(--line)", backgroundColor: earNotch === value ? "var(--ochre)" : "var(--paper-raised)", color: earNotch === value ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 明顯特徵 */}
          <div>
            <label style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 8 }}>其他特徵（選填）</label>
            <textarea value={marks} onChange={e => setMarks(e.target.value)} rows={3}
              placeholder="例如：左後腿有疤痕、缺一隻耳朵、頸部有傷口"
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontSize: 14, color: "var(--ink)", resize: "none", boxSizing: "border-box" as const, fontFamily: "var(--font-body)" }} />
          </div>

          {/* 項圈 */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>項圈</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {COLLAR_OPTIONS.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => setCollar(value)}
                  style={{ flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 13, fontFamily: "var(--font-body)", border: collar === value ? "none" : "1px solid var(--line)", backgroundColor: collar === value ? "var(--moss)" : "var(--paper-raised)", color: collar === value ? "var(--paper)" : "var(--ink-soft)", cursor: "pointer", minHeight: 44 }}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 當下狀態（複選） */}
          <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 8 }}>當下狀態（可複選）</legend>
            <div style={{ display: "flex", gap: 8 }}>
              {CONDITION_OPTIONS.map(({ value, label }) => {
                const active = conditions.includes(value);
                return (
                  <button key={value} type="button"
                    onClick={() => setConditions(active ? conditions.filter(c => c !== value) : [...conditions, value])}
                    style={chipStyle(active, "var(--persimmon)")}>
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 同行數量 */}
          <div>
            <label style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 8 }}>同行數量（選填）</label>
            <input type="number" min={0} max={99} value={companions} onChange={e => setCompanions(e.target.value)}
              placeholder="附近還有幾隻？"
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", boxSizing: "border-box" as const }} />
          </div>

          {error && <p style={{ fontSize: 13, color: "var(--persimmon)", padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--persimmon)" }}>{error}</p>}

          <button type="submit" disabled={submitting}
            style={{ padding: "15px 0", borderRadius: 10, border: "none", backgroundColor: submitting ? "var(--line)" : "var(--persimmon)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: submitting ? "not-allowed" : "pointer", minHeight: 44 }}>
            {submitting ? "建立中…" : "建立新動物"}
          </button>
        </form>
      </div>
    </div>
  );
}
