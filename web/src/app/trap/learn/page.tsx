"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CaretLeft, Package, WarningCircle, PawPrint } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

const RULES = [
  {
    icon: <WarningCircle size={20} color="var(--persimmon)" weight="fill" />,
    title: "不可徒手抓",
    body: "請使用誘捕籠，切勿直接追逐或徒手捕捉，避免動物受驚後咬傷或抓傷你。",
  },
  {
    icon: <Package size={20} color="var(--ochre)" weight="fill" />,
    title: "籠子要有人看守",
    body: "放置後不可離開超過 60 分鐘。日曬、大雨或夜間不宜長時間無人看守。",
  },
  {
    icon: <PawPrint size={20} color="var(--moss)" weight="fill" />,
    title: "請醫院掃描晶片",
    body: "送醫時必須請獸醫師掃描晶片。有晶片代表是家庭寵物，不進行手術，改走走失寵物流程。",
  },
  {
    icon: <WarningCircle size={20} color="var(--persimmon)" weight="fill" />,
    title: "哺乳期與幼崽",
    body: "發現哺乳中的母貓狗，請勿誘捕，待幼崽斷奶後再行動，避免幼崽因失去母親而死亡。",
  },
  {
    icon: <WarningCircle size={20} color="var(--persimmon)" weight="fill" />,
    title: "狗的咬傷風險",
    body: "誘捕狗需額外謹慎。誘捕前請確認目標動物的行為特徵，如有攻擊性請聯絡專業動保人員。",
  },
  {
    icon: <PawPrint size={20} color="var(--moss)" weight="fill" />,
    title: "放回原地",
    body: "術後必須放回誘捕地點 200 公尺內。流浪動物有自己的領域，移到陌生地點可能無法存活。",
  },
  {
    icon: <WarningCircle size={20} color="var(--persimmon)" weight="fill" />,
    title: "遇到受傷或攻擊性動物",
    body: "請勿自行處理，改撥打 1959（流浪動物通報專線）通知動保機關，由專業人員處理。",
  },
];

export default function TrapLearnPage() {
  const router = useRouter();
  const [acked, setAcked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAck() {
    if (!acked || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/trap/safety-ack", { method: "POST" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error ?? "確認失敗");
      }
      router.push("/trap/new");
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
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>誘捕安全須知</h1>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 24px" }}>
        <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.7, marginBottom: 20 }}>
          開始誘捕前，請確認你已了解以下 7 項安全事項。只需閱讀一次，之後不再顯示。
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 24 }}>
          {RULES.map((rule, i) => (
            <div key={i} style={{ padding: "14px 16px", borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                {rule.icon}
                <span style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>{rule.title}</span>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.65, margin: 0 }}>
                {rule.body}
              </p>
            </div>
          ))}
        </div>

        {/* 確認勾選 */}
        <label style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "16px", borderRadius: 14, border: `2px solid ${acked ? "var(--moss)" : "var(--line)"}`, backgroundColor: acked ? "rgba(47,93,80,0.06)" : "var(--paper-raised)", cursor: "pointer", marginBottom: 16 }}>
          <input
            type="checkbox"
            checked={acked}
            onChange={e => setAcked(e.target.checked)}
            style={{ width: 18, height: 18, marginTop: 2, accentColor: "var(--moss)", flexShrink: 0 }}
          />
          <span style={{ fontSize: 14, fontFamily: "var(--font-body)", color: "var(--ink)", lineHeight: 1.6 }}>
            我已閱讀並了解以上 7 項安全須知，同意遵守相關規則。
          </span>
        </label>

        {error && (
          <p style={{ color: "var(--persimmon)", fontSize: 13, fontFamily: "var(--font-mono)", marginBottom: 12 }}>{error}</p>
        )}

        <button
          onClick={handleAck}
          disabled={!acked || submitting}
          style={{ width: "100%", padding: "14px 0", borderRadius: 12, border: "none", cursor: acked && !submitting ? "pointer" : "not-allowed", backgroundColor: acked ? "var(--persimmon)" : "var(--line)", color: acked ? "var(--paper)" : "var(--ink-soft)", fontFamily: "var(--font-heading)", fontSize: 15 }}
        >
          {submitting ? "確認中…" : "確認並開始建立任務"}
        </button>
      </div>

      <BottomNav />
    </div>
  );
}
