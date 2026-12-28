"use client";

export const dynamic = "force-dynamic";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CaretLeft, PawPrint } from "@phosphor-icons/react";

type Species = "cat" | "dog";
type EarNotch = "left" | "right" | "none" | "unclear";
type NeuterStatus = "confirmed_neutered" | "confirmed_intact" | "possibly_intact" | "unknown";
type Sex = "male" | "female" | "unknown";

function FieldLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginBottom: 6 }}>
      {children}{required && <span style={{ color: "var(--persimmon)", marginLeft: 2 }}>*</span>}
    </p>
  );
}

function ChipGroup<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          style={{
            padding: "6px 14px",
            borderRadius: 999,
            border: `1px solid ${value === o.value ? "var(--ochre)" : "var(--line)"}`,
            backgroundColor: value === o.value ? "var(--ochre)" : "transparent",
            color: value === o.value ? "var(--paper)" : "var(--ink-soft)",
            fontFamily: "var(--font-body)",
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function OrgAnimalNewPage() {
  const router = useRouter();
  const [species, setSpecies] = useState<Species>("cat");
  const [name, setName] = useState("");
  const [earNotch, setEarNotch] = useState<EarNotch>("unclear");
  const [sex, setSex] = useState<Sex>("unknown");
  const [neuterStatus, setNeuterStatus] = useState<NeuterStatus>("unknown");
  const [coatColor, setCoatColor] = useState("");
  const [microchip, setMicrochip] = useState("");
  const [marks, setMarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/org/animals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          species,
          name: name.trim() || null,
          ear_notch: earNotch,
          sex,
          coat_color: coatColor.trim() || "unknown",
          neuter_status: neuterStatus,
          microchip: microchip.trim() || null,
          marks: marks.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "建立失敗"); return; }
      router.push(`/org/animals/${data.id}`);
    } catch {
      setError("網路錯誤，請重試");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ padding: "24px 28px 60px", maxWidth: 600 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <Link href="/org/animals" style={{ color: "var(--ink-soft)", display: "flex" }}>
          <CaretLeft size={20} />
        </Link>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", margin: 0 }}>
          新增動物建檔
        </h1>
      </div>

      <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginBottom: 24, lineHeight: 1.6 }}>
        由機構直接建立，不需走 AI 比對流程。建立後可到動物頁面新增目擊紀錄。
      </p>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Species */}
        <div>
          <FieldLabel required>種類</FieldLabel>
          <ChipGroup
            options={[{ value: "cat" as Species, label: "貓" }, { value: "dog" as Species, label: "狗" }]}
            value={species}
            onChange={setSpecies}
          />
        </div>

        {/* Name */}
        <div>
          <FieldLabel>名字（選填）</FieldLabel>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="例：小花、黑皮"
            style={inputStyle}
          />
        </div>

        {/* Ear notch */}
        <div>
          <FieldLabel required>耳剪標記（TNR）</FieldLabel>
          <ChipGroup
            options={[
              { value: "left" as EarNotch, label: "左耳剪" },
              { value: "right" as EarNotch, label: "右耳剪" },
              { value: "none" as EarNotch, label: "無耳剪" },
              { value: "unclear" as EarNotch, label: "不確定" },
            ]}
            value={earNotch}
            onChange={setEarNotch}
          />
        </div>

        {/* Sex */}
        <div>
          <FieldLabel>性別</FieldLabel>
          <ChipGroup
            options={[
              { value: "male" as Sex, label: "公" },
              { value: "female" as Sex, label: "母" },
              { value: "unknown" as Sex, label: "不明" },
            ]}
            value={sex}
            onChange={setSex}
          />
        </div>

        {/* Neuter status */}
        <div>
          <FieldLabel required>絕育狀態</FieldLabel>
          <ChipGroup
            options={[
              { value: "confirmed_neutered" as NeuterStatus, label: "已確認絕育" },
              { value: "confirmed_intact" as NeuterStatus, label: "確認未絕育" },
              { value: "possibly_intact" as NeuterStatus, label: "可能未絕育" },
              { value: "unknown" as NeuterStatus, label: "不明" },
            ]}
            value={neuterStatus}
            onChange={setNeuterStatus}
          />
        </div>

        {/* Coat color */}
        <div>
          <FieldLabel>毛色描述（選填）</FieldLabel>
          <input
            type="text"
            value={coatColor}
            onChange={e => setCoatColor(e.target.value)}
            placeholder="例：橘白相間、全黑"
            style={inputStyle}
          />
        </div>

        {/* Microchip */}
        <div>
          <FieldLabel>晶片號碼（選填）</FieldLabel>
          <input
            type="text"
            value={microchip}
            onChange={e => setMicrochip(e.target.value)}
            placeholder="15 碼晶片號碼"
            style={inputStyle}
          />
        </div>

        {/* Marks */}
        <div>
          <FieldLabel>特徵備註（選填）</FieldLabel>
          <textarea
            value={marks}
            onChange={e => setMarks(e.target.value)}
            placeholder="顯眼傷疤、顏色分布、慣用路線等"
            rows={3}
            style={{ ...inputStyle, resize: "vertical", minHeight: 80 }}
          />
        </div>

        {error && (
          <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--persimmon)" }}>{error}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "14px",
            borderRadius: 12,
            border: "none",
            backgroundColor: saving ? "var(--line)" : "var(--ochre)",
            color: "var(--paper)",
            fontFamily: "var(--font-heading)",
            fontSize: 15,
            cursor: saving ? "not-allowed" : "pointer",
          }}
        >
          <PawPrint size={16} />
          {saving ? "建立中…" : "建立動物建檔"}
        </button>
      </form>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid var(--line)",
  backgroundColor: "var(--paper-raised)",
  color: "var(--ink)",
  fontFamily: "var(--font-body)",
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
};
