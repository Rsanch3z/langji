"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CaretLeft, Stethoscope, SealCheck, MapPin, WarningCircle, HourglassMedium, ArrowCounterClockwise } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

interface Clinic {
  id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  is_partner: boolean;
}

type LoadState = "loading" | "ai_paused" | "error" | "ok";

export default function ClinicsPage() {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/trap/clinics")
      .then(r => {
        if (r.status === 503) { if (!cancelled) setState("ai_paused"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: { clinics: Clinic[] } | null) => {
        if (cancelled || !d) return;
        setClinics(d.clinics ?? []);
        setState("ok");
      })
      .catch((e: Error) => { if (!cancelled) { setErrorMsg(e.message); setState("error"); } });
    return () => { cancelled = true; };
  }, []);

  function load() {
    setState("loading");
    fetch("/api/trap/clinics")
      .then(r => {
        if (r.status === 503) { setState("ai_paused"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: { clinics: Clinic[] } | null) => {
        if (!d) return;
        setClinics(d.clinics ?? []);
        setState("ok");
      })
      .catch((e: Error) => { setErrorMsg(e.message); setState("error"); });
  }

  const filtered = clinics.filter(c =>
    c.name.includes(search) || (c.address ?? "").includes(search)
  );
  const partners = filtered.filter(c => c.is_partner);
  const others = filtered.filter(c => !c.is_partner);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "16px 16px 12px", flexShrink: 0, borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Link href="/trap" aria-label="返回" style={{ display: "flex", alignItems: "center", color: "var(--ink-soft)", textDecoration: "none", padding: 12 }}>
            <CaretLeft size={20} />
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Stethoscope size={20} color="var(--moss)" />
            <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>動物醫院</h1>
          </div>
        </div>
        <input
          type="text"
          placeholder="搜尋醫院名稱或地址…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ width: "100%", padding: "12px 16px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }}
        />
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 8px" }}>
        {/* U3: 骨架畫面 */}
        {state === "loading" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[0, 1, 2, 3].map(i => (
              <div key={i} style={{ height: 72, borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: 0.5 }} />
            ))}
          </div>
        )}

        {/* U2: AI 暫停 */}
        {state === "ai_paused" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <HourglassMedium size={40} color="var(--ochre)" weight="regular" />
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>AI 服務暫停中</p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>稍後再試</p>
          </div>
        )}

        {/* U1: 錯誤狀態 */}
        {state === "error" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <WarningCircle size={40} color="var(--persimmon)" weight="regular" />
            <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>{errorMsg || "發生錯誤"}</p>
            <button onClick={load} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink)", fontFamily: "var(--font-body)", fontSize: 14, cursor: "pointer" }}>
              <ArrowCounterClockwise size={20} /> 再試一次
            </button>
          </div>
        )}

        {/* 空資料 */}
        {state === "ok" && clinics.length === 0 && (
          <div style={{ textAlign: "center", padding: 48 }}>
            <Stethoscope size={40} color="var(--ink-soft)" weight="regular" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginTop: 12 }}>尚無醫院資料</p>
          </div>
        )}

        {/* 列表 */}
        {state === "ok" && clinics.length > 0 && (
          <>
            {partners.length > 0 && (
              <section style={{ marginBottom: 20 }}>
                <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--moss)", marginBottom: 8, display: "flex", alignItems: "center", gap: 4 }}>
                  <SealCheck size={20} weight="fill" /> 合作醫院
                </h2>
                <ClinicList clinics={partners} />
              </section>
            )}

            {others.length > 0 && (
              <section>
                <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink-soft)", marginBottom: 8 }}>
                  其他動物醫院（未合作）
                </h2>
                <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginBottom: 10, lineHeight: 1.5 }}>
                  未合作醫院仍可自費前往絕育，完成後由誘捕員自行上傳證明照片。
                </p>
                <ClinicList clinics={others} />
              </section>
            )}
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

function ClinicList({ clinics }: { clinics: Clinic[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {clinics.map(c => (
        <div key={c.id} style={{ padding: "14px 16px", borderRadius: 12, border: `1px solid ${c.is_partner ? "var(--moss)" : "var(--line)"}`, backgroundColor: "var(--paper-raised)" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            {/* U6: icon size 20 */}
            <Stethoscope size={20} color={c.is_partner ? "var(--moss)" : "var(--ink-soft)"} style={{ marginTop: 1, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>{c.name}</p>
                {c.is_partner && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 999, backgroundColor: "var(--moss-tint)", color: "var(--moss)", fontSize: 12, fontFamily: "var(--font-mono)" }}>
                    <SealCheck size={20} weight="fill" /> 合作
                  </span>
                )}
              </div>
              {c.address && (
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <MapPin size={20} color="var(--ink-soft)" />
                  <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }}>{c.address}</p>
                </div>
              )}
              {c.phone && (
                <a href={`tel:${c.phone}`} style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--moss)", textDecoration: "none", display: "block", marginTop: 4 }}>
                  {c.phone}
                </a>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
