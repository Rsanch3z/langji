"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, Stethoscope, WarningCircle, HourglassMedium, ArrowCounterClockwise } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

interface TrapTask {
  id: string;
  animal_id: string | null;
  status: string;
  created_at: string;
}

interface TrapStatus {
  registered: boolean;
  safety_ack_at: string | null;
  active_tasks: TrapTask[];
}

const STATUS_LABEL: Record<string, string> = {
  planned: "規劃中",
  set: "籠已設置",
  trapped: "已誘捕",
  at_vet: "送醫中",
  neutered: "已絕育",
  already_neutered: "原已絕育",
  chip_found: "有晶片",
  vet_declined: "不宜手術",
  released: "已放回",
  cancelled: "已取消",
};

const STATUS_COLOR: Record<string, string> = {
  planned: "var(--ink-soft)",
  set: "var(--ochre)",
  trapped: "var(--moss)",
  at_vet: "var(--persimmon)",
  neutered: "var(--moss)",
  already_neutered: "var(--moss)",
  chip_found: "var(--ochre)",
  vet_declined: "var(--persimmon)",
};

type LoadState = "loading" | "ai_paused" | "error" | "ok";

export default function TrapPage() {
  const router = useRouter();
  const [trapStatus, setTrapStatus] = useState<TrapStatus | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/trap/status")
      .then(r => {
        if (r.status === 401) { router.replace("/login"); return null; }
        if (r.status === 503) { if (!cancelled) setState("ai_paused"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(d => { if (!cancelled && d) { setTrapStatus(d as TrapStatus); setState("ok"); } })
      .catch((e: Error) => { if (!cancelled) { setErrorMsg(e.message); setState("error"); } });
    return () => { cancelled = true; };
  }, [router]);

  function load() {
    setState("loading");
    fetch("/api/trap/status")
      .then(r => {
        if (r.status === 401) { router.replace("/login"); return null; }
        if (r.status === 503) { setState("ai_paused"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(d => { if (d) { setTrapStatus(d as TrapStatus); setState("ok"); } })
      .catch((e: Error) => { setErrorMsg(e.message); setState("error"); });
  }

  const loading = state === "loading";

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 16px", flexShrink: 0, borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Package size={22} color="var(--ochre)" weight="fill" />
            <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>誘捕行動</h1>
          </div>
          {trapStatus?.registered && (
            <Link href="/trap/new"
              style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 14px", borderRadius: 10, backgroundColor: "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, textDecoration: "none" }}>
              新增任務
            </Link>
          )}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto" }}>
        {/* U3: 骨架 */}
        {loading && (
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
            {[0, 1, 2].map(i => <div key={i} style={{ height: 64, borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: 0.5 }} />)}
          </div>
        )}
        {/* U2: AI 暫停 */}
        {state === "ai_paused" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px", textAlign: "center" }}>
            <HourglassMedium size={40} color="var(--ochre)" weight="regular" />
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>AI 服務暫停中</p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>稍後再試</p>
          </div>
        )}
        {/* U1: 錯誤 */}
        {state === "error" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px", textAlign: "center" }}>
            <WarningCircle size={40} color="var(--persimmon)" weight="regular" />
            <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>{errorMsg || "發生錯誤"}</p>
            <button onClick={load} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink)", fontFamily: "var(--font-body)", fontSize: 14, cursor: "pointer" }}>
              <ArrowCounterClockwise size={20} /> 再試一次
            </button>
          </div>
        )}
        {!loading && state === "ok" && !trapStatus?.registered ? (
          /* 未登記 */
          <div style={{ padding: 24 }}>
            <div style={{ padding: 20, borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", marginBottom: 16 }}>
              <Package size={36} color="var(--ochre)" weight="regular" style={{ marginBottom: 12 }} />
              <p style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)", marginBottom: 8 }}>尚未完成安全須知</p>
              <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.6, marginBottom: 16 }}>
                第一次誘捕前需閱讀安全須知並確認，約 5 分鐘，只需一次。
              </p>
              <Link href="/trap/learn"
                style={{ display: "block", textAlign: "center", padding: "12px 0", borderRadius: 10, backgroundColor: "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 16, textDecoration: "none" }}>
                開始閱讀安全須知
              </Link>
            </div>
            <QuickLinks />
          </div>
        ) : !loading && state === "ok" ? (
          /* 已登記 */
          <div style={{ padding: 16 }}>
            {/* 進行中任務 */}
            <section style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>我的任務</h2>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
                  {trapStatus?.active_tasks.length ?? 0} 個進行中
                </span>
              </div>

              {(trapStatus?.active_tasks.length ?? 0) === 0 ? (
                <div style={{ padding: "24px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                  <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", marginBottom: 12 }}>目前沒有進行中的任務</p>
                  <Link href="/trap/new"
                    style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "8px 16px", borderRadius: 10, backgroundColor: "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, textDecoration: "none" }}>
                    建立新任務
                  </Link>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {(trapStatus?.active_tasks ?? []).map(task => {
                    const color = STATUS_COLOR[task.status] ?? "var(--ink-soft)";
                    return (
                      <Link key={task.id} href={`/trap/tasks/${task.id}`}
                        style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textDecoration: "none" }}>
                        <div style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: color, flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>
                            {task.animal_id ? "目標動物誘捕" : "無目標誘捕"}
                          </p>
                          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color, marginTop: 2 }}>
                            {STATUS_LABEL[task.status] ?? task.status}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            <QuickLinks />
          </div>
        ) : null}
      </div>

      <BottomNav />
    </div>
  );
}

function QuickLinks() {
  return (
    <section>
      <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)", marginBottom: 12 }}>資源</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Link href="/trap/clinics"
          style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textDecoration: "none" }}>
          <Stethoscope size={20} color="var(--moss)" />
          <div style={{ flex: 1 }}>
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>動物醫院</p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>查看附近可絕育的動物醫院</p>
          </div>
        </Link>
        <Link href="/trap/learn"
          style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textDecoration: "none" }}>
          <Package size={20} color="var(--ochre)" weight="regular" />
          <div style={{ flex: 1 }}>
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>安全須知</p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>誘捕前的重要注意事項</p>
          </div>
        </Link>
        <Link href="/trap/new"
          style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textDecoration: "none" }}>
          <Package size={20} color="var(--persimmon)" />
          <div style={{ flex: 1 }}>
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>建立任務</p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>選定目標動物或區域開始誘捕</p>
          </div>
        </Link>
      </div>
    </section>
  );
}
