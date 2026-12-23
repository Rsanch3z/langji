"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Buildings, SealCheck, CaretLeft, PawPrint } from "@phosphor-icons/react";

type OrgType = "gov_dept" | "ngo" | "vet_hospital" | "shelter" | "station";

const ORG_TYPE_LABELS: Record<OrgType, string> = {
  gov_dept: "政府動保機構",
  ngo: "民間動保團體（NGO）",
  vet_hospital: "合作獸醫院",
  shelter: "收容 / 收養中心",
  station: "借籠站",
};

export default function OrgApplyPage() {
  const router = useRouter();
  const supabase = createClient();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [orgName, setOrgName] = useState("");
  const [orgType, setOrgType] = useState<OrgType>("gov_dept");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [purpose, setPurpose] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAuthed(!!data.user));
  }, [supabase]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const res = await fetch("/api/org/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ org_name: orgName, org_type: orgType, contact_name: contactName, contact_email: contactEmail, phone, address, purpose }),
    });

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "送出失敗，請稍後再試");
      setLoading(false);
      return;
    }

    setDone(true);
    setLoading(false);
  }

  if (authed === false) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px" }}>
        <div style={{ width: "100%", maxWidth: 360, textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
            <PawPrint size={32} color="var(--paper)" weight="fill" />
          </div>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: 12 }}>請先登入</h2>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.7, marginBottom: 32 }}>
            申請機構帳號需要先有一般帳號。請登入或註冊後再回到此頁面。
          </p>
          <button onClick={() => router.push("/login")}
            style={{ padding: "14px 32px", borderRadius: 10, border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontSize: 15, fontFamily: "var(--font-heading)", cursor: "pointer" }}>
            前往登入 / 註冊
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px" }}>
        <div style={{ width: "100%", maxWidth: 360, textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
            <SealCheck size={32} color="var(--paper)" weight="fill" />
          </div>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)", marginBottom: 12 }}>申請已送出</h2>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.7, marginBottom: 32 }}>
            我們會在 3–5 個工作天內審核您的申請，並以 Email 通知結果。
          </p>
          <button
            onClick={() => router.push("/login")}
            style={{ padding: "14px 32px", borderRadius: 10, border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontSize: 15, fontFamily: "var(--font-heading)", cursor: "pointer" }}>
            回到登入
          </button>
        </div>
      </div>
    );
  }

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)",
    backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", outline: "none", boxSizing: "border-box",
  };
  const labelStyle: React.CSSProperties = {
    fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", display: "block", marginBottom: 6,
  };

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", padding: "0 24px 48px" }}>
      <div style={{ width: "100%", maxWidth: 360, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ paddingTop: 24, marginBottom: 32 }}>
          <button onClick={() => router.back()} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: "var(--ink-soft)", fontSize: 14, padding: 0, marginBottom: 20 }}>
            <CaretLeft size={16} />
            返回
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Buildings size={24} color="var(--paper)" weight="fill" />
            </div>
            <div>
              <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)", margin: 0 }}>申請機構帳號</h1>
              <p style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 2, fontFamily: "var(--font-body)" }}>政府機構 · 動保團體 · 獸醫院</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* 機構類型 */}
          <div>
            <label style={labelStyle}>機構類型 *</label>
            <select value={orgType} onChange={e => setOrgType(e.target.value as OrgType)} required
              style={{ ...inputStyle, appearance: "none", backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24'%3E%3Cpath fill='%23888' d='M7 10l5 5 5-5z'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 14px center", paddingRight: 36 }}>
              {(Object.entries(ORG_TYPE_LABELS) as [OrgType, string][]).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>

          {/* 機構名稱 */}
          <div>
            <label style={labelStyle}>機構名稱 *</label>
            <input value={orgName} onChange={e => setOrgName(e.target.value)} required placeholder="例：台北市動物保護處" style={inputStyle} />
          </div>

          {/* 聯絡人姓名 */}
          <div>
            <label style={labelStyle}>聯絡人姓名 *</label>
            <input value={contactName} onChange={e => setContactName(e.target.value)} required placeholder="負責人 / 業務聯絡人" style={inputStyle} />
          </div>

          {/* 聯絡 Email */}
          <div>
            <label style={labelStyle}>聯絡 Email *</label>
            <input type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} required placeholder="official@example.gov.tw" style={inputStyle} />
          </div>

          {/* 電話 */}
          <div>
            <label style={labelStyle}>聯絡電話</label>
            <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="02-xxxx-xxxx" style={inputStyle} />
          </div>

          {/* 地址 */}
          <div>
            <label style={labelStyle}>機構地址</label>
            <input value={address} onChange={e => setAddress(e.target.value)} placeholder="完整地址（供地圖顯示）" style={inputStyle} />
          </div>

          {/* 申請說明 */}
          <div>
            <label style={labelStyle}>申請說明</label>
            <textarea value={purpose} onChange={e => setPurpose(e.target.value)} rows={4}
              placeholder="說明機構的業務範疇以及申請帳號的用途（選填）"
              style={{ ...inputStyle, resize: "vertical", minHeight: 100, fontFamily: "var(--font-body)", lineHeight: 1.6 }} />
          </div>

          {error && (
            <p style={{ fontSize: 13, color: "var(--persimmon)", padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--persimmon)" }}>{error}</p>
          )}

          <button type="submit" disabled={loading}
            style={{ marginTop: 4, padding: "14px 0", borderRadius: 10, border: "none", backgroundColor: loading ? "var(--line)" : "var(--persimmon)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: loading ? "not-allowed" : "pointer", minHeight: 44 }}>
            {loading ? "送出中…" : "送出申請"}
          </button>

          <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", textAlign: "center", lineHeight: 1.6 }}>
            審核通過後，我們會以 Email 通知，並開通機構帳號功能。
          </p>
        </form>
      </div>
    </div>
  );
}
